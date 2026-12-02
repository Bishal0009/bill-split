/** HTML of the shareable breakdown (spec 3 "Sharing the breakdown", 4.7). Pure, so it can be tested. */
import { formatRange, formatShortRange } from '../core/dates';
import { billHeadline, dailyCostLine, explainLine, stretchAmounts, stretchPresent, stretchSplitLabel } from '../core/explain';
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

/** Turn explanation paragraphs into HTML: 'Name:' becomes a small heading, '• ' lines a list. */
function paragraphsHtml(text: string[]): string {
  let html = '';
  let inList = false;
  for (const t of text) {
    const bullet = t.startsWith('• ');
    if (bullet && !inList) html += '<ul>';
    if (!bullet && inList) html += '</ul>';
    inList = bullet;
    if (bullet) html += `<li>${esc(t.slice(2))}</li>`;
    else if (/^[^.]{1,40}:$/.test(t) && !t.includes(' lived here')) html += `<h4>${esc(t.slice(0, -1))}</h4>`;
    else if (/^(Your share|Together|.+'s share):/.test(t)) html += `<p class="sum">${esc(t)}</p>`;
    else html += `<p>${esc(t)}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}

export function breakdownHtml(i: BreakdownHtmlInput): string {
  const r = i.result;
  const names = new Map(i.housemates.map((h) => [h.id, h.name]));
  const total = r.lines.reduce((sum, l) => sum + l.cents, 0);
  const daysOf = (ids: string[]) => {
    const d = [...new Set(ids.map((id) => r.people.find((p) => p.id === id)?.daysPresent ?? 0))];
    return d.length === 1 ? `${d[0]}` : d.join(' / ');
  };

  const explained = r.lines.map((l) => ({ line: l, e: explainLine(r, l, i.housemates) }));
  const lineRows = explained
    .map(
      ({ line, e }) =>
        `<tr><td class="who">${esc(line.label)}</td><td class="num">${daysOf(line.ids)}</td><td class="calc">${esc(e.calc)}</td><td class="num amt">${formatCents(line.cents)}</td></tr>`,
    )
    .join('');

  const stretchRows = r.stretches
    .map((s) => {
      const each = stretchAmounts(r, s)
        .map((a) => `<div class="pay"><span>${esc(a.label)}</span><span>${money(a.amount)}</span></div>`)
        .join('');
      return `<tr><td><b>${esc(formatShortRange(s.start, s.end))}</b><br><small>${s.days} days</small></td><td>${esc(stretchPresent(r, s, names))}</td><td class="num">${money(s.cost)}<br><small>${esc(stretchSplitLabel(s, names))}</small></td><td>${each}</td></tr>`;
    })
    .join('');

  const details = explained
    .map(({ line, e }) => `<div class="person"><h3><span>${esc(line.label)}</span><span>${formatCents(line.cents)}</span></h3>${paragraphsHtml(e.text.slice(2))}</div>`)
    .join('');

  const excluded = r.excludedIds.map((id) => names.get(id)).filter(Boolean);
  const notes: string[] = [];
  if (excluded.length) notes.push(`Not paying this bill: ${excluded.join(', ')}.`);
  if (r.roundingAdjusted) notes.push('Amounts are rounded to the cent. Any leftover cent goes to the share that lost the most in rounding, so the amounts add up to the bill exactly.');

  const facts = [
    ['Bill period', `${formatRange(r.bill.periodStart, r.bill.periodEnd)}`, `${r.days} days`],
    ['Bill total', formatCents(r.bill.totalCents), i.provider ? esc(i.provider) : ''],
    ['Cost per day', dailyCostLine(r).replace(/^Daily cost: .* = /, '').replace(/\.$/, ''), 'shared by who lived here'],
    ...(i.dueDate ? [['Due date', formatRange(i.dueDate, i.dueDate), '']] : []),
  ];

  const billSection = i.billImageDataUri
    ? `<h2 class="break">The bill</h2><img class="bill" src="${i.billImageDataUri}">`
    : i.billPdfAppended
      ? '<p class="muted"><em>The original bill is attached on the following pages.</em></p>'
      : '';

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@page{margin:18mm 14mm}
body{font-family:-apple-system,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#1b1f24;font-size:11.5px;line-height:1.45;margin:0}
.house{color:#5b6470;font-size:11px;text-transform:uppercase;letter-spacing:.06em;margin:0}
h1{font-size:22px;margin:2px 0 14px}
h2{font-size:14px;margin:22px 0 8px;page-break-after:avoid;break-after:avoid;padding-bottom:4px;border-bottom:2px solid #1f6feb;color:#1b1f24}
h3{font-size:12.5px;margin:0 0 4px;display:flex;justify-content:space-between}
h4{font-size:11.5px;margin:8px 0 2px;color:#1b1f24}
p{margin:2px 0} small,.muted{color:#5b6470} ul{margin:2px 0 4px;padding-left:16px} li{margin:1px 0}
.facts{display:flex;gap:8px;margin-bottom:6px}
.fact{flex:1;background:#f4f6f8;border-radius:8px;padding:8px 10px}
.fact .k{font-size:10px;color:#5b6470;text-transform:uppercase;letter-spacing:.04em}
.fact .v{font-size:14px;font-weight:700;margin-top:2px} .fact .s{font-size:10px;color:#5b6470}
table{border-collapse:collapse;width:100%} th,td{padding:7px 8px;text-align:left;vertical-align:top;border-bottom:1px solid #e3e7eb}
th{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#5b6470;border-bottom:1px solid #c9d0d8}
.num{text-align:right;white-space:nowrap} .amt{font-weight:700;font-size:13px} .who{font-weight:600} .calc{color:#5b6470}
tr.total td{border-top:2px solid #1b1f24;border-bottom:none;font-weight:700;font-size:13px}
.pay{display:flex;justify-content:space-between;gap:10px} .pay span:last-child{white-space:nowrap}
.person{page-break-inside:avoid;border:1px solid #e3e7eb;border-radius:8px;padding:10px 12px;margin-bottom:8px}
.sum{font-weight:600}
.notes{margin-top:8px} .notes p{color:#5b6470}
tr{page-break-inside:avoid}
.break{page-break-before:always}
img.bill{max-width:100%;border:1px solid #d5dae0}
footer{margin-top:18px;color:#5b6470;font-size:10px}
</style></head><body>
<p class="house">${esc(i.householdName)}</p>
<h1>${esc(r.bill.type)} bill breakdown</h1>
<div class="facts">${facts.map(([k, v, sub]) => `<div class="fact"><div class="k">${k}</div><div class="v">${esc(v)}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`).join('')}</div>
<h2>Amount to pay</h2>
<table><thead><tr><th>Who</th><th class="num">Days here</th><th>How it's worked out</th><th class="num">Amount</th></tr></thead>
<tbody>${lineRows}<tr class="total"><td>Total</td><td></td><td></td><td class="num">${formatCents(total)}</td></tr></tbody></table>
${notes.length ? `<div class="notes">${notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
<h2>Who lived here when</h2>
<p class="muted" style="margin-bottom:6px">The bill is split day by day between the people living here on each day.</p>
<table><thead><tr><th style="width:15%">Dates</th><th style="width:30%">Living here</th><th class="num" style="width:17%">Cost</th><th>Each pays</th></tr></thead><tbody>${stretchRows}</tbody></table>
<h2>Each share explained</h2>
${details}
${billSection}
<footer>Made with BillSplit. All amounts in AUD.</footer>
</body></html>`;
}
