/**
 * App state, kept on the phone only (spec 6.2). See persist.ts.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Housemate, Id, Room } from '../core/types';
import { EMPTY_STATE, migrateHousemates, withHousemateSaved, withLoneGroupsCleared, type AppState, type Bill, type Household } from './model';
import { loadRaw, saveRaw } from './persist';

const KEY = 'billsplit-state-v1';

function load(): AppState {
  try {
    const raw = loadRaw(KEY);
    if (!raw) return EMPTY_STATE;
    const s = { ...EMPTY_STATE, ...(JSON.parse(raw) as AppState) };
    return { ...s, housemates: migrateHousemates(s.housemates) };
  } catch {
    return EMPTY_STATE;
  }
}

interface Store {
  state: AppState;
  setHousehold(h: Household): void;
  saveRoom(r: Room): void;
  deleteRoom(id: Id): void;
  /** `together`: the other people this housemate pays with (a group); `relation`: e.g. 'couple', 'friends'. */
  saveHousemate(h: Housemate, together?: Id[], relation?: string): void;
  deleteHousemate(id: Id): void;
  saveBill(b: Bill): void;
  updateBill(id: Id, f: (b: Bill) => Bill): void;
  deleteBill(id: Id): void;
}

const Ctx = createContext<Store | null>(null);

function upsert<T extends { id: Id }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i < 0) return [...list, item];
  const copy = list.slice();
  copy[i] = item;
  return copy;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load);

  const update = useCallback((f: (s: AppState) => AppState) => {
    setState((prev) => {
      const next = f(prev);
      saveRaw(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const store = useMemo<Store>(
    () => ({
      state,
      setHousehold: (h) => update((s) => ({ ...s, household: h })),
      saveRoom: (r) => update((s) => ({ ...s, rooms: upsert(s.rooms, r) })),
      deleteRoom: (id) => update((s) => ({ ...s, rooms: s.rooms.filter((r) => r.id !== id) })),
      saveHousemate: (h, together, relation) =>
        update((s) => ({ ...s, housemates: withHousemateSaved(s.housemates, h, together, relation) })),
      deleteHousemate: (id) =>
        update((s) => ({
          ...s,
          housemates: withLoneGroupsCleared(s.housemates.filter((h) => h.id !== id)),
        })),
      saveBill: (b) => update((s) => ({ ...s, bills: upsert(s.bills, b) })),
      updateBill: (id, f) =>
        update((s) => ({ ...s, bills: s.bills.map((b) => (b.id === id ? f(b) : b)) })),
      deleteBill: (id) => update((s) => ({ ...s, bills: s.bills.filter((b) => b.id !== id) })),
    }),
    [state, update],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

export function useBill(id: Id | undefined): Bill | undefined {
  const { state } = useStore();
  return state.bills.find((b) => b.id === id);
}
