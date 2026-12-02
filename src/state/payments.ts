/**
 * Simple payment tracking for the owner: who has paid their share of each bill,
 * and what each person (a couple as one) still owes across all bills.
 * The owner's own line is left out: they pay their own share.
 */
import { formatRange } from '../core/dates';
import { calculateSplit, type BreakdownLine, type SplitOk } from '../core/split';
import type { Housemate, Room } from '../core/types';
import { billForSplit, billIsReady, type Bill } from './model';

export function isOwnerLine(line: Pick<BreakdownLine, 'ids'>, housemates: Housemate[]): boolean {
  return line.ids.some((id) => housemates.find((h) => h.id === id)?.isOwner);
}

export function isLinePaid(bill: Bill, line: Pick<BreakdownLine, 'ids'>): boolean {
  const paid = bill.paidIds ?? [];
  return line.ids.every((id) => paid.includes(id));
}

export function withLinePaid(bill: Bill, line: Pick<BreakdownLine, 'ids'>, paid: boolean): Bill {
  const rest = (bill.paidIds ?? []).filter((id) => !line.ids.includes(id));
  return { ...bill, paidIds: paid ? [...rest, ...line.ids] : rest };
}

export interface OwedBill {
  bill: Bill;
  result: SplitOk;
  title: string;
  line: BreakdownLine;
  paid: boolean;
}

export interface Payer {
  key: string;
  label: string;
  /** Cents not yet paid, across all bills. */
  owedCents: number;
  bills: OwedBill[];
}

export function billTitle(b: Bill): string {
  const period = b.periodStart && b.periodEnd ? formatRange(b.periodStart, b.periodEnd) : '';
  return `${b.type.trim() || 'Bill'}${period ? `, ${period}` : ''}`;
}

/** Each payer (not the owner) with their bills, newest bill first. */
export function payers(bills: Bill[], housemates: Housemate[], rooms: Room[]): Payer[] {
  const byKey = new Map<string, Payer>();
  const sorted = bills
    .filter(billIsReady)
    .sort((a, b) => (b.periodEnd ?? '').localeCompare(a.periodEnd ?? '') || b.createdAt.localeCompare(a.createdAt));
  for (const bill of sorted) {
    const r = calculateSplit({ bill: billForSplit(bill), rooms, housemates, split: bill.split });
    if (!r.ok) continue;
    for (const line of r.lines) {
      if (isOwnerLine(line, housemates) || line.cents <= 0) continue;
      const key = [...line.ids].sort().join('+');
      let p = byKey.get(key);
      if (!p) {
        p = { key, label: line.label, owedCents: 0, bills: [] };
        byKey.set(key, p);
      }
      const paid = isLinePaid(bill, line);
      p.bills.push({ bill, result: r, title: billTitle(bill), line, paid });
      if (!paid) p.owedCents += line.cents;
    }
  }
  return [...byKey.values()].sort((a, b) => b.owedCents - a.owedCents || a.label.localeCompare(b.label));
}

/** Cents still owed to the owner for one bill. */
export function billOwedCents(bill: Bill, housemates: Housemate[], rooms: Room[]): number | null {
  if (!billIsReady(bill)) return null;
  const r = calculateSplit({ bill: billForSplit(bill), rooms, housemates, split: bill.split });
  if (!r.ok) return null;
  return r.lines.filter((l) => !isOwnerLine(l, housemates) && !isLinePaid(bill, l)).reduce((s, l) => s + l.cents, 0);
}
