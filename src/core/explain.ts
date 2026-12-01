/**
 * Plain-words explanations of each share (spec 4.7), built from the same
 * numbers the calculation used.
 */
import { formatRange, formatShortRange } from './dates';
import { Fraction } from './fraction';
import { formatCents } from './money';
import { money, trimNumber, type BreakdownLine, type SplitOk, type Stretch } from './split';
import type { Housemate, Id, Room } from './types';

export interface LineExplanation {
  /** Short calculation for the table, e.g. '40 × $2.00 + 7 × $2.50'. */
  calc: string;
  /** Full explanation, one paragraph per entry. */
  text: string[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** '$2.00' when exact to the cent, 'about $3.33' otherwise. */
function approx(f: Fraction): string {
  return f.isInteger() ? formatCents(f.n) : `about ${money(f)}`;
}

export function billHeadline(r: SplitOk): string {
  return `${r.bill.type}, ${formatRange(r.bill.periodStart, r.bill.periodEnd)} (${plural(r.days, 'day')}), ${formatCents(r.bill.totalCents)}.`;
}

export function dailyCostLine(r: SplitOk): string {
  return `Daily cost: ${formatCents(r.bill.totalCents)} ÷ ${plural(r.days, 'day')} = ${approx(r.dailyCost)}.`;
}

/** How a stretch was split, e.g. '40% : 40% : 20% (default)'. */
export function stretchSplitLabel(s: Stretch, names: Map<Id, string>): string {
  if (s.method === 'weights') {
    const equal = s.parts.every((p) => p.value.cmp(s.parts[0].value) === 0);
    const vac = s.vacancy ? ` and ${plural(s.vacancy.roomIds.length, 'empty room')}` : '';
    if (equal && (!s.vacancy || (s.parts.length > 0 && s.vacancy.weight.cmp(s.parts[0].value.mul(s.vacancy.roomIds.length)) === 0))) {
      return `Equal between ${plural(s.parts.length, 'person', 'people')}${vac}`;
    }
    const ws = s.parts.map((p) => `${names.get(p.id)} ${trimNumber(p.value)}`);
    if (s.vacancy) ws.push(`empty room ${trimNumber(s.vacancy.weight)}`);
    return `By weight: ${ws.join(', ')}`;
  }
  const scaled = s.parts.map((p) => p.value.mul(100).div(s.totalValue));
  const label =
    s.method === 'percentages'
      ? scaled.map((v) => `${trimNumber(v)}%`).join(' : ')
      : s.parts.map((p) => trimNumber(p.value)).join(' : ');
  return `${label} (${s.isOverride ? 'changed by owner' : 'default'})`;
}

/** Per-person, per-stretch daily amount under the weights method. */
function perDay(r: SplitOk, s: Stretch, value: Fraction): Fraction {
  return r.dailyCost.mul(value).div(s.totalValue);
}

function splitBetween(s: Stretch): string {
  const people = plural(s.parts.length, 'person', 'people');
  return s.vacancy ? `${people} and ${plural(s.vacancy.roomIds.length, 'empty room')}` : people;
}

function equalWeights(s: Stretch): boolean {
  const all = s.parts.map((p) => p.value);
  if (s.vacancy) {
    // Each empty room counted as one share equal to a person's.
    const w = s.parts[0]?.value;
    if (!w || s.vacancy.weight.cmp(w.mul(s.vacancy.roomIds.length)) !== 0) return false;
  }
  return all.every((v) => v.cmp(all[0]) === 0);
}

interface Term {
  calc: string;
  sentence: string;
}

/** Terms of one person's share: one per stretch they paid in, plus empty-room charges. */
function personTerms(r: SplitOk, id: Id, names: Map<Id, string>, roomNames: Map<Id, string>): Term[] {
  const terms: Term[] = [];
  for (const s of r.stretches) {
    const part = s.parts.find((p) => p.id === id);
    const range = `${formatShortRange(s.start, s.end)} (${plural(s.days, 'day')})`;
    if (part) {
      if (s.method === 'weights') {
        const pd = perDay(r, s, part.value);
        const split = equalWeights(s)
          ? `split between ${splitBetween(s)}: ${approx(r.dailyCost)} ÷ ${s.parts.length + (s.vacancy?.roomIds.length ?? 0)} = ${approx(pd)} a day`
          : `split by weight, yours is ${trimNumber(part.value)} of ${trimNumber(s.totalValue)}: ${approx(r.dailyCost)} × ${trimNumber(part.value)} ÷ ${trimNumber(s.totalValue)} = ${approx(pd)} a day`;
        terms.push({
          calc: `${s.days} × ${money(pd)}`,
          sentence: `${range}: ${split}. ${s.days} × ${money(pd)} = ${money(part.amount)}.`,
        });
      } else {
        const pct = part.value.mul(100).div(s.totalValue);
        const yours =
          s.method === 'percentages'
            ? `your ${trimNumber(pct)}%`
            : `your ${trimNumber(part.value)} of ${trimNumber(s.totalValue)} portions`;
        terms.push({
          calc: s.method === 'percentages' ? `${trimNumber(pct)}% of ${money(s.cost)}` : `${trimNumber(part.value)}/${trimNumber(s.totalValue)} of ${money(s.cost)}`,
          sentence: `${range}: stretch cost ${plural(s.days, 'day')} × ${approx(r.dailyCost)} = ${money(s.cost)}, split ${stretchSplitLabel(s, names)}. ${capitalise(yours)} = ${money(part.amount)}.`,
        });
      }
    }
    if (s.vacancy && s.vacancy.payerId === id) {
      const rooms = s.vacancy.roomIds.map((rid) => roomNames.get(rid) ?? 'room').join(', ');
      const pd = r.dailyCost.mul(s.vacancy.weight).div(s.totalValue);
      const who = r.vacantHandling === 'B' ? 'the owner pays empty rooms' : 'you were chosen to pay empty rooms';
      terms.push({
        calc: `${s.days} × ${money(pd)} (empty room)`,
        sentence: `Empty room (${rooms}), ${range}: ${who}. ${approx(r.dailyCost)} × ${trimNumber(s.vacancy.weight)} ÷ ${trimNumber(s.totalValue)} = ${approx(pd)} a day, ${s.days} × ${money(pd)} = ${money(s.vacancy.amount)}.`,
      });
    }
  }
  return terms;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function roundingNote(line: BreakdownLine): string | null {
  if (!line.roundingAdjustment) return null;
  const c = Math.abs(line.roundingAdjustment);
  return `${c === 1 ? '1 cent was' : `${c} cents were`} ${line.roundingAdjustment > 0 ? 'added' : 'taken off'} in rounding so the shares add up to the bill exactly.`;
}

/** Explanation of one person's share in plain words. */
function personExplanation(r: SplitOk, id: Id, names: Map<Id, string>, roomNames: Map<Id, string>, finalCents: number | null): { calc: string; text: string[] } {
  const person = r.people.find((p) => p.id === id)!;
  const terms = personTerms(r, id, names, roomNames);
  const calc = terms.map((t) => t.calc).join(' + ');
  const text: string[] = [];
  const paid = r.stretches.filter((s) => s.parts.some((p) => p.id === id));
  const shareStr = finalCents != null ? formatCents(finalCents) : money(person.exact);

  if (paid.length === 1 && terms.length === 1 && r.method === 'weights') {
    // The spec 4.7 wording for the simple case.
    const s = paid[0];
    const part = s.parts.find((p) => p.id === id)!;
    const pd = perDay(r, s, part.value);
    const how = equalWeights(s)
      ? `the cost was split between ${splitBetween(s)}: ${approx(r.dailyCost)} ÷ ${s.parts.length + (s.vacancy?.roomIds.length ?? 0)} = ${approx(pd)}`
      : `the cost was split by weight, yours is ${trimNumber(part.value)} of ${trimNumber(s.totalValue)}: ${approx(r.dailyCost)} × ${trimNumber(part.value)} ÷ ${trimNumber(s.totalValue)} = ${approx(pd)}`;
    text.push(
      `You lived here ${s.days} of those days (${formatShortRange(s.start, s.end)}). On each of those days ${how}.`,
    );
  } else if (paid.length > 0) {
    text.push(`You lived here ${person.daysPresent} of those days:`);
    for (const t of terms) text.push(`• ${t.sentence}`);
  } else {
    for (const t of terms) text.push(`• ${t.sentence}`);
  }
  text.push(`Your share: ${calc} = ${shareStr}.`);
  return { calc, text };
}

export function explainLine(r: SplitOk, line: BreakdownLine, housemates: Housemate[], rooms: Room[]): LineExplanation {
  const names = new Map(housemates.map((h) => [h.id, h.name]));
  const roomNames = new Map(rooms.map((x) => [x.id, x.name]));
  const header = [billHeadline(r), dailyCostLine(r)];
  const note = roundingNote(line);

  if (!line.isCouple) {
    const e = personExplanation(r, line.ids[0], names, roomNames, line.cents);
    return { calc: e.calc, text: [...header, ...e.text, ...(note ? [note] : [])] };
  }
  // Couple: one amount, the sum of both partners' shares (spec 4.7).
  const text = [...header];
  const amounts: string[] = [];
  for (const id of line.ids) {
    const p = r.people.find((x) => x.id === id)!;
    const e = personExplanation(r, id, names, roomNames, null);
    text.push(`${p.name}:`);
    text.push(...e.text.map((t) => t.replace(/^You /, `${p.name} `).replace(/^Your share/, `${p.name}'s share`)));
    amounts.push(money(p.exact));
  }
  const calc = amounts.join(' + ');
  text.push(`Together: ${calc} = ${formatCents(line.cents)}.`);
  if (note) text.push(note);
  return { calc, text };
}
