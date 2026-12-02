/** HTML of the shareable breakdown (spec 3 "Sharing the breakdown", 4.7). Pure, so it can be tested. */
import { formatRange, formatShortRange } from '../core/dates';
import { dailyCostLine, explainLine, roundingNote, shareRows, stretchSplitLabel } from '../core/explain';
import { formatCents } from '../core/money';
import { joinNames } from '../core/names';
import { money, type BreakdownLine, type SplitOk } from '../core/split';
import type { Housemate, Id, Room } from '../core/types';

export const esc = (s: string) =>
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
  /** People the PDF is for: their amounts are highlighted throughout. */
  highlightIds?: Id[];
  /** In a statement: the highlighted amount is already paid. */
  highlightPaid?: boolean;
  /** Leave out the footer (used inside a statement). */
  noFooter?: boolean;
}

/** The lines (a group as one) that hold any of the chosen people. */
export function highlightedLines(r: SplitOk, ids: Id[] | undefined): BreakdownLine[] {
  if (!ids?.length) return [];
  return r.lines.filter((l) => l.ids.some((id) => ids.includes(id)));
}

/** The breakdown's content, without the page wrapper (a statement puts several in one PDF). */
export function breakdownBody(i: BreakdownHtmlInput): string {
  const r = i.result;
  const names = new Map(i.housemates.map((h) => [h.id, h.name]));
  const nameOf = (id: Id) => names.get(id) ?? r.people.find((p) => p.id === id)?.name ?? '';
  const total = r.lines.reduce((sum, l) => sum + l.cents, 0);
  const chosen = highlightedLines(r, i.highlightIds);
  const isHl = (l: BreakdownLine) => chosen.includes(l);
  const hl = (l: BreakdownLine) => (isHl(l) ? ' hl' : '');
  const daysOf = (ids: Id[]) => {
    const d = [...new Set(ids.map((id) => r.people.find((p) => p.id === id)?.daysPresent ?? 0))];
    return d.join(' / ');
  };

  // Callout for the people this copy is for.
  const forNames = joinNames(chosen.flatMap((l) => l.ids.map(nameOf)));
  const forCents = chosen.reduce((sum, l) => sum + l.cents, 0);
  const callout = chosen.length
    ? `<div class="callout keep"><div class="ck">Amount for ${esc(forNames)}</div><div class="cv">${formatCents(forCents)}</div>${
        chosen.length > 1 ? `<div class="cs">${chosen.map((l) => `${esc(l.label)} ${formatCents(l.cents)}`).join(' &middot; ')}</div>` : ''
      }${i.highlightPaid ? '<div class="cs"><b>Already paid.</b></div>' : ''}<div class="cs">Highlighted in this breakdown. Everyone's amounts are shown so you can check the whole bill.</div></div>`
    : '';

  const lineRows = r.lines
    .map((l) => {
      const e = explainLine(r, l, i.housemates);
      return `<div class="row keep${hl(l)}"><div class="cells"><div class="c-who">${esc(l.label)}</div><div class="c-days">${daysOf(l.ids)}</div><div class="c-calc">${esc(e.calc)}</div><div class="c-amt">${formatCents(l.cents)}</div></div></div>`;
    })
    .join('');

  const stretchBlocks = r.stretches
    .map((s) => {
      const payers = r.lines
        .map((l) => {
          const parts = s.parts.filter((p) => l.ids.includes(p.id));
          if (!parts.length) return '';
          const amount = parts.reduce((sum, p) => sum.add(p.amount), parts[0].amount.sub(parts[0].amount));
          const label = parts.length === l.ids.length ? l.label : nameOf(parts[0].id);
          return `<div class="pay${hl(l)}"><span>${esc(label)}</span><span>${money(amount)}</span></div>`;
        })
        .join('');
      return `<div class="stretch keep"><div class="sh"><div><b>${esc(formatShortRange(s.start, s.end))}</b> <span class="muted">&middot; ${s.days} days</span></div><div><b>${money(s.cost)}</b> <span class="muted">&middot; ${esc(stretchSplitLabel(s, names))}</span></div></div>${payers}</div>`;
    })
    .join('');

  const rowsHtml = (id: Id) =>
    shareRows(r, id)
      .map(
        (x) =>
          `<div class="srow"><span class="sd">${esc(formatShortRange(x.stretch.start, x.stretch.end))} <span class="muted">(${x.stretch.days} days)</span></span><span class="sw">${esc(x.how)}</span><span class="sa">${money(x.amount)}</span></div>`,
      )
      .join('');
  const sameRows = (a: Id, b: Id) => {
    const ra = shareRows(r, a);
    const rb = shareRows(r, b);
    return ra.length === rb.length && ra.every((x, k) => x.stretch.key === rb[k].stretch.key && x.amount.cmp(rb[k].amount) === 0);
  };

  const details = r.lines
    .map((l) => {
      const note = roundingNote(l);
      let inner = '';
      if (!l.isGroup) {
        inner = rowsHtml(l.ids[0]);
      } else {
        const members = l.ids.map((id) => r.people.find((p) => p.id === id)!);
        const sum = `${members.map((m) => money(m.exact)).join(' + ')} = ${formatCents(l.cents)}`;
        if (l.ids.every((id) => sameRows(l.ids[0], id))) {
          inner = `${rowsHtml(l.ids[0])}<div class="tot">${esc(joinNames(members.map((m) => m.name)))} each ${money(members[0].exact)}. Together ${sum}</div>`;
        } else {
          inner = `${members.map((m) => `<div class="sub">${esc(m.name)}: ${money(m.exact)}</div>${rowsHtml(m.id)}`).join('')}<div class="tot">Together ${sum}</div>`;
        }
      }
      return `<div class="person keep${hl(l)}"><div class="ph"><span>${esc(l.label)}</span><span>${formatCents(l.cents)}</span></div>${inner}${note ? `<div class="muted small">${esc(note)}</div>` : ''}</div>`;
    })
    .join('');

  const excluded = r.excludedIds.map((id) => names.get(id)).filter(Boolean) as string[];
  const notes: string[] = [];
  if (excluded.length) notes.push(`Not paying this bill: ${joinNames(excluded)}.`);
  if (r.roundingAdjusted) notes.push('Amounts are rounded to the cent. Any leftover cent goes to the share that lost the most in rounding, so the amounts add up to the bill exactly.');

  const facts = [
    ['Bill period', formatRange(r.bill.periodStart, r.bill.periodEnd), `${r.days} days`],
    ['Bill total', formatCents(r.bill.totalCents), i.provider ?? ''],
    ['Cost per day', dailyCostLine(r).replace(/^Daily cost: .* = /, '').replace(/\.$/, ''), 'shared by who lived here'],
    ...(i.dueDate ? [['Due date', formatRange(i.dueDate, i.dueDate), '']] : []),
  ];

  const billSection = i.billImageDataUri
    ? `<h2 class="break">The bill</h2><img class="bill" src="${i.billImageDataUri}">`
    : i.billPdfAppended
      ? '<p class="muted small" style="margin-top:10px"><em>The original bill is attached at the end of this PDF.</em></p>'
      : '';

  return `<p class="house">${esc(i.householdName)}</p>
<h1>${esc(r.bill.type)} bill breakdown</h1>
<div class="facts keep">${facts.map(([k, v, sub]) => `<div class="fact"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div>`).join('')}</div>
${callout}
<h2>Amount to pay</h2>
<div class="row head"><div class="cells"><div class="c-who">Who</div><div class="c-days">Days</div><div class="c-calc">How it's worked out</div><div class="c-amt">Amount</div></div></div>
${lineRows}
<div class="row total keep"><div class="cells"><div class="c-who">Total</div><div class="c-days"></div><div class="c-calc"></div><div class="c-amt">${formatCents(total)}</div></div></div>
${notes.length ? `<div class="notes">${notes.map((n) => `<p class="muted small">${esc(n)}</p>`).join('')}</div>` : ''}
<h2>Who lived here when</h2>
<p class="muted small" style="margin-bottom:4px">The bill is split day by day between the people living here on each day.</p>
${stretchBlocks}
<h2>Each share explained</h2>
${details}
${billSection}
${i.noFooter ? '' : '<footer>Made with BillSplit. All amounts in AUD.</footer>'}
`;
}

export const PDF_STYLE = `
@page{margin:12mm}
*{box-sizing:border-box}
body{font-family:-apple-system,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#1b1f24;font-size:11px;line-height:1.4;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.keep{page-break-inside:avoid;break-inside:avoid}
.house{color:#5b6470;font-size:10px;text-transform:uppercase;letter-spacing:.06em;margin:0}
h1{font-size:20px;margin:2px 0 10px}
h2{font-size:13px;margin:16px 0 6px;padding-bottom:3px;border-bottom:2px solid #1f6feb;page-break-after:avoid;break-after:avoid}
p{margin:2px 0} .muted{color:#5b6470} .small{font-size:10px}
.facts{display:flex;gap:6px}
.fact{flex:1;background:#f1f4f7;border-radius:6px;padding:6px 8px}
.fact .k{font-size:9px;color:#5b6470;text-transform:uppercase;letter-spacing:.04em}
.fact .v{font-size:12.5px;font-weight:700;margin-top:1px} .fact .s{font-size:9px;color:#5b6470}
.callout{margin-top:10px;border:2px solid #e0a800;background:#fff4d6;border-radius:8px;padding:8px 10px}
.callout .ck{font-size:11px;font-weight:600} .callout .cv{font-size:20px;font-weight:800} .callout .cs{font-size:10px;color:#5b4300;margin-top:1px}
.row{border-bottom:1px solid #e3e7eb} .cells{display:flex;gap:8px;padding:5px 6px;align-items:baseline}
.c-who{flex:1;font-weight:600} .c-days{width:44px;text-align:right} .c-calc{width:36%;color:#5b6470} .c-amt{width:70px;text-align:right;font-weight:700;font-size:12px;white-space:nowrap}
.head .cells{font-size:9px;text-transform:uppercase;letter-spacing:.04em;color:#5b6470;font-weight:600;padding-top:0}
.head .c-who,.head .c-amt{font-weight:600;font-size:9px}
.total{border-bottom:none;border-top:2px solid #1b1f24} .total .c-who,.total .c-amt{font-weight:800;font-size:12px}
.hl{background:#fff4d6} .row.hl .c-who:before,.pay.hl span:first-child:before{content:"▶ ";color:#c48a00;font-size:8px}
.notes{margin-top:5px}
.stretch{border:1px solid #e3e7eb;border-radius:6px;padding:4px 8px;margin-bottom:4px}
.sh{display:flex;justify-content:space-between;gap:8px;margin-bottom:2px;flex-wrap:wrap}
.pay{display:flex;justify-content:space-between;gap:10px;padding:1px 4px;border-radius:3px} .pay span:last-child{white-space:nowrap}
.person{border:1px solid #e3e7eb;border-radius:6px;padding:5px 8px;margin-bottom:4px}
.person.hl{border:2px solid #e0a800}
.ph{display:flex;justify-content:space-between;font-weight:700;font-size:12px}
.sub{font-weight:600;margin-top:4px}
.srow{display:flex;gap:8px;padding:1px 0} .sd{width:34%} .sw{flex:1;color:#5b6470} .sa{width:60px;text-align:right;white-space:nowrap}
.tot{font-weight:600;margin-top:2px}
.break{page-break-before:always;break-before:page}
img.bill{max-width:100%;border:1px solid #d5dae0}
footer{margin-top:12px;color:#5b6470;font-size:9px}
`;

/** A whole HTML page for the PDF printer. */
export function pdfPage(body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${PDF_STYLE}</style></head><body>
${body}
</body></html>`;
}

export function breakdownHtml(i: BreakdownHtmlInput): string {
  return pdfPage(breakdownBody(i));
}
