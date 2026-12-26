import type { Cents } from './types';

/** Largest amount accepted anywhere: $100,000,000.00. Keeps every sum far inside Number's exact-integer range. */
export const MAX_CENTS = 10_000_000_000;

/**
 * Parses typed money text into integer cents without floating point.
 * Accepts "5", "5.5", "5.50", ".5", "$1,234.56", "-5.25", "+612.40", "−3" (minus sign).
 * Rejects letters, more than 2 decimals, bad thousands groups, exponents and empty input.
 */
export function parseMoney(input: string): Cents | null {
  let s = input.trim().replace(/\s+/g, '');
  if (!s) return null;
  let negative = false;
  if (/^[+\-−]/.test(s)) {
    negative = s[0] !== '+';
    s = s.slice(1);
  }
  if (s.startsWith('$')) s = s.slice(1);
  if (!/\d/.test(s)) return null;
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.replace(/,/g, '').split('.');
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  if (cents === 0) return 0;
  return negative ? -cents : cents;
}

export interface FormatOptions {
  /** auto: minus sign only for negatives. always: + for positives too. never: no sign at all. */
  sign?: 'auto' | 'always' | 'never';
  /** Drop ".00" on whole dollars ("$1,000"). */
  whole?: boolean;
}

/** Formats cents as "$1,234.56" using integer math only. Negatives use a real minus sign (−). */
export function formatMoney(cents: Cents, { sign = 'auto', whole = false }: FormatOptions = {}): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = '$' + dollars.toLocaleString('en-US') + (whole && rem === 0 ? '' : '.' + String(rem).padStart(2, '0'));
  if (negative && sign !== 'never') return '−' + body;
  if (!negative && cents > 0 && sign === 'always') return '+' + body;
  return body;
}

/** Rounded down to whole dollars, for sentences: 11419 -> "$114". Under $10 the cents still matter, so they stay. */
export const roughMoney = (cents: Cents): string => formatMoney(Math.abs(cents) < 1000 ? cents : Math.floor(cents / 100) * 100, { whole: true });

/** Cents as plain editable text: 550 -> "5.50", 500 -> "5". */
export function toInput(cents: Cents): string {
  const abs = Math.abs(cents);
  const rem = abs % 100;
  return String(Math.floor(abs / 100)) + (rem ? '.' + String(rem).padStart(2, '0') : '');
}

export const sum = (values: Cents[]): Cents => values.reduce((a, b) => a + b, 0);

/**
 * Splits `total` by weight, in whole `step`s, so the parts always add up to exactly `total`.
 * Leftover steps go to the biggest remainders; anything smaller than one step goes to the first part.
 */
export function splitBy(total: Cents, weights: number[], step = 1): Cents[] {
  const all = weights.reduce((a, w) => a + BigInt(w), 0n);
  if (all === 0n || total <= 0) return weights.map(() => 0);
  const steps = Math.floor(total / step);
  const exact = weights.map((w) => BigInt(steps) * BigInt(w));
  const parts = exact.map((e) => Number(e / all));
  const byRemainder = exact.map((e, i) => ({ i, rest: Number(e % all) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const left = steps - sum(parts);
  for (const { i } of byRemainder.slice(0, left)) parts[i]++;
  const out = parts.map((p) => p * step);
  out[0] += total - steps * step;
  return out;
}
