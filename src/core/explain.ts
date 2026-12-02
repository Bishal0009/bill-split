/**
 * Plain-words explanations of each share (spec 4.7), built from the same
 * numbers the calculation used.
 */
import { formatRange, formatShortRange } from './dates';
import { Fraction } from './fraction';
import { formatCents } from './money';
import { money, trimNumber, type BreakdownLine, type SplitOk, type Stretch } from './split';
import type { Housemate, Id } from './types';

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
    if (equalWeights(s)) return `Equal between ${plural(s.parts.length, 'person', 'people')}`;
    return `By weight: ${s.parts.map((p) => `${names.get(p.id)} ${trimNumber(p.value)}`).join(', ')}`;
  }
  const scaled = s.parts.map((p) => p.value.mul(100).div(s.totalValue));
  const label =
    s.method === 'percentages'
      ? scaled.map((v) => `${trimNumber(v)}%`).join(' : ')
      : s.parts.map((p) => trimNumber(p.value)).join(' : ');
  return `${label} (${s.isOverride ? 'changed by owner' : 'default'})`;
}

/**
 * Each payer's amount in one stretch, with a couple as one entry (their two
 * amounts added), in the same order as the breakdown lines. E.g.
 * 'Me and My wife (couple) $120.00'.
 */
export function stretchAmounts(r: SplitOk, s: Stretch): { label: string; amount: Fraction }[] {
  const out: { label: string; amount: Fraction }[] = [];
  for (const line of r.lines) {
    const parts = s.parts.filter((p) => line.ids.includes(p.id));
    if (parts.length === 0) continue;
    const amount = parts.reduce((sum, p) => sum.add(p.amount), Fraction.ZERO);
    const label =
      parts.length === line.ids.length ? line.label : (r.people.find((x) => x.id === parts[0].id)?.name ?? line.label);
    out.push({ label, amount });
  }
  return out;
}

/** Who lived there in a stretch, with a group named together. */
export function stretchPresent(r: SplitOk, s: Stretch, names: Map<Id, string>): string {
  const seen = new Set<Id>();
  const out: string[] = [];
  for (const id of s.presentIds) {
    if (seen.has(id)) continue;
    const line = r.lines.find((l) => l.isGroup && l.ids.includes(id));
    if (line && line.ids.every((x) => s.presentIds.includes(x))) {
      line.ids.forEach((x) => seen.add(x));
      out.push(line.label);
    } else {
      seen.add(id);
      out.push(names.get(id) ?? '');
    }
  }
  return out.join(', ') || 'nobody';
}

/** Per-person, per-stretch daily amount under the weights method. */
function perDay(r: SplitOk, s: Stretch, value: Fraction): Fraction {
  return r.dailyCost.mul(value).div(s.totalValue);
}

function splitBetween(s: Stretch): string {
  return plural(s.parts.length, 'person', 'people');
}

function equalWeights(s: Stretch): boolean {
  return s.parts.every((p) => p.value.cmp(s.parts[0].value) === 0);
}

interface Term {
  calc: string;
  sentence: string;
}

export interface ShareRow {
  stretch: Stretch;
  /** How the stretch was shared, short: '$3.20 ÷ 5 = $0.64 a day', '40% of $128.19'. */
  how: string;
  amount: Fraction;
}

/** One person's share, one row per stretch they paid in (compact form for the PDF). */
export function shareRows(r: SplitOk, id: Id): ShareRow[] {
  const rows: ShareRow[] = [];
  for (const s of r.stretches) {
    const part = s.parts.find((p) => p.id === id);
    if (!part) continue;
    let how: string;
    if (s.method === 'weights') {
      const pd = perDay(r, s, part.value);
      const eq = pd.isInteger() && r.dailyCost.isInteger() ? '=' : '≈';
      how = equalWeights(s)
        ? `${money(r.dailyCost)} ÷ ${s.parts.length} ${eq} ${money(pd)} a day`
        : `weight ${trimNumber(part.value)} of ${trimNumber(s.totalValue)} ${eq} ${money(pd)} a day`;
    } else if (s.method === 'percentages') {
      how = `${trimNumber(part.value.mul(100).div(s.totalValue))}% of ${money(s.cost)}`;
    } else {
      how = `${trimNumber(part.value)} of ${trimNumber(s.totalValue)} portions of ${money(s.cost)}`;
    }
    rows.push({ stretch: s, how, amount: part.amount });
  }
  return rows;
}

/** Terms of one person's share: one per stretch they paid in. */
function personTerms(r: SplitOk, id: Id, names: Map<Id, string>): Term[] {
  const terms: Term[] = [];
  for (const s of r.stretches) {
    const part = s.parts.find((p) => p.id === id);
    const range = `${formatShortRange(s.start, s.end)} (${plural(s.days, 'day')})`;
    if (part) {
      if (s.method === 'weights') {
        const pd = perDay(r, s, part.value);
        const split = equalWeights(s)
          ? `split between ${splitBetween(s)}: ${approx(r.dailyCost)} ÷ ${s.parts.length} = ${approx(pd)} a day`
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
  }
  return terms;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function roundingNote(line: BreakdownLine): string | null {
  if (!line.roundingAdjustment) return null;
  const c = Math.abs(line.roundingAdjustment);
  return `${c === 1 ? '1 cent was' : `${c} cents were`} ${line.roundingAdjustment > 0 ? 'added' : 'taken off'} in rounding so the shares add up to the bill exactly.`;
}

/** Explanation of one person's share in plain words. */
function personExplanation(r: SplitOk, id: Id, names: Map<Id, string>, finalCents: number | null): { calc: string; text: string[] } {
  const person = r.people.find((p) => p.id === id)!;
  const terms = personTerms(r, id, names);
  const calc = terms.map((t) => t.calc).join(' + ');
  const text: string[] = [];
  const paid = r.stretches.filter((s) => s.parts.some((p) => p.id === id));
  const shareStr = finalCents != null ? formatCents(finalCents) : money(person.exact);

  if (paid.length === 1 && r.method === 'weights') {
    // The spec 4.7 wording for the simple case.
    const s = paid[0];
    const part = s.parts.find((p) => p.id === id)!;
    const pd = perDay(r, s, part.value);
    const how = equalWeights(s)
      ? `the cost was split between ${splitBetween(s)}: ${approx(r.dailyCost)} ÷ ${s.parts.length} = ${approx(pd)}`
      : `the cost was split by weight, yours is ${trimNumber(part.value)} of ${trimNumber(s.totalValue)}: ${approx(r.dailyCost)} × ${trimNumber(part.value)} ÷ ${trimNumber(s.totalValue)} = ${approx(pd)}`;
    text.push(
      `You lived here ${s.days} of those days (${formatShortRange(s.start, s.end)}). On each of those days ${how}.`,
    );
  } else {
    text.push(`You lived here ${person.daysPresent} of those days:`);
    for (const t of terms) text.push(`• ${t.sentence}`);
  }
  text.push(`Your share: ${calc} = ${shareStr}.`);
  return { calc, text };
}

export function explainLine(r: SplitOk, line: BreakdownLine, housemates: Housemate[]): LineExplanation {
  const names = new Map(housemates.map((h) => [h.id, h.name]));
  const header = [billHeadline(r), dailyCostLine(r)];
  const note = roundingNote(line);

  if (!line.isGroup) {
    const e = personExplanation(r, line.ids[0], names, line.cents);
    return { calc: e.calc, text: [...header, ...e.text, ...(note ? [note] : [])] };
  }
  // Group (couple, friends...): one amount, the sum of the members' shares (spec 4.7).
  const text = [...header];
  const amounts: string[] = [];
  for (const id of line.ids) {
    const p = r.people.find((x) => x.id === id)!;
    const e = personExplanation(r, id, names, null);
    text.push(`${p.name}:`);
    text.push(...e.text.map((t) => t.replace(/^You /, `${p.name} `).replace(/^Your share/, `${p.name}'s share`)));
    amounts.push(money(p.exact));
  }
  const calc = amounts.join(' + ');
  text.push(`Together: ${calc} = ${formatCents(line.cents)}.`);
  if (note) text.push(note);
  return { calc, text };
}
