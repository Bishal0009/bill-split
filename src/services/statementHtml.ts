/**
 * A statement for one person or group: a summary of the bills they owe (or all
 * their bills), then each bill's breakdown with their amounts highlighted.
 * Pure, so it can be tested.
 */
import { formatDate, formatRange, type ISODate } from '../core/dates';
import { formatCents } from '../core/money';
import { joinNames } from '../core/names';
import type { Housemate, Room } from '../core/types';
import type { OwedBill, Payer } from '../state/payments';
import { breakdownBody, esc, pdfPage } from './breakdownHtml';

export interface StatementItem extends OwedBill {
  billImageDataUri?: string;
  billPdfAppended?: boolean;
}

export function statementHtml(i: {
  payer: Payer;
  items: StatementItem[];
  householdName: string;
  housemates: Housemate[];
  rooms: Room[];
  today: ISODate;
}): string {
  const ids = i.items[0]?.line.ids ?? [];
  const names = joinNames(ids.map((id) => i.housemates.find((h) => h.id === id)?.name ?? '').filter(Boolean)) || i.payer.label;
  const owed = i.items.filter((x) => !x.paid).reduce((s, x) => s + x.line.cents, 0);
  const anyPaid = i.items.some((x) => x.paid);
  const anyPdf = i.items.some((x) => x.billPdfAppended);

  const rows = i.items
    .map(
      (x) =>
        `<div class="row keep"><div class="cells"><div class="c-who">${esc(x.bill.type.trim() || 'Bill')}</div><div class="c-period">${esc(
          x.bill.periodStart && x.bill.periodEnd ? formatRange(x.bill.periodStart, x.bill.periodEnd) : '',
        )}</div><div class="c-status ${x.paid ? 'paid' : 'unpaid'}">${x.paid ? 'Paid' : 'Not paid'}</div><div class="c-amt">${formatCents(x.line.cents)}</div></div></div>`,
    )
    .join('');

  const summary = `<p class="house">${esc(i.householdName)}</p>
<h1>Statement for ${esc(names)}</h1>
<p class="muted">${i.items.length} ${i.items.length === 1 ? 'bill' : 'bills'} &middot; made on ${esc(formatDate(i.today, true))}</p>
<div class="callout keep"><div class="ck">${owed ? 'Total to pay' : 'Nothing left to pay'}</div><div class="cv">${formatCents(owed)}</div>${
    anyPaid ? '<div class="cs">Bills already paid are listed for your records and not counted in the total.</div>' : ''
  }</div>
<h2>Bills</h2>
<div class="row head"><div class="cells"><div class="c-who">Bill</div><div class="c-period">Period</div><div class="c-status">Status</div><div class="c-amt">Your amount</div></div></div>
${rows}
<div class="row total keep"><div class="cells"><div class="c-who">Total to pay</div><div class="c-period"></div><div class="c-status"></div><div class="c-amt">${formatCents(owed)}</div></div></div>
<p class="muted small" style="margin-top:8px">Each bill's full breakdown follows on the next pages, with your amounts highlighted.${
    anyPdf ? ' Original bills that came as PDFs are attached at the end.' : ''
  }</p>
<footer>Made with BillSplit. All amounts in AUD.</footer>`;

  const pages = i.items
    .map(
      (x) =>
        `<div class="break"></div>${breakdownBody({
          result: x.result,
          householdName: i.householdName,
          provider: x.bill.provider,
          dueDate: x.bill.dueDate,
          housemates: i.housemates,
          rooms: i.rooms,
          billImageDataUri: x.billImageDataUri,
          billPdfAppended: x.billPdfAppended,
          highlightIds: x.line.ids,
          highlightPaid: x.paid,
          noFooter: true,
        })}`,
    )
    .join('\n');

  return pdfPage(
    `<style>.c-period{width:34%;color:#5b6470}.c-status{width:64px}.c-status.paid{color:#1a7f37;font-weight:600}.c-status.unpaid{color:#b26a00;font-weight:600}</style>${summary}${pages}`,
  );
}
