/** Create the breakdown PDF (with the original bill) and open the share sheet. */
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PDFDocument } from 'pdf-lib';

import type { SplitOk } from '../core/split';
import type { Housemate, Room } from '../core/types';
import type { Bill } from '../state/model';
import { breakdownHtml } from './breakdownHtml';
import { isPdf, readBase64, readBytes } from './files';

export const PDF_SHARING_AVAILABLE = true;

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
  const pdfBill = bill.file && isPdf(bill.file) ? bill.file : undefined;
  const imageBill = bill.file && !pdfBill ? bill.file : undefined;
  const billImageDataUri = imageBill ? `data:${imageBill.mimeType};base64,${await readBase64(imageBill.uri)}` : undefined;

  const html = breakdownHtml({
    result: opts.result,
    householdName: opts.householdName,
    provider: bill.provider,
    dueDate: bill.dueDate,
    housemates: opts.housemates,
    rooms: opts.rooms,
    billImageDataUri,
    billPdfAppended: !!pdfBill,
    highlightIds: opts.highlightIds,
  });
  // A4. iOS ignores CSS page margins, so they are given here; Android uses the CSS @page margin.
  const printed = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
    ...(Platform.OS === 'ios' ? { margins: { left: 34, right: 34, top: 34, bottom: 34 } } : {}),
  });

  // A plain file name (letters, digits, dashes): iOS refused to share a file whose name had spaces.
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const forNames = opts.housemates.filter((h) => opts.highlightIds?.includes(h.id)).map((h) => slug(h.name));
  const name = `${slug(opts.result.bill.type) || 'bill'}-${opts.result.bill.periodStart}-to-${opts.result.bill.periodEnd}${forNames.length ? `-for-${forNames.join('-')}` : ''}.pdf`;
  const out = new File(Paths.cache, name);
  if (out.exists) out.delete();

  let bytes: Uint8Array;
  if (pdfBill) {
    // Append the original bill's pages after the breakdown.
    const doc = await PDFDocument.load(await readBytes(printed.uri));
    try {
      const original = await PDFDocument.load(await readBytes(pdfBill.uri), { ignoreEncryption: true });
      const pages = await doc.copyPages(original, original.getPageIndices());
      pages.forEach((p) => doc.addPage(p));
    } catch (e) {
      console.warn('Could not attach the original bill PDF', e);
    }
    bytes = await doc.save();
  } else {
    bytes = await readBytes(printed.uri);
  }
  out.create();
  out.write(bytes);

  const shareOptions = { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share the bill breakdown' };
  try {
    await Sharing.shareAsync(out.uri, shareOptions);
  } catch (e) {
    // Last resort: share the printed file as it is (without the attached bill pages).
    if (pdfBill) throw e;
    await Sharing.shareAsync(printed.uri, shareOptions);
  }
}
