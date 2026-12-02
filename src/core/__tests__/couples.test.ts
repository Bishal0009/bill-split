import { describe, expect, test } from '@jest/globals';

import { withHousemateSaved } from '../../state/model';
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

describe('couples', () => {
  test('any number of couples can be linked, including people who moved out', () => {
    let list: Housemate[] = [];
    list = withHousemateSaved(list, person('me', 'Me', { isOwner: true }));
    list = withHousemateSaved(list, person('wife', 'My wife', { partnerId: 'me' }));
    list = withHousemateSaved(list, person('suman', 'Suman', { roomId: 'r2', moveIn: '2025-12-02', moveOut: '2026-09-02' }));
    list = withHousemateSaved(list, person('saraswati', 'Saraswati', { roomId: 'r2', moveIn: '2025-12-02', moveOut: '2026-09-02', partnerId: 'suman' }));
    const partner = Object.fromEntries(list.map((h) => [h.id, h.partnerId]));
    expect(partner).toEqual({ me: 'wife', wife: 'me', suman: 'saraswati', saraswati: 'suman' });
  });

  test('changing partner unlinks the old pairs', () => {
    let list = [person('a', 'A', { partnerId: 'b' }), person('b', 'B', { partnerId: 'a' }), person('c', 'C', { partnerId: 'd' }), person('d', 'D', { partnerId: 'c' })];
    list = withHousemateSaved(list, { ...list[0], partnerId: 'c' });
    const partner = Object.fromEntries(list.map((h) => [h.id, h.partnerId]));
    expect(partner).toEqual({ a: 'c', b: undefined, c: 'a', d: undefined });
  });

  test('two couples each show as one combined line on the breakdown', () => {
    let list: Housemate[] = [];
    list = withHousemateSaved(list, person('me', 'Me', { isOwner: true }));
    list = withHousemateSaved(list, person('wife', 'My wife', { partnerId: 'me' }));
    list = withHousemateSaved(list, person('suman', 'Suman', { roomId: 'r2', moveIn: '2025-12-02', moveOut: '2026-09-02' }));
    list = withHousemateSaved(list, person('saraswati', 'Saraswati', { roomId: 'r2', moveIn: '2025-12-02', moveOut: '2026-09-02', partnerId: 'suman' }));
    const r = calculateSplit({
      bill: { type: 'Internet', periodStart: '2026-08-01', periodEnd: '2026-08-31', totalCents: 10000 },
      rooms: [{ id: 'r1', name: 'Master bedroom' }, { id: 'r2', name: 'Second bedroom' }],
      housemates: list,
      split: DEFAULT_SPLIT,
    }) as SplitOk;
    expect(r.lines.map((l) => [l.label, l.cents])).toEqual([
      ['Me and My wife (couple)', 5000],
      ['Suman and Saraswati (couple)', 5000],
    ]);
  });

  test('"Who lived here when" shows a couple as one entry with their combined amount', () => {
    let list: Housemate[] = [];
    list = withHousemateSaved(list, person('me', 'Me', { isOwner: true }));
    list = withHousemateSaved(list, person('wife', 'My wife', { partnerId: 'me' }));
    list = withHousemateSaved(list, person('e', 'E', { roomId: 'r2', moveIn: '2026-08-11' }));
    const r = calculateSplit({
      bill: { type: 'Internet', periodStart: '2026-08-01', periodEnd: '2026-08-20', totalCents: 6000 },
      rooms: [{ id: 'r1', name: 'Master bedroom' }, { id: 'r2', name: 'Second bedroom' }],
      housemates: list,
      split: DEFAULT_SPLIT,
    }) as SplitOk;
    const names = new Map(list.map((h) => [h.id, h.name]));
    const shown = r.stretches.map((s) => [stretchPresent(r, s, names), stretchAmounts(r, s).map((a) => `${a.label} ${money(a.amount)}`)]);
    expect(shown).toEqual([
      ['Me and My wife (couple)', ['Me and My wife (couple) $30.00']],
      ['Me and My wife (couple), E', ['Me and My wife (couple) $20.00', 'E $10.00']],
    ]);
  });
});
