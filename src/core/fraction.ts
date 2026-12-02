/**
 * Exact rational numbers on BigInt, so shares are computed without floating
 * point error and only rounded to cents at the very end (spec 4.1 step 5, 4.6).
 */
const abs = (a: bigint) => (a < 0n ? -a : a);
const gcd = (a: bigint, b: bigint): bigint => {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

export class Fraction {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new Error('Division by zero');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }

  static readonly ZERO = new Fraction(0n);
  static readonly ONE = new Fraction(1n);

  static of(v: number | bigint | Fraction): Fraction {
    if (v instanceof Fraction) return v;
    if (typeof v === 'bigint') return new Fraction(v);
    return Fraction.fromDecimal(v);
  }

  /** Exact conversion of a decimal number as written (e.g. 33.33 -> 3333/100). */
  static fromDecimal(v: number): Fraction {
    if (!Number.isFinite(v)) throw new Error(`Not a finite number: ${v}`);
    const s = v.toString();
    if (s.includes('e')) return Fraction.fromDecimal(Number(v.toFixed(10)));
    const neg = s.startsWith('-');
    const [int, frac = ''] = (neg ? s.slice(1) : s).split('.');
    const n = BigInt(int + frac) * (neg ? -1n : 1n);
    return new Fraction(n, 10n ** BigInt(frac.length));
  }

  add(o: Fraction | number): Fraction {
    const b = Fraction.of(o);
    return new Fraction(this.n * b.d + b.n * this.d, this.d * b.d);
  }
  sub(o: Fraction | number): Fraction {
    const b = Fraction.of(o);
    return new Fraction(this.n * b.d - b.n * this.d, this.d * b.d);
  }
  mul(o: Fraction | number): Fraction {
    const b = Fraction.of(o);
    return new Fraction(this.n * b.n, this.d * b.d);
  }
  div(o: Fraction | number): Fraction {
    const b = Fraction.of(o);
    return new Fraction(this.n * b.d, this.d * b.n);
  }
  cmp(o: Fraction | number): number {
    const b = Fraction.of(o);
    const l = this.n * b.d;
    const r = b.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  /** True when the value is a whole number (e.g. a whole number of cents). */
  isInteger(): boolean {
    return this.d === 1n;
  }
  /** Round to the nearest integer, halves away from zero. */
  round(): bigint {
    const r = (2n * abs(this.n) + this.d) / (2n * this.d);
    return this.n < 0n ? -r : r;
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }

  static sum(xs: Iterable<Fraction>): Fraction {
    let s = Fraction.ZERO;
    for (const x of xs) s = s.add(x);
    return s;
  }
}
