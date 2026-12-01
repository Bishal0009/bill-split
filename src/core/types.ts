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
  /** Links a couple. Both partners point at each other. */
  partnerId?: Id;
  /** The owner lives in the house and is split like anyone else (spec 6.3). */
  isOwner?: boolean;
}

export type VacantHandling = 'A' | 'B' | 'C';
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
  /** Spec 4.4: A shared by those present (default), B owner pays, C assign manually. */
  vacantHandling: VacantHandling;
  vacantAssignee?: Id;
}

export const DEFAULT_SPLIT: SplitSettings = {
  method: 'weights',
  values: {},
  stretchOverrides: {},
  excluded: [],
  vacantHandling: 'A',
};

/** The values the split uses from a bill (spec 3: only these three plus a label). */
export interface BillForSplit {
  type: string;
  periodStart: ISODate;
  periodEnd: ISODate;
  totalCents: Cents;
}
