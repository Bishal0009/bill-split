import { explainLine } from '../explain';
import { Fraction } from '../fraction';
import { formatCents, parseAmountToCents } from '../money';
import { calculateSplit, roundLines, type SplitOk } from '../split';
import { DEFAULT_SPLIT, type Housemate, type Room, type SplitSettings } from '../types';
import { daysInclusive } from '../dates';

const Q1 = { type: 'Electricity', periodStart: '2026-01-01', periodEnd: '2026-03-31' };

function ok(r: ReturnType<typeof calculateSplit>): SplitOk {
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r;
}

/** Amount per person (cents), from the exact per-person shares rounded to cents. */
function personCents(r: SplitOk): Record<string, number> {
  return Object.fromEntries(r.people.map((p) => [p.name, Number(p.exact.round())]));
}

function lineCents(r: SplitOk): Record<string, number> {
  return Object.fromEntries(r.lines.map((l) => [l.label, l.cents]));
}

const split = (s: Partial<SplitSettings> = {}): SplitSettings => ({ ...DEFAULT_SPLIT, ...s });

describe('spec 4.5 worked example: 3-bedroom flat, 5 people, $900.00 for 90 days', () => {
  const rooms: Room[] = [
    { id: 'r1', name: 'Room 1' },
    { id: 'r2', name: 'Room 2' },
    { id: 'r3', name: 'Room 3' },
  ];
  const base: Housemate[] = [
    { id: 'a', name: 'A', roomId: 'r1', moveIn: '2025-06-01', weight: 1, partnerId: 'b' },
    { id: 'b', name: 'B', roomId: 'r1', moveIn: '2025-06-01', weight: 1, partnerId: 'a' },
    { id: 'c', name: 'C', roomId: 'r2', moveIn: '2025-06-01', weight: 1, partnerId: 'd' },
    { id: 'd', name: 'D', roomId: 'r2', moveIn: '2025-06-01', weight: 1, partnerId: 'c' },
    { id: 'e', name: 'E', roomId: 'r3', moveIn: '2025-06-01', moveOut: '2026-02-09', weight: 1 },
    { id: 'f', name: 'F', roomId: 'r3', moveIn: '2026-02-17', weight: 1 },
  ];
  const bill = { ...Q1, totalCents: 90000 };

  test('the period has 90 days and costs $10.00 a day', () => {
    expect(daysInclusive(bill.periodStart, bill.periodEnd)).toBe(90);
    const r = ok(calculateSplit({ bill, rooms, housemates: base, split: split() }));
    expect(r.days).toBe(90);
    expect(r.dailyCost.cmp(1000)).toBe(0);
  });

  test('A: vacant days shared by those present (default)', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: base, split: split() }));
    expect(r.stretches.map((s) => [s.start, s.end, s.days, s.presentIds.length])).toEqual([
      ['2026-01-01', '2026-02-09', 40, 5],
      ['2026-02-10', '2026-02-16', 7, 4],
      ['2026-02-17', '2026-03-31', 43, 5],
    ]);
    expect(personCents(r)).toEqual({ A: 18350, B: 18350, C: 18350, D: 18350, E: 8000, F: 8600 });
    // As shown on the breakdown PDF: couples grouped.
    expect(lineCents(r)).toEqual({
      'A and B (couple)': 36700,
      'C and D (couple)': 36700,
      E: 8000,
      F: 8600,
    });
    expect(r.lines.reduce((s, l) => s + l.cents, 0)).toBe(90000);
    expect(r.roundingAdjusted).toBe(false);
  });

  test("explanation for F matches spec 4.7", () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: base, split: split() }));
    const f = r.lines.find((l) => l.label === 'F')!;
    const e = explainLine(r, f, base, rooms);
    expect(e.text).toEqual([
      'Electricity, 1 Jan to 31 Mar 2026 (90 days), $900.00.',
      'Daily cost: $900.00 ÷ 90 days = $10.00.',
      'You lived here 43 of those days (17 Feb to 31 Mar). On each of those days the cost was split between 5 people: $10.00 ÷ 5 = $2.00.',
      'Your share: 43 × $2.00 = $86.00.',
    ]);
    expect(e.calc).toBe('43 × $2.00');
  });

  test('calculation column matches the spec table', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: base, split: split() }));
    const ab = r.lines.find((l) => l.label === 'A and B (couple)')!;
    expect(explainLine(r, ab, base, rooms).calc).toBe('$183.50 + $183.50');
    const e = r.lines.find((l) => l.label === 'E')!;
    expect(explainLine(r, e, base, rooms).calc).toBe('40 × $2.00');
    // Per person (not shown for couples on the PDF, but used in the explanation).
    const text = explainLine(r, ab, base, rooms).text.join('\n');
    expect(text).toContain("A's share: 40 × $2.00 + 7 × $2.50 + 43 × $2.00 = $183.50.");
    expect(text).toContain('Together: $183.50 + $183.50 = $367.00.');
  });

  test('B: vacant days paid by the owner ($14.00), owner outside the example group', () => {
    // The spec example lists the owner separately. Model the owner as a housemate
    // in their own room who is excluded from this bill, so only the empty-room
    // charge lands on them.
    const owner: Housemate = { id: 'o', name: 'Owner', roomId: 'r4', moveIn: '2025-01-01', weight: 1, isOwner: true };
    const rooms4 = [...rooms, { id: 'r4', name: 'Owner room' }];
    const r = ok(
      calculateSplit({
        bill,
        rooms: rooms4,
        housemates: [...base, owner],
        split: split({ vacantHandling: 'B', excluded: ['o'] }),
      }),
    );
    expect(personCents(r)).toEqual({ A: 18000, B: 18000, C: 18000, D: 18000, E: 8000, F: 8600, Owner: 1400 });
    expect(lineCents(r)).toEqual({
      'A and B (couple)': 36000,
      'C and D (couple)': 36000,
      E: 8000,
      F: 8600,
      Owner: 1400,
    });
    const o = r.lines.find((l) => l.label === 'Owner')!;
    expect(explainLine(r, o, [...base, owner], rooms4).calc).toBe('7 × $2.00 (empty room)');
  });

  test('B: owner who lives there (A) pays their share plus the empty room', () => {
    const hs = base.map((h) => (h.id === 'a' ? { ...h, isOwner: true } : h));
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ vacantHandling: 'B' }) }));
    expect(personCents(r)).toEqual({ A: 19400, B: 18000, C: 18000, D: 18000, E: 8000, F: 8600 });
    expect(lineCents(r)['A and B (couple)']).toBe(37400);
  });

  test('C: vacant days assigned manually', () => {
    const r = ok(
      calculateSplit({ bill, rooms, housemates: base, split: split({ vacantHandling: 'C', vacantAssignee: 'f' }) }),
    );
    expect(personCents(r)).toEqual({ A: 18000, B: 18000, C: 18000, D: 18000, E: 8000, F: 10000 });
  });
});

describe('spec 4.2 percentages: $900.00 for 90 days, Jo arrives on day 61', () => {
  const rooms: Room[] = [
    { id: 'r1', name: 'Room 1' },
    { id: 'r2', name: 'Room 2' },
    { id: 'r3', name: 'Room 3' },
  ];
  // Day 61 of a period starting 1 Jan 2026 is 2 Mar 2026.
  const hs: Housemate[] = [
    { id: 'alex', name: 'Alex', roomId: 'r1', moveIn: '2025-01-01', weight: 1 },
    { id: 'sam', name: 'Sam', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    { id: 'jo', name: 'Jo', roomId: 'r3', moveIn: '2026-03-02', weight: 1 },
  ];
  const bill = { ...Q1, totalCents: 90000 };
  const pct = { alex: 40, sam: 40, jo: 20 };

  test('default: percentages scaled per stretch', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ method: 'percentages', values: pct }) }));
    expect(r.stretches.map((s) => [s.firstDay, s.lastDay, Number(s.cost.round())])).toEqual([
      [1, 60, 60000],
      [61, 90, 30000],
    ]);
    expect(personCents(r)).toEqual({ Alex: 42000, Sam: 42000, Jo: 6000 });
    const amounts = r.stretches.map((s) => s.parts.map((p) => Number(p.amount.round())));
    expect(amounts).toEqual([
      [30000, 30000],
      [12000, 12000, 6000],
    ]);
    expect(r.stretches.every((s) => !s.isOverride)).toBe(true);
  });

  test('owner changes days 1 to 60 to Alex 60%, Sam 40%', () => {
    const r = ok(
      calculateSplit({
        bill,
        rooms,
        housemates: hs,
        split: split({
          method: 'percentages',
          values: pct,
          stretchOverrides: { '2026-01-01~2026-03-01': { alex: 60, sam: 40 } },
        }),
      }),
    );
    expect(personCents(r)).toEqual({ Alex: 48000, Sam: 36000, Jo: 6000 });
    expect(r.stretches.map((s) => s.isOverride)).toEqual([true, false]);
  });

  test('portions behave like percentages (2:2:1 = 40:40:20)', () => {
    const r = ok(
      calculateSplit({ bill, rooms, housemates: hs, split: split({ method: 'portions', values: { alex: 2, sam: 2, jo: 1 } }) }),
    );
    expect(personCents(r)).toEqual({ Alex: 42000, Sam: 42000, Jo: 6000 });
  });

  test('equal split with no percentages gives 400 / 400 / 100', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split() }));
    expect(personCents(r)).toEqual({ Alex: 40000, Sam: 40000, Jo: 10000 });
  });

  test('percentages that do not add up to 100% are rejected', () => {
    const r = calculateSplit({ bill, rooms, housemates: hs, split: split({ method: 'percentages', values: { alex: 40, sam: 40, jo: 10 } }) });
    expect(r.ok).toBe(false);
    const r2 = calculateSplit({
      bill,
      rooms,
      housemates: hs,
      split: split({ method: 'percentages', values: pct, stretchOverrides: { '2026-01-01~2026-03-01': { alex: 60, sam: 30 } } }),
    });
    expect(r2.ok).toBe(false);
  });

  test('an override for a stretch that no longer exists is reported as stale', () => {
    const r = ok(
      calculateSplit({
        bill,
        rooms,
        housemates: hs,
        split: split({ method: 'percentages', values: pct, stretchOverrides: { '2026-01-01~2026-02-01': { alex: 60, sam: 40 } } }),
      }),
    );
    expect(r.staleOverrideKeys).toEqual(['2026-01-01~2026-02-01']);
  });
});

describe('spec 4.3 excluding someone from a bill', () => {
  const rooms: Room[] = [
    { id: 'r1', name: 'Room 1' },
    { id: 'r2', name: 'Room 2' },
    { id: 'r3', name: 'Room 3' },
  ];
  const hs: Housemate[] = [
    { id: '1', name: 'P1', roomId: 'r1', moveIn: '2025-01-01', weight: 1, isOwner: true },
    { id: '2', name: 'P2', roomId: 'r1', moveIn: '2025-01-01', weight: 1 },
    { id: '3', name: 'P3', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    { id: '4', name: 'P4', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    { id: '5', name: 'P5', roomId: 'r3', moveIn: '2025-01-01', weight: 1 },
  ];
  const bill = { type: 'Internet', periodStart: '2026-01-01', periodEnd: '2026-01-31', totalCents: 10000 };

  test('5 people, internet $100.00, one excluded: the other 4 pay $25.00 each', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ excluded: ['5'] }) }));
    expect(lineCents(r)).toEqual({ P1: 2500, P2: 2500, P3: 2500, P4: 2500 });
    expect(r.excludedIds).toEqual(['5']);
  });

  test('excluding someone does not create vacant days (owner pays nothing extra under B)', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ excluded: ['5'], vacantHandling: 'B' }) }));
    expect(lineCents(r)).toEqual({ P1: 2500, P2: 2500, P3: 2500, P4: 2500 });
    expect(r.stretches.every((s) => s.vacantRoomIds.length === 0)).toBe(true);
  });
});

describe('weights', () => {
  const rooms: Room[] = [
    { id: 'r1', name: 'Big room', weight: 2 },
    { id: 'r2', name: 'Small room' },
  ];
  const bill = { type: 'Gas', periodStart: '2026-01-01', periodEnd: '2026-01-10', totalCents: 3000 };

  test('a person weight of 2 pays twice as much per day', () => {
    const hs: Housemate[] = [
      { id: 'x', name: 'X', roomId: 'r2', moveIn: '2025-01-01', weight: 2 },
      { id: 'y', name: 'Y', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    ];
    const r = ok(calculateSplit({ bill, rooms: [{ id: 'r2', name: 'Small room' }], housemates: hs, split: split() }));
    expect(lineCents(r)).toEqual({ X: 2000, Y: 1000 });
  });

  test("a room weight is split equally between the people in that room", () => {
    const hs: Housemate[] = [
      { id: 'a', name: 'A', roomId: 'r1', moveIn: '2025-01-01', weight: 1 },
      { id: 'b', name: 'B', roomId: 'r1', moveIn: '2025-01-01', weight: 1 },
      { id: 'c', name: 'C', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    ];
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split() }));
    // Big room weight 2 = 1 each for A and B; C weight 1. Equal thirds.
    expect(lineCents(r)).toEqual({ A: 1000, B: 1000, C: 1000 });
    // B moves out after day 5: A alone carries the room weight of 2.
    const hs2 = hs.map((h) => (h.id === 'b' ? { ...h, moveOut: '2026-01-05' } : h));
    const r2 = ok(calculateSplit({ bill, rooms, housemates: hs2, split: split() }));
    // Days 1-5: $15.00 split 1:1:1 = $5 each. Days 6-10: $15.00 split 2:1 = $10 / $5.
    expect(lineCents(r2)).toEqual({ A: 1500, B: 500, C: 1000 });
  });

  test('per-bill weight overrides the person and room weight', () => {
    const hs: Housemate[] = [
      { id: 'a', name: 'A', roomId: 'r1', moveIn: '2025-01-01', weight: 1 },
      { id: 'c', name: 'C', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    ];
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ values: { a: 1, c: 1 } }) }));
    expect(lineCents(r)).toEqual({ A: 1500, C: 1500 });
  });
});

describe('spec 4.6 rounding', () => {
  test('$100.00 between 3 people: the leftover cent goes to the share that lost most', () => {
    const lines = roundLines(
      [{ exact: new Fraction(10000n, 3n) }, { exact: new Fraction(10000n, 3n) }, { exact: new Fraction(10000n, 3n) }],
      10000,
    );
    expect(lines.map((l) => l.cents)).toEqual([3334, 3333, 3333]);
    expect(lines.map((l) => l.roundingAdjustment)).toEqual([1, 0, 0]);
  });

  test('rounding up too much takes cents from the shares that gained most', () => {
    // $10.00 between 6: each exact 166.67c rounds to 167c, total 1002c.
    const lines = roundLines(Array.from({ length: 6 }, () => ({ exact: new Fraction(1000n, 6n) })), 1000);
    expect(lines.reduce((s, l) => s + l.cents, 0)).toBe(1000);
    expect(lines.map((l) => l.cents)).toEqual([166, 166, 167, 167, 167, 167]);
  });

  test('rounding is applied to amounts as shown, so a couple is rounded once', () => {
    const rooms: Room[] = [
      { id: 'r1', name: 'Room 1' },
      { id: 'r2', name: 'Room 2' },
    ];
    const hs: Housemate[] = [
      { id: 'a', name: 'A', roomId: 'r1', moveIn: '2025-01-01', weight: 1, partnerId: 'b' },
      { id: 'b', name: 'B', roomId: 'r1', moveIn: '2025-01-01', weight: 1, partnerId: 'a' },
      { id: 'c', name: 'C', roomId: 'r2', moveIn: '2025-01-01', weight: 1 },
    ];
    const bill = { type: 'Internet', periodStart: '2026-01-01', periodEnd: '2026-01-31', totalCents: 10000 };
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split() }));
    expect(lineCents(r)).toEqual({ 'A and B (couple)': 6667, C: 3333 });
    expect(r.roundingAdjusted).toBe(false);
  });

  test('a real calculation always adds up to the bill', () => {
    const rooms: Room[] = [{ id: 'r', name: 'R' }];
    const hs: Housemate[] = [
      { id: '1', name: 'One', roomId: 'r', moveIn: '2025-01-01', weight: 1 },
      { id: '2', name: 'Two', roomId: 'r', moveIn: '2026-01-14', weight: 1 },
      { id: '3', name: 'Three', roomId: 'r', moveIn: '2025-01-01', moveOut: '2026-02-03', weight: 1.5 },
    ];
    const bill = { type: 'Electricity', periodStart: '2026-01-01', periodEnd: '2026-03-31', totalCents: 123457 };
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split() }));
    expect(r.lines.reduce((s, l) => s + l.cents, 0)).toBe(123457);
  });
});

describe('errors', () => {
  const rooms: Room[] = [{ id: 'r', name: 'R' }];
  const hs: Housemate[] = [{ id: '1', name: 'One', roomId: 'r', moveIn: '2026-01-10', weight: 1, isOwner: true }];
  const bill = { type: 'Gas', periodStart: '2026-01-01', periodEnd: '2026-01-31', totalCents: 3100 };

  test('days with nobody present cannot be shared by those present', () => {
    const r = calculateSplit({ bill, rooms, housemates: hs, split: split() });
    expect(r.ok).toBe(false);
  });

  test('but the owner can pay them (B)', () => {
    const r = ok(calculateSplit({ bill, rooms, housemates: hs, split: split({ vacantHandling: 'B' }) }));
    expect(lineCents(r)).toEqual({ One: 3100 });
  });

  test('period end before start', () => {
    const r = calculateSplit({ bill: { ...bill, periodEnd: '2025-12-01' }, rooms, housemates: hs, split: split() });
    expect(r.ok).toBe(false);
  });
});

describe('money', () => {
  test('format and parse AUD with 2 decimals', () => {
    expect(formatCents(18350)).toBe('$183.50');
    expect(formatCents(123456789)).toBe('$1,234,567.89');
    expect(parseAmountToCents('183.5')).toBe(18350);
    expect(parseAmountToCents('$1,234.56')).toBe(123456);
    expect(parseAmountToCents('12.345')).toBeNull();
  });
});
