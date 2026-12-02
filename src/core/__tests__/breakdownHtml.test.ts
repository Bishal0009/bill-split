import { describe, expect, test } from '@jest/globals';

import { breakdownHtml } from '../../services/breakdownHtml';
import { calculateSplit, type SplitOk } from '../split';
import { DEFAULT_SPLIT, type Housemate, type Room } from '../types';

describe('breakdown PDF content', () => {
  const rooms: Room[] = [
    { id: 'r1', name: 'Room 1' },
    { id: 'r2', name: 'Room 2' },
    { id: 'r3', name: 'Room 3' },
  ];
  const hs: Housemate[] = [
    { id: 'a', name: 'A', roomId: 'r1', moveIn: '2025-06-01', weight: 1, groupId: 'g-a-b', relation: 'couple' },
    { id: 'b', name: 'B', roomId: 'r1', moveIn: '2025-06-01', weight: 1, groupId: 'g-a-b', relation: 'couple' },
    { id: 'c', name: 'C', roomId: 'r2', moveIn: '2025-06-01', weight: 1, groupId: 'g-c-d', relation: 'couple' },
    { id: 'd', name: 'D', roomId: 'r2', moveIn: '2025-06-01', weight: 1, groupId: 'g-c-d', relation: 'couple' },
    { id: 'e', name: 'E', roomId: 'r3', moveIn: '2025-06-01', moveOut: '2026-02-09', weight: 1 },
    { id: 'f', name: 'F', roomId: 'r3', moveIn: '2026-02-17', weight: 1 },
  ];
  const result = calculateSplit({
    bill: { type: 'Electricity', periodStart: '2026-01-01', periodEnd: '2026-03-31', totalCents: 90000 },
    rooms,
    housemates: hs,
    split: DEFAULT_SPLIT,
  }) as SplitOk;

  test('shows couples as one line, the total, and the explanations', () => {
    const html = breakdownHtml({ result, householdName: 'Test flat', housemates: hs, rooms });
    expect(html).toContain('A and B (couple)');
    expect(html).toContain('$367.00');
    expect(html).toContain('$900.00');
    expect(html).toContain('$10.00 ÷ 5 = $2.00 a day');
    expect(html).not.toContain('<td>A</td>');
  });

  test('highlights the people the PDF is for, with their combined amount', () => {
    const html = breakdownHtml({ result, householdName: 'Test flat', housemates: hs, rooms, highlightIds: ['e', 'f'] });
    expect(html).toContain('Amount for E and F');
    expect(html).toContain('$166.00');
    expect((html.match(/ hl"/g) ?? []).length).toBeGreaterThan(3);
    const plain = breakdownHtml({ result, householdName: 'Test flat', housemates: hs, rooms });
    expect(plain).not.toContain('Amount for');
    expect(plain).not.toContain(' hl"');
  });

  test('escapes names', () => {
    const html = breakdownHtml({
      result,
      householdName: '<script>x</script>',
      housemates: hs,
      rooms,
    });
    expect(html).not.toContain('<script>x');
  });
});
