import { describe, expect, test } from '@jest/globals';
/** Every screen module must load without throwing (catches broken imports at startup). */
const routes = ['_layout', '(tabs)/index', '(tabs)/household', '(tabs)/settings', '(tabs)/_layout', 'room/[id]', 'housemate/[id]', 'bill/new', 'bill/[id]/review', 'bill/[id]/split', 'bill/[id]/index'];
describe('routes load', () => {
  for (const r of routes) {
    test(r, () => {
      const m = require(`../app/${r}`);
      expect(typeof m.default).toBe('function');
    });
  }
});
