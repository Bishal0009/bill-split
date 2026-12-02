/** Bill files are copied into the app's own documents folder so they stay with the bill. */
import { Directory, File, Paths } from 'expo-file-system';

import type { BillFile } from '../state/model';

function billsDir(): Directory {
  const dir = new Directory(Paths.document, 'bills');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function extensionFor(name: string, mimeType: string): string {
  const fromName = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  if (fromName) return fromName.toLowerCase();
  if (mimeType === 'application/pdf') return '.pdf';
  if (mimeType === 'image/png') return '.png';
  return '.jpg';
}

/** Copy a picked file (document picker or camera) into permanent storage. */
export async function keepBillFile(sourceUri: string, name: string, mimeType: string, billId: string): Promise<BillFile> {
  const src = new File(sourceUri);
  const dest = new File(billsDir(), `${billId}${extensionFor(name, mimeType)}`);
  if (dest.exists) dest.delete();
  src.copySync(dest);
  return { uri: dest.uri, name, mimeType };
}

export function deleteBillFile(file: BillFile | undefined): void {
  if (!file) return;
  try {
    const f = new File(file.uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

export async function readBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

export async function readBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

export function isPdf(file: BillFile): boolean {
  return file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
