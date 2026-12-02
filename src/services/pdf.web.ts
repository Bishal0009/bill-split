/** Web preview: the browser frame can't create or share files, so PDF sharing only works in the phone app. */
import type { SplitOk } from '../core/split';
import type { Housemate, Room } from '../core/types';
import type { Bill } from '../state/model';

export const PDF_SHARING_AVAILABLE = false;

export async function shareBreakdownPdf(_opts: {
  result: SplitOk;
  bill: Bill;
  householdName: string;
  housemates: Housemate[];
  rooms: Room[];
}): Promise<void> {
  throw new Error('Sharing as PDF works in the phone app. This preview shows the same breakdown on screen.');
}

export async function shareStatementPdf(_opts: unknown): Promise<void> {
  throw new Error('Sharing a statement works in the phone app.');
}
