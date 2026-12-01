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
