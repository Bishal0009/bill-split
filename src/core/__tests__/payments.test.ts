import { describe, expect, test } from '@jest/globals';

import { newBill, type Bill } from '../../state/model';
import { billOwedCents, payers, withLinePaid } from '../../state/payments';
import type { Housemate, Room } from '../types';

const rooms: Room[] = [{ id: 'r1', name: 'Room 1' }, { id: 'r2', name: 'Room 2' }];
const hs: Housemate[] = [
  { id: 'me', name: 'Me', roomId: 'r1', moveIn: '2025-01-01', weight: 1, groupId: 'g-me-wife', relation: 'couple', isOwner: true },
  { id: 'wife', name: 'My wife', roomId: 'r1', moveIn: '2025-01-01', weight: 1, groupId: 'g-me-wife', relation: 'couple' },
  { id: 's', name: 'Suman', roomId: 'r2', moveIn: '2025-01-01', weight: 1, groupId: 'g-k-s', relation: 'couple' },
  { id: 'k', name: 'Saraswati', roomId: 'r2', moveIn: '2025-01-01', weight: 1, groupId: 'g-k-s', relation: 'couple' },
  { id: 'e', name: 'E', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
];

function bill(type: string, start: string, end: string, cents: number): Bill {
  const b = newBill('manual');
  b.type = type;
  b.periodStart = start;
  b.periodEnd = end;
  b.totalCents = cents;
  for (const f of Object.values(b.fields)) f.confirmed = true;
  return b;
}

describe('who owes me', () => {
  const internet = bill('Internet', '2026-08-01', '2026-08-31', 10000); // 20.00 each person
  const gas = bill('Gas', '2026-06-01', '2026-06-30', 5000); // 10.00 each person

  test('leaves the owner (and their couple line) out and adds up what is unpaid', () => {
    const list = payers([internet, gas], hs, rooms);
    expect(list.map((p) => [p.label, p.owedCents, p.bills.map((b) => b.title.split(',')[0])])).toEqual([
      ['Suman and Saraswati (couple)', 6000, ['Internet', 'Gas']],
      ['E', 3000, ['Internet', 'Gas']],
    ]);
    expect(billOwedCents(internet, hs, rooms)).toBe(6000);
  });

  test('marking a couple paid marks both, and unmarking undoes it', () => {
    const couple = payers([internet], hs, rooms)[0].bills[0].line;
    const paid = withLinePaid(internet, couple, true);
    expect(paid.paidIds?.sort()).toEqual(['k', 's']);
    const list = payers([paid, gas], hs, rooms);
    expect(list.map((p) => [p.label, p.owedCents])).toEqual([
      ['E', 3000],
      ['Suman and Saraswati (couple)', 2000],
    ]);
    expect(billOwedCents(paid, hs, rooms)).toBe(2000);
    expect(withLinePaid(paid, couple, false).paidIds).toEqual([]);
  });
});
