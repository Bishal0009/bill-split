import { Fraction } from './fraction';

/** Amounts are stored as whole cents (AUD). */
export type Cents = number;

/** 18350 -> '$183.50'. Always 2 digits after the decimal point. */
export function formatCents(cents: number | bigint): string {
  const c = BigInt(cents);
  const neg = c < 0n;
  const a = neg ? -c : c;
  const dollars = (a / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = (a % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}$${dollars}.${rest}`;
}

/** Format an exact amount in cents, rounded to the nearest cent. */
export function formatExact(centsExact: Fraction): string {
  return formatCents(centsExact.round());
}

/**
 * Parse what the user typed ('183.5', '$1,234.56') into cents.
 * Returns null when it isn't a valid amount with at most 2 decimals.
 */
export function parseAmountToCents(input: string): Cents | null {
  const s = input.replace(/[$,\s]/g, '').replace(/^AUD/i, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [int, frac = ''] = s.split('.');
  return Number(int) * 100 + Number(frac.padEnd(2, '0'));
}

/** 18350 -> '183.50' (for text inputs). */
export function centsToInput(cents: Cents | undefined | null): string {
  if (cents == null) return '';
  return (cents / 100).toFixed(2);
}
