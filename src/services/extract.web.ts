/** Web preview: automatic bill reading only works in the phone app. */
import type { BillFile } from '../state/model';

export type ExtractedValues = {
  type: string | null;
  provider: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string | null;
  totalCents: number | null;
};

export const BILL_READING_AVAILABLE = false;

export async function extractBill(_file: BillFile): Promise<ExtractedValues> {
  throw new Error("Automatic bill reading isn't available in this browser preview. Enter the values from the bill below.");
}

export function describeExtractError(e: unknown): string {
  return e instanceof Error ? e.message : 'The bill could not be read.';
}
