/** Create breakdown and statement PDFs (with the original bills) and open the share sheet. */
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PDFDocument } from 'pdf-lib';
import { Platform } from 'react-native';

import { toISODate } from '../core/dates';
import type { SplitOk } from '../core/split';
import type { Housemate, Room } from '../core/types';
import type { Bill, BillFile } from '../state/model';
import type { Payer } from '../state/payments';
import { breakdownHtml } from './breakdownHtml';
import { isPdf, readBase64, readBytes } from './files';
import { statementHtml, type StatementItem } from './statementHtml';

export const PDF_SHARING_AVAILABLE = true;

/** A plain file name (letters, digits, dashes): iOS refused to share a file whose name had spaces. */
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The bill as an image data URI, or undefined if it isn't an image or can't be read. */
async function billImage(bill: Bill): Promise<string | undefined> {
  if (!bill.file || isPdf(bill.file)) return undefined;
  try {
    return `data:${bill.file.mimeType};base64,${await readBase64(bill.file.uri)}`;
  } catch (e) {
    console.warn('Could not read the bill image', e);
    return undefined;
  }
}

const pdfFile = (bill: Bill): BillFile | undefined => (bill.file && isPdf(bill.file) ? bill.file : undefined);

/** Print the HTML (A4), append the original PDF bills, save under `name` and open the share sheet. */
async function printAndShare(html: string, attachments: BillFile[], name: string, dialogTitle: string): Promise<void> {
  // iOS ignores CSS page margins, so they are given here; Android uses the CSS @page margin.
  const printed = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
    ...(Platform.OS === 'ios' ? { margins: { left: 34, right: 34, top: 34, bottom: 34 } } : {}),
  });

  const out = new File(Paths.cache, name);
  if (out.exists) out.delete();

  let bytes: Uint8Array;
  if (attachments.length) {
    const doc = await PDFDocument.load(await readBytes(printed.uri));
    for (const f of attachments) {
      // A missing or unreadable bill file is skipped; the breakdown is still shared.
      try {
        const original = await PDFDocument.load(await readBytes(f.uri), { ignoreEncryption: true });
        const pages = await doc.copyPages(original, original.getPageIndices());
        pages.forEach((p) => doc.addPage(p));
      } catch (e) {
        console.warn('Could not attach the original bill PDF', e);
      }
    }
    bytes = await doc.save();
  } else {
    bytes = await readBytes(printed.uri);
  }
  out.create();
  out.write(bytes);

  const shareOptions = { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle };
  try {
    await Sharing.shareAsync(out.uri, shareOptions);
  } catch (e) {
    // Last resort: share the printed file as it is (without the attached bill pages).
    if (attachments.length) throw e;
    await Sharing.shareAsync(printed.uri, shareOptions);
  }
}

export async function shareBreakdownPdf(opts: {
  result: SplitOk;
  bill: Bill;
  householdName: string;
  housemates: Housemate[];
  rooms: Room[];
  /** People the PDF is for: their amounts are highlighted. */
  highlightIds?: string[];
}): Promise<void> {
  const { bill } = opts;
  const pdfBill = pdfFile(bill);
  const html = breakdownHtml({
    result: opts.result,
    householdName: opts.householdName,
    provider: bill.provider,
    dueDate: bill.dueDate,
    housemates: opts.housemates,
    rooms: opts.rooms,
    billImageDataUri: await billImage(bill),
    billPdfAppended: !!pdfBill,
    highlightIds: opts.highlightIds,
  });
  const forNames = opts.housemates.filter((h) => opts.highlightIds?.includes(h.id)).map((h) => slug(h.name));
  const name = `${slug(opts.result.bill.type) || 'bill'}-${opts.result.bill.periodStart}-to-${opts.result.bill.periodEnd}${forNames.length ? `-for-${forNames.join('-')}` : ''}.pdf`;
  await printAndShare(html, pdfBill ? [pdfBill] : [], name, 'Share the bill breakdown');
}

/** One PDF for a person or group: a summary of their bills, then each bill's breakdown highlighted for them. */
export async function shareStatementPdf(opts: {
  payer: Payer;
  includePaid: boolean;
  householdName: string;
  housemates: Housemate[];
  rooms: Room[];
}): Promise<void> {
  const chosen = opts.payer.bills.filter((b) => opts.includePaid || !b.paid);
  if (!chosen.length) throw new Error('There are no bills to include.');
  const items: StatementItem[] = [];
  for (const b of chosen) {
    items.push({ ...b, billImageDataUri: await billImage(b.bill), billPdfAppended: !!pdfFile(b.bill) });
  }
  const html = statementHtml({
    payer: opts.payer,
    items,
    householdName: opts.householdName,
    housemates: opts.housemates,
    rooms: opts.rooms,
    today: toISODate(new Date()),
  });
  const names = chosen[0].line.ids.map((id) => slug(opts.housemates.find((h) => h.id === id)?.name ?? '')).filter(Boolean);
  const name = `statement-for-${names.join('-') || 'housemate'}-${toISODate(new Date())}.pdf`;
  const attachments = chosen.map((b) => pdfFile(b.bill)).filter((f): f is BillFile => !!f);
  await printAndShare(html, attachments, name, 'Share the statement');
}
