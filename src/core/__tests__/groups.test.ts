import { describe, expect, test } from '@jest/globals';

import { migrateHousemates, withHousemateSaved } from '../../state/model';
import { breakdownHtml } from '../../services/breakdownHtml';
import { stretchAmounts, stretchPresent } from '../explain';
import { calculateSplit, money, type SplitOk } from '../split';
import { DEFAULT_SPLIT, type Housemate } from '../types';

const person = (id: string, name: string, extra: Partial<Housemate> = {}): Housemate => ({
  id,
  name,
  roomId: 'r1',
  moveIn: '2024-10-02',
  weight: 1,
  ...extra,
});
const rooms = [{ id: 'r1', name: 'Master bedroom' }, { id: 'r2', name: 'Second bedroom' }];
const groupsOf = (list: Housemate[]) => {
  const m = new Map<string, string[]>();
  for (const h of list) if (h.groupId) m.set(h.groupId, [...(m.get(h.groupId) ?? []), `${h.id}:${h.relation}`]);
  return [...m.values()];
};

function household(): Housemate[] {
  let list: Housemate[] = [];
  list = withHousemateSaved(list, person('me', 'Me', { isOwner: true }));
  list = withHousemateSaved(list, person('wife', 'My wife'), ['me'], 'couple');
  list = withHousemateSaved(list, person('deepa', 'Deepa', { roomId: 'r2' }));
  list = withHousemateSaved(list, person('ichyaa', 'Ichyaa', { roomId: 'r2' }), ['deepa'], 'friends');
  list = withHousemateSaved(list, person('swastika', 'Swastika', { roomId: 'r2', moveIn: '2026-08-11' }));
  return list;
}

describe('groups (couples, friends, siblings...)', () => {
  test('any number of groups, each with its own relation', () => {
    expect(groupsOf(household())).toEqual([
      ['me:couple', 'wife:couple'],
      ['deepa:friends', 'ichyaa:friends'],
    ]);
  });

  test('a group can have three people, and leaving it leaves the rest together', () => {
    let list = household();
    const s = list.find((h) => h.id === 'swastika')!;
    list = withHousemateSaved(list, s, ['deepa', 'ichyaa'], 'friends');
    expect(groupsOf(list)[1]).toEqual(['deepa:friends', 'ichyaa:friends', 'swastika:friends']);
    list = withHousemateSaved(list, list.find((h) => h.id === 'swastika')!, []);
    expect(groupsOf(list)[1]).toEqual(['deepa:friends', 'ichyaa:friends']);
    // Ichyaa leaves: Deepa is alone, so the group ends.
    list = withHousemateSaved(list, list.find((h) => h.id === 'ichyaa')!, []);
    expect(groupsOf(list)).toEqual([['me:couple', 'wife:couple']]);
  });

  test('old couple links (partnerId) become couple groups', () => {
    const list = migrateHousemates([
      person('a', 'A', { partnerId: 'b' }),
      person('b', 'B', { partnerId: 'a' }),
      person('c', 'C', { partnerId: 'a' }),
    ]);
    expect(groupsOf(list)).toEqual([['a:couple', 'b:couple']]);
    expect(list.some((h) => 'partnerId' in h)).toBe(false);
  });

  test('each group shows as one combined line, with its relation', () => {
    const r = calculateSplit({
      bill: { type: 'Internet', periodStart: '2026-08-01', periodEnd: '2026-08-20', totalCents: 9000 },
      rooms,
      housemates: household(),
      split: DEFAULT_SPLIT,
    }) as SplitOk;
    expect(r.lines.map((l) => [l.label, l.cents])).toEqual([
      ['Me and My wife (couple)', 4050],
      ['Deepa and Ichyaa (friends)', 4050],
      ['Swastika', 900],
    ]);
    const names = new Map(household().map((h) => [h.id, h.name]));
    const shown = r.stretches.map((s) => [stretchPresent(r, s, names), stretchAmounts(r, s).map((a) => `${a.label} ${money(a.amount)}`)]);
    expect(shown).toEqual([
      ['Me and My wife (couple), Deepa and Ichyaa (friends)', ['Me and My wife (couple) $22.50', 'Deepa and Ichyaa (friends) $22.50']],
      [
        'Me and My wife (couple), Deepa and Ichyaa (friends), Swastika',
        ['Me and My wife (couple) $18.00', 'Deepa and Ichyaa (friends) $18.00', 'Swastika $9.00'],
      ],
    ]);
    const html = breakdownHtml({ result: r, householdName: 'H', housemates: household(), rooms, highlightIds: ['deepa'] });
    expect(html).toContain('Amount for Deepa and Ichyaa');
    expect(html).toContain('$40.50');
  });
});
