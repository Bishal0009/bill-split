/** HTML of the shareable breakdown (spec 3 "Sharing the breakdown", 4.7). Pure, so it can be tested. */
import { formatRange, formatShortRange } from '../core/dates';
import { billHeadline, dailyCostLine, explainLine, stretchSplitLabel } from '../core/explain';
import { formatCents } from '../core/money';
import { money, type SplitOk } from '../core/split';
import type { Housemate, Room } from '../core/types';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface BreakdownHtmlInput {
  result: SplitOk;
  householdName: string;
  provider?: string;
  dueDate?: string;
  housemates: Housemate[];
  rooms: Room[];
  /** Data URI of the bill image, to include it in the PDF. */
  billImageDataUri?: string;
  /** True when the original bill is a PDF appended after this page. */
  billPdfAppended?: boolean;
}

export function breakdownHtml(i: BreakdownHtmlInput): string {
  const r = i.result;
  const names = new Map(i.housemates.map((h) => [h.id, h.name]));

  const stretchRows = r.stretches
    .map((s) => {
      const present = s.presentIds.map((id) => names.get(id)).join(', ') || 'nobody';
      const each = s.parts.map((p) => `${esc(names.get(p.id) ?? '')} ${money(p.amount)}`);
      return `<tr><td>${esc(formatShortRange(s.start, s.end))}<br><small>${s.days} days</small></td><td>${esc(present)}</td><td>${money(s.cost)}</td><td>${esc(stretchSplitLabel(s, names))}</td><td>${each.join('<br>')}</td></tr>`;
    })
    .join('');

  const explained = r.lines.map((l) => ({ line: l, e: explainLine(r, l, i.housemates) }));
  const lineRows = explained
    .map(({ line, e }) => `<tr><td>${esc(line.label)}</td><td>${esc(e.calc)}</td><td class="num">${formatCents(line.cents)}</td></tr>`)
    .join('');

  const details = explained
    .map(
      ({ line, e }) =>
        `<div class="person"><h3>${esc(line.label)}: ${formatCents(line.cents)}</h3>${e.text
          .slice(2)
          .map((t) => `<p>${esc(t)}</p>`)
          .join('')}</div>`,
    )
    .join('');

  const excluded = r.excludedIds.map((id) => names.get(id)).filter(Boolean);
  const notes: string[] = [];
  if (excluded.length) notes.push(`Not paying this bill: ${excluded.join(', ')}.`);
  if (r.roundingAdjusted) notes.push('Amounts were rounded to the cent and the leftover cent(s) given to the share(s) that lost the most in rounding, so the total matches the bill exactly.');

  const billInfo = [
    i.provider ? `Provider: ${esc(i.provider)}` : '',
    i.dueDate ? `Due: ${esc(formatRange(i.dueDate, i.dueDate))}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const billSection = i.billImageDataUri
    ? `<h2>The bill</h2><img class="bill" src="${i.billImageDataUri}">`
    : i.billPdfAppended
      ? '<p><em>The original bill is attached on the following pages.</em></p>'
      : '';

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1b1f24;font-size:12px;margin:24px}
h1{font-size:20px;margin:0 0 4px} h2{font-size:15px;margin:20px 0 6px} h3{font-size:13px;margin:12px 0 4px}
p{margin:3px 0} small{color:#5b6470} .muted{color:#5b6470}
table{border-collapse:collapse;width:100%;margin-top:4px} th,td{border:1px solid #d5dae0;padding:5px 6px;text-align:left;vertical-align:top}
th{background:#f1f4f7} .num{text-align:right;white-space:nowrap} tfoot td{font-weight:bold}
.person{page-break-inside:avoid;border-top:1px solid #e3e7eb;padding-top:4px}
img.bill{max-width:100%;border:1px solid #d5dae0;page-break-before:always}
</style></head><body>
<h1>${esc(i.householdName)}: ${esc(r.bill.type)} bill</h1>
<p>${esc(billHeadline(r))}</p>
${billInfo ? `<p class="muted">${billInfo}</p>` : ''}
<p>${esc(dailyCostLine(r))}</p>
<h2>Amount to pay</h2>
<table><thead><tr><th>Who</th><th>Calculation</th><th class="num">Amount</th></tr></thead>
<tbody>${lineRows}</tbody>
<tfoot><tr><td>Total</td><td></td><td class="num">${formatCents(r.lines.reduce((s, l) => s + l.cents, 0))}</td></tr></tfoot></table>
${notes.map((n) => `<p class="muted">${esc(n)}</p>`).join('')}
<h2>Who lived here when</h2>
<table><thead><tr><th>Days</th><th>Present</th><th>Cost</th><th>Split used</th><th>Each pays</th></tr></thead><tbody>${stretchRows}</tbody></table>
<h2>Each share explained</h2>
${details}
${billSection}
<p class="muted" style="margin-top:16px">Made with BillSplit. All amounts in AUD.</p>
</body></html>`;
}
