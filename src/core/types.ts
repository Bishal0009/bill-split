import type { ISODate } from './dates';
import type { Cents } from './money';

export type Id = string;

export interface Room {
  id: Id;
  name: string;
  /** Optional room weight, split equally between the people in the room (spec 6.5). */
  weight?: number;
}

export interface Housemate {
  id: Id;
  name: string;
  roomId: Id;
  moveIn: ISODate;
  moveOut?: ISODate;
  /** Default 1. */
  weight: number;
  /**
   * People who pay together (a couple, friends, siblings...) share a group id.
   * They are shown as one line with one combined amount; each share is still
   * worked out per person.
   */
  groupId?: Id;
  /** The group's relation, e.g. 'couple', 'friends', 'siblings' or the owner's own words. Same for every member. */
  relation?: string;
  /** Old couple link (before groups). Only read when loading old data. */
  partnerId?: Id;
  /** The owner lives in the house and is split like anyone else (spec 6.3). */
  isOwner?: boolean;
}

export type SplitMethod = 'weights' | 'percentages' | 'portions';

export interface SplitSettings {
  method: SplitMethod;
  /**
   * weights: per-person weight for this bill (overrides room and person weight).
   * percentages / portions: the bill default, scaled per stretch.
   */
  values: Record<Id, number>;
  /** Per-stretch values for percentages / portions, keyed by stretch key. */
  stretchOverrides: Record<string, Record<Id, number>>;
  /** Housemates who don't pay this bill (spec 4.3). */
  excluded: Id[];
}

export const DEFAULT_SPLIT: SplitSettings = {
  method: 'weights',
  values: {},
  stretchOverrides: {},
  excluded: [],
};

/** The values the split uses from a bill (spec 3: only these three plus a label). */
export interface BillForSplit {
  type: string;
  periodStart: ISODate;
  periodEnd: ISODate;
  totalCents: Cents;
}
