/** Web preview: the bill file is kept as a data URI inside the saved app state. */
import type { BillFile } from '../state/model';

function toDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function keepBillFile(sourceUri: string, name: string, mimeType: string, _billId: string): Promise<BillFile> {
  const uri = sourceUri.startsWith('data:') ? sourceUri : await toDataUri(await (await fetch(sourceUri)).blob());
  return { uri, name, mimeType };
}

export function deleteBillFile(_file: BillFile | undefined): void {}

export async function readBase64(uri: string): Promise<string> {
  return uri.slice(uri.indexOf(',') + 1);
}

export function isPdf(file: BillFile): boolean {
  return file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
