/** Create the breakdown PDF (with the original bill) and open the share sheet. */
import { File, Paths } from 'expo-file-system';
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
  });
  const printed = await Print.printToFileAsync({ html });

  const safe = `${opts.result.bill.type} ${opts.result.bill.periodStart} to ${opts.result.bill.periodEnd}`.replace(/[^\w\- ]+/g, '');
  const out = new File(Paths.cache, `${safe} breakdown.pdf`);
  if (out.exists) out.delete();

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
    out.write(await doc.save());
  } else {
    new File(printed.uri).copySync(out);
  }

  await Sharing.shareAsync(out.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: 'Share the bill breakdown',
  });
}
