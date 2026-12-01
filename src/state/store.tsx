/**
 * App state, kept on the phone only (spec 6.2) in a local SQLite database
 * through expo-sqlite's key-value store.
 */
import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Housemate, Id, Room } from '../core/types';
import { EMPTY_STATE, type AppState, type Bill, type Household } from './model';

const KEY = 'billsplit-state-v1';

function load(): AppState {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return EMPTY_STATE;
    return { ...EMPTY_STATE, ...(JSON.parse(raw) as AppState) };
  } catch {
    return EMPTY_STATE;
  }
}

interface Store {
  state: AppState;
  setHousehold(h: Household): void;
  saveRoom(r: Room): void;
  deleteRoom(id: Id): void;
  saveHousemate(h: Housemate): void;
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
      Storage.setItemAsync(KEY, JSON.stringify(next)).catch((e) => console.warn('Could not save', e));
      return next;
    });
  }, []);

  const store = useMemo<Store>(
    () => ({
      state,
      setHousehold: (h) => update((s) => ({ ...s, household: h })),
      saveRoom: (r) => update((s) => ({ ...s, rooms: upsert(s.rooms, r) })),
      deleteRoom: (id) => update((s) => ({ ...s, rooms: s.rooms.filter((r) => r.id !== id) })),
      saveHousemate: (h) =>
        update((s) => {
          let housemates = upsert(s.housemates, h);
          // Keep couple links two-way, and only one owner.
          housemates = housemates.map((x) => {
            if (x.id === h.id) return x;
            let y = x;
            if (h.isOwner && y.isOwner) y = { ...y, isOwner: false };
            if (y.partnerId === h.id && h.partnerId !== y.id) y = { ...y, partnerId: undefined };
            if (h.partnerId === y.id && y.partnerId !== h.id) y = { ...y, partnerId: h.id };
            return y;
          });
          return { ...s, housemates };
        }),
      deleteHousemate: (id) =>
        update((s) => ({
          ...s,
          housemates: s.housemates
            .filter((h) => h.id !== id)
            .map((h) => (h.partnerId === id ? { ...h, partnerId: undefined } : h)),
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
