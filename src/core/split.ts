/**
 * The BillSplit calculation (docs/SPEC.md section 4).
 *
 * Pure functions only: no React, no storage. Everything here is unit tested
 * against the spec's worked examples in __tests__/split.test.ts.
 */
import { addDays, dayNumber, daysInclusive, formatShortRange, isValidISODate, type ISODate } from './dates';
import { Fraction } from './fraction';
import { formatCents } from './money';
import { joinNames, relationLabel } from './names';
import type { BillForSplit, Housemate, Id, Room, SplitMethod, SplitSettings } from './types';

export interface SplitInput {
  bill: BillForSplit;
  rooms: Room[];
  housemates: Housemate[];
  split: SplitSettings;
}

export interface StretchPart {
  id: Id;
  /** The weight, percentage or portion used for this person in this stretch. */
  value: Fraction;
  /** Exact amount in cents for this person in this stretch. */
  amount: Fraction;
}

export interface Stretch {
  /** Stable key used to store per-stretch overrides: 'start~end'. */
  key: string;
  start: ISODate;
  end: ISODate;
  days: number;
  /** Day numbers in the bill period (1-based), for 'Days 61 to 90'. */
  firstDay: number;
  lastDay: number;
  presentIds: Id[];
  /** Exact cost of this stretch in cents. */
  cost: Fraction;
  method: SplitMethod;
  /** Percentages/portions only: true when the owner changed this stretch. */
  isOverride: boolean;
  parts: StretchPart[];
  /** Sum of all values in this stretch. */
  totalValue: Fraction;
}

export interface PersonShare {
  id: Id;
  name: string;
  /** Days this person lived there during the bill and was not excluded. */
  daysPresent: number;
  /** Exact share in cents. */
  exact: Fraction;
}

export interface BreakdownLine {
  /** One id for a single person, two or more for a group. */
  ids: Id[];
  label: string;
  /** True for a group (couple, friends...) shown as one line. */
  isGroup: boolean;
  /** The group's relation, e.g. 'couple'. */
  relation?: string;
  exact: Fraction;
  /** Amount to pay, rounded so all lines add up to the bill exactly. */
  cents: number;
  /** Cents added (+) or removed (-) by the rounding fix-up (spec 4.6). */
  roundingAdjustment: number;
}

export interface SplitOk {
  ok: true;
  bill: BillForSplit;
  method: SplitMethod;
  days: number;
  /** Exact daily cost in cents. */
  dailyCost: Fraction;
  stretches: Stretch[];
  people: PersonShare[];
  lines: BreakdownLine[];
  roundingAdjusted: boolean;
  excludedIds: Id[];
  /** Stored stretch overrides that no longer match a stretch (dates changed). */
  staleOverrideKeys: string[];
}

export interface SplitError {
  ok: false;
  errors: string[];
}

export type SplitResult = SplitOk | SplitError;

export function livesOn(h: Housemate, day: ISODate): boolean {
  return h.moveIn <= day && (!h.moveOut || h.moveOut >= day);
}

/** People living there at some point in the bill period (before exclusions). */
export function housematesInPeriod(housemates: Housemate[], start: ISODate, end: ISODate): Housemate[] {
  return housemates.filter((h) => h.moveIn <= end && (!h.moveOut || h.moveOut >= start));
}

interface DayInfo {
  day: ISODate;
  present: Housemate[];
}

/** Break the bill period into stretches where the same people are present. */
function buildDayGroups(input: SplitInput): DayInfo[][] {
  const { bill, housemates, split } = input;
  const excluded = new Set(split.excluded);
  const groups: DayInfo[][] = [];
  let lastSig = '';
  const n = daysInclusive(bill.periodStart, bill.periodEnd);
  for (let i = 0; i < n; i++) {
    const day = addDays(bill.periodStart, i);
    // Only the people living there that day pay for it. Empty rooms add nobody (spec 4.4).
    const present = housemates.filter((h) => livesOn(h, day) && !excluded.has(h.id));
    const sig = present.map((h) => h.id).join(',');
    if (sig !== lastSig || groups.length === 0) {
      groups.push([]);
      lastSig = sig;
    }
    groups[groups.length - 1].push({ day, present });
  }
  return groups;
}

export interface StretchOutline {
  key: string;
  start: ISODate;
  end: ISODate;
  days: number;
  presentIds: Id[];
}

/** The bill period's stretches (who is present when), without any money. For the split setup screen. */
export function listStretches(input: SplitInput): StretchOutline[] {
  const { bill } = input;
  if (!isValidISODate(bill.periodStart) || !isValidISODate(bill.periodEnd) || bill.periodEnd < bill.periodStart) return [];
  return buildDayGroups(input).map((g) => ({
    key: `${g[0].day}~${g[g.length - 1].day}`,
    start: g[0].day,
    end: g[g.length - 1].day,
    days: g.length,
    presentIds: g[0].present.map((h) => h.id),
  }));
}

/** Weight of a present person under the weights method (spec 4.2, 6.5). */
function personWeight(h: Housemate, present: Housemate[], rooms: Room[], split: SplitSettings): Fraction {
  const billValue = split.values[h.id];
  if (billValue != null) return Fraction.of(billValue);
  const room = rooms.find((r) => r.id === h.roomId);
  if (room?.weight != null) {
    const inRoom = present.filter((p) => p.roomId === h.roomId).length;
    return Fraction.of(room.weight).div(inRoom);
  }
  return Fraction.of(h.weight);
}

function validate(input: SplitInput): string[] {
  const { bill, housemates, split } = input;
  const errors: string[] = [];
  if (!isValidISODate(bill.periodStart)) errors.push('Period start is missing or not a valid date.');
  if (!isValidISODate(bill.periodEnd)) errors.push('Period end is missing or not a valid date.');
  if (errors.length) return errors;
  if (bill.periodEnd < bill.periodStart) errors.push('Period end is before period start.');
  if (!Number.isInteger(bill.totalCents) || bill.totalCents <= 0) errors.push('Total amount must be more than $0.00.');
  for (const h of housemates) {
    if (h.moveOut && h.moveOut < h.moveIn) errors.push(`${h.name}: move-out date is before move-in date.`);
  }
  for (const [id, v] of Object.entries(split.values)) {
    if (!Number.isFinite(v) || v < 0) {
      const name = housemates.find((h) => h.id === id)?.name ?? 'Someone';
      errors.push(`${name}: the value must be 0 or more.`);
    }
  }
  if (split.method === 'percentages') {
    const excluded = new Set(split.excluded);
    const payers = housematesInPeriod(housemates, bill.periodStart, bill.periodEnd).filter((h) => !excluded.has(h.id));
    const total = Fraction.sum(payers.map((h) => Fraction.of(split.values[h.id] ?? 0)));
    if (total.cmp(100) !== 0) {
      errors.push(`Percentages add up to ${trimNumber(total)}%, they must add up to 100%.`);
    }
  }
  return errors;
}

export function trimNumber(f: Fraction): string {
  if (f.isInteger()) return f.n.toString();
  const s = f.toNumber().toFixed(2);
  return s.replace(/0+$/, '').replace(/\.$/, '');
}

export function calculateSplit(input: SplitInput): SplitResult {
  const errors = validate(input);
  if (errors.length) return { ok: false, errors };

  const { bill, rooms, housemates, split } = input;
  const method = split.method;
  const days = daysInclusive(bill.periodStart, bill.periodEnd);
  const total = new Fraction(BigInt(bill.totalCents));
  const dailyCost = total.div(days);

  const stretches: Stretch[] = [];
  const startDayNo = dayNumber(bill.periodStart);

  for (const group of buildDayGroups(input)) {
    const first = group[0];
    const last = group[group.length - 1];
    const present = first.present;
    const n = group.length;
    const key = `${first.day}~${last.day}`;
    const cost = dailyCost.mul(n);
    const range = formatShortRange(first.day, last.day);

    let values: { id: Id; value: Fraction }[];
    let isOverride = false;
    if (method === 'weights') {
      values = present.map((h) => ({ id: h.id, value: personWeight(h, present, rooms, split) }));
    } else {
      const override = split.stretchOverrides[key];
      isOverride = !!override;
      const source = override ?? split.values;
      values = present.map((h) => ({ id: h.id, value: Fraction.of(source[h.id] ?? 0) }));
      if (override && method === 'percentages') {
        const s = Fraction.sum(values.map((v) => v.value));
        if (s.cmp(100) !== 0) {
          errors.push(`${range}: percentages add up to ${trimNumber(s)}%, they must add up to 100%.`);
        }
      }
    }

    const totalValue = Fraction.sum(values.map((v) => v.value));

    if (totalValue.isZero()) {
      errors.push(
        present.length === 0
          ? `${range}: nobody paying this bill lived there on these days, so nobody can be charged for them. Check the move-in and move-out dates, the bill period, and who is excluded.`
          : `${range}: everyone present has a weight, percentage or portion of 0.`,
      );
      continue;
    }

    const parts: StretchPart[] = values.map((v) => ({
      id: v.id,
      value: v.value,
      amount: cost.mul(v.value).div(totalValue),
    }));

    stretches.push({
      key,
      start: first.day,
      end: last.day,
      days: n,
      firstDay: dayNumber(first.day) - startDayNo + 1,
      lastDay: dayNumber(last.day) - startDayNo + 1,
      presentIds: present.map((h) => h.id),
      cost,
      method,
      isOverride,
      parts,
      totalValue,
    });
  }
  if (errors.length) return { ok: false, errors };

  // Per-person totals.
  const people: PersonShare[] = [];
  const byId = new Map<Id, PersonShare>();
  const ensure = (id: Id) => {
    let p = byId.get(id);
    if (!p) {
      const h = housemates.find((x) => x.id === id)!;
      p = { id, name: h.name, daysPresent: 0, exact: Fraction.ZERO };
      byId.set(id, p);
    }
    return p;
  };
  // Keep the household's order of housemates.
  for (const h of housemates) {
    if (stretches.some((s) => s.presentIds.includes(h.id))) {
      people.push(ensure(h.id));
    }
  }
  for (const s of stretches) {
    for (const part of s.parts) {
      const p = ensure(part.id);
      p.daysPresent += s.days;
      p.exact = p.exact.add(part.amount);
    }
  }

  const lines = roundLines(groupLines(people, housemates), bill.totalCents);
  const staleOverrideKeys =
    method === 'weights' ? [] : Object.keys(split.stretchOverrides).filter((k) => !stretches.some((s) => s.key === k));

  return {
    ok: true,
    bill,
    method,
    days,
    dailyCost,
    stretches,
    people,
    lines,
    roundingAdjusted: lines.some((l) => l.roundingAdjustment !== 0),
    excludedIds: split.excluded.filter((id) =>
      housematesInPeriod(housemates, bill.periodStart, bill.periodEnd).some((h) => h.id === id),
    ),
    staleOverrideKeys,
  };
}

/**
 * A group (couple, friends, siblings...) is shown as one line with one amount,
 * the sum of its members' shares (spec 4.7). The calculation itself stays per
 * person. Only members who pay this bill are included.
 */
function groupLines(people: PersonShare[], housemates: Housemate[]): Omit<BreakdownLine, 'cents' | 'roundingAdjustment'>[] {
  const lines: Omit<BreakdownLine, 'cents' | 'roundingAdjustment'>[] = [];
  const used = new Set<Id>();
  const groupOf = (id: Id) => housemates.find((x) => x.id === id)?.groupId;
  for (const p of people) {
    if (used.has(p.id)) continue;
    const gid = groupOf(p.id);
    const members = gid ? people.filter((q) => !used.has(q.id) && groupOf(q.id) === gid) : [p];
    members.forEach((m) => used.add(m.id));
    if (members.length > 1) {
      const relation = relationLabel(housemates.find((x) => x.id === p.id)?.relation);
      lines.push({
        ids: members.map((m) => m.id),
        label: `${joinNames(members.map((m) => m.name))} (${relation})`,
        isGroup: true,
        relation,
        exact: members.reduce((sum, m) => sum.add(m.exact), Fraction.ZERO),
      });
    } else {
      lines.push({ ids: [p.id], label: p.name, isGroup: false, exact: p.exact });
    }
  }
  return lines;
}

/**
 * Spec 4.6: round each amount (as shown) to the nearest cent. If they don't add
 * up to the bill, the leftover cents go to the amounts that lost the most in
 * rounding (or are taken from those that gained the most).
 */
export function roundLines<T extends { exact: Fraction }>(
  lines: T[],
  totalCents: number,
): (T & { cents: number; roundingAdjustment: number })[] {
  const rounded = lines.map((l) => {
    const cents = l.exact.round();
    return { line: l, cents, loss: l.exact.sub(new Fraction(cents)) };
  });
  let diff = BigInt(totalCents) - rounded.reduce((s, r) => s + r.cents, 0n);
  const adj = new Map<number, number>();
  const order = rounded.map((_, i) => i);
  if (diff > 0n) {
    order.sort((a, b) => rounded[b].loss.cmp(rounded[a].loss) || a - b);
    for (let k = 0; diff > 0n; k = (k + 1) % order.length, diff--) adj.set(order[k], (adj.get(order[k]) ?? 0) + 1);
  } else if (diff < 0n) {
    order.sort((a, b) => rounded[a].loss.cmp(rounded[b].loss) || a - b);
    for (let k = 0; diff < 0n; k = (k + 1) % order.length, diff++) adj.set(order[k], (adj.get(order[k]) ?? 0) - 1);
  }
  return rounded.map((r, i) => ({
    ...r.line,
    cents: Number(r.cents) + (adj.get(i) ?? 0),
    roundingAdjustment: adj.get(i) ?? 0,
  }));
}

/** Format an exact cents amount, for use in explanations. */
export function money(f: Fraction): string {
  return formatCents(f.round());
}
