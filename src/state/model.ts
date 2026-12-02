import type { ISODate } from '../core/dates';
import type { Cents } from '../core/money';
import { DEFAULT_SPLIT, type BillForSplit, type Housemate, type Id, type Room, type SplitSettings } from '../core/types';

export interface Household {
  name: string;
  currency: 'AUD';
}

export type BillFieldName = 'type' | 'provider' | 'periodStart' | 'periodEnd' | 'dueDate' | 'totalAmount';

export const BILL_FIELDS: { name: BillFieldName; label: string; required: boolean }[] = [
  { name: 'type', label: 'Bill type', required: false },
  { name: 'provider', label: 'Provider', required: false },
  { name: 'periodStart', label: 'Period start', required: true },
  { name: 'periodEnd', label: 'Period end', required: true },
  { name: 'dueDate', label: 'Due date', required: false },
  { name: 'totalAmount', label: 'Total amount (AUD)', required: true },
];

/** spec 5 BillField: what was read from the bill, and whether the owner confirmed it. */
export interface BillField {
  /** Value read by the cloud service, as text. Undefined when not extracted. */
  extracted?: string | null;
  confirmed: boolean;
}

export interface BillFile {
  uri: string;
  name: string;
  mimeType: string;
}

export interface Bill {
  id: Id;
  createdAt: string;
  source: 'upload' | 'manual';
  file?: BillFile;
  type: string;
  provider: string;
  periodStart?: ISODate;
  periodEnd?: ISODate;
  dueDate?: ISODate;
  totalCents?: Cents;
  fields: Record<BillFieldName, BillField>;
  extraction?: { status: 'running' | 'done' | 'failed'; error?: string };
  split: SplitSettings;
  /** Housemates who have paid the owner their share of this bill (a couple is marked together). */
  paidIds?: Id[];
}

export interface AppState {
  version: 1;
  household: Household | null;
  rooms: Room[];
  housemates: Housemate[];
  bills: Bill[];
}

export const EMPTY_STATE: AppState = { version: 1, household: null, rooms: [], housemates: [], bills: [] };

export function newId(): Id {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyFields(confirmed = false): Record<BillFieldName, BillField> {
  return Object.fromEntries(BILL_FIELDS.map((f) => [f.name, { confirmed }])) as Record<BillFieldName, BillField>;
}

export function newBill(source: Bill['source'], file?: BillFile): Bill {
  return {
    id: newId(),
    createdAt: new Date().toISOString(),
    source,
    file,
    type: '',
    provider: '',
    fields: emptyFields(),
    split: { ...DEFAULT_SPLIT, values: {}, stretchOverrides: {}, excluded: [] },
  };
}

/** spec 3: nothing is used until period start, period end and total are confirmed. */
export function billIsReady(b: Bill): boolean {
  return (
    b.fields.periodStart.confirmed &&
    b.fields.periodEnd.confirmed &&
    b.fields.totalAmount.confirmed &&
    !!b.periodStart &&
    !!b.periodEnd &&
    b.totalCents != null
  );
}

export function billForSplit(b: Bill): BillForSplit {
  return {
    type: b.type.trim() || 'Bill',
    periodStart: b.periodStart ?? '',
    periodEnd: b.periodEnd ?? '',
    totalCents: b.totalCents ?? 0,
  };
}

/** Clear the group of anyone left alone in it. */
export function withLoneGroupsCleared(list: Housemate[]): Housemate[] {
  const count = new Map<Id, number>();
  for (const h of list) if (h.groupId) count.set(h.groupId, (count.get(h.groupId) ?? 0) + 1);
  return list.map((h) => (h.groupId && (count.get(h.groupId) ?? 0) < 2 ? { ...h, groupId: undefined, relation: undefined } : h));
}

/**
 * Save a housemate into the list, with the people they pay together with
 * (any number of groups, 2 or more people each) and only one owner.
 * `together` lists the other members; empty means they pay on their own.
 */
export function withHousemateSaved(list: Housemate[], h: Housemate, together: Id[] = [], relation = 'couple'): Housemate[] {
  const { partnerId: _old, ...clean } = h;
  void _old;
  const others = together.filter((id) => id !== h.id && list.some((x) => x.id === id));
  const gid = others.length ? (h.groupId ?? newId()) : undefined;
  const rel = relation.trim() || 'together';
  const self: Housemate = { ...clean, groupId: gid, relation: gid ? rel : undefined };
  const i = list.findIndex((x) => x.id === h.id);
  const next = i < 0 ? [...list, self] : list.map((x) => (x.id === h.id ? self : x));
  return withLoneGroupsCleared(
    next.map((x) => {
      if (x.id === h.id) return x;
      let y = x;
      if (h.isOwner && y.isOwner) y = { ...y, isOwner: false };
      if (gid && others.includes(y.id)) y = { ...y, groupId: gid, relation: rel };
      // Editing a group's members: anyone unticked leaves it. Leaving on your own keeps the rest together.
      else if (gid && h.groupId && y.groupId === h.groupId) y = { ...y, groupId: undefined, relation: undefined };
      return y;
    }),
  );
}

/** Old data linked couples with partnerId; turn each linked pair into a 'couple' group. */
export function migrateHousemates(list: Housemate[]): Housemate[] {
  if (!list.some((h) => h.partnerId)) return list;
  const byId = new Map(list.map((h) => [h.id, h]));
  return withLoneGroupsCleared(
    list.map((h) => {
      const { partnerId, ...rest } = h;
      const partner = partnerId ? byId.get(partnerId) : undefined;
      if (!partner || partner.partnerId !== h.id || h.groupId) return rest;
      return { ...rest, groupId: `couple-${[h.id, partner.id].sort().join('-')}`, relation: 'couple' };
    }),
  );
}
