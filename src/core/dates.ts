/** Dates are plain calendar days stored as 'YYYY-MM-DD' strings (no time zone). */
export type ISODate = string;

const MS_PER_DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isValidISODate(s: string | undefined | null): s is ISODate {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Day number since 1970-01-01, for comparisons and arithmetic. */
export function dayNumber(s: ISODate): number {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

export function fromDayNumber(n: number): ISODate {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Number of days from start to end, both end days included. */
export function daysInclusive(start: ISODate, end: ISODate): number {
  return dayNumber(end) - dayNumber(start) + 1;
}

export function addDays(s: ISODate, n: number): ISODate {
  return fromDayNumber(dayNumber(s) + n);
}

/** A local Date (from a date picker) to 'YYYY-MM-DD'. */
export function toISODate(d: Date): ISODate {
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' to a local Date (for a date picker). */
export function fromISODateLocal(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** '2026-02-17' -> '17 Feb' (or '17 Feb 2026' with the year). */
export function formatDate(s: ISODate, withYear = false): string {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

/** '1 Jan to 31 Mar 2026', or '1 Dec 2025 to 28 Feb 2026' across years. */
export function formatRange(start: ISODate, end: ISODate): string {
  if (start === end) return formatDate(start, true);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, !sameYear)} to ${formatDate(end, true)}`;
}

/** Same as formatRange but without years, for stretches inside one bill. */
export function formatShortRange(start: ISODate, end: ISODate): string {
  return start === end ? formatDate(start) : `${formatDate(start)} to ${formatDate(end)}`;
}
