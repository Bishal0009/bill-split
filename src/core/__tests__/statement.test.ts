import { describe, expect, test } from '@jest/globals';

import { statementHtml } from '../../services/statementHtml';
import { newBill, type Bill } from '../../state/model';
import { payers, withLinePaid } from '../../state/payments';
import type { Housemate, Room } from '../types';

const rooms: Room[] = [{ id: 'r1', name: 'Room 1' }, { id: 'r2', name: 'Room 2' }];
const hs: Housemate[] = [
  { id: 'me', name: 'Me', roomId: 'r1', moveIn: '2025-01-01', weight: 1, isOwner: true },
  { id: 's', name: 'Suman Bhai', roomId: 'r2', moveIn: '2025-01-01', weight: 1, groupId: 'g', relation: 'couple' },
  { id: 'k', name: 'Saraswati baini', roomId: 'r2', moveIn: '2025-01-01', weight: 1, groupId: 'g', relation: 'couple' },
];
function bill(type: string, start: string, end: string, cents: number): Bill {
  const b = newBill('manual');
  Object.assign(b, { type, periodStart: start, periodEnd: end, totalCents: cents });
  for (const f of Object.values(b.fields)) f.confirmed = true;
  return b;
}

describe('statement for a person or group', () => {
  const internet = bill('Internet', '2026-11-01', '2026-11-30', 9000); // $30 each person
  const gasBill = bill('Gas', '2026-08-28', '2026-11-26', 30000); // $100 each person

  test('summary of unpaid bills, then each breakdown highlighted for them', () => {
    let list = payers([internet, gasBill], hs, rooms);
    const gas = list[0].bills.find((b) => b.bill.type === 'Gas')!;
    const paidGas = withLinePaid(gasBill, gas.line, true);
    list = payers([internet, paidGas], hs, rooms);
    const p = list[0];
    const html = statementHtml({ payer: p, items: p.bills, householdName: 'My home', housemates: hs, rooms, today: '2026-12-02' });
    expect(html).toContain('Statement for Suman Bhai and Saraswati baini');
    expect(html).toContain('2 bills');
    expect(html).toContain('Total to pay');
    expect(html).toContain('$60.00');
    expect(html).toContain('>Paid<');
    expect(html).toContain('>Not paid<');
    expect((html.match(/Amount for Suman Bhai and Saraswati baini/g) ?? []).length).toBe(2);
    expect(html).not.toContain('$260.00');
  });
});
