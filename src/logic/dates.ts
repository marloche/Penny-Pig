import type { ISODate } from './types';

// All dates are local calendar days ('YYYY-MM-DD'), never UTC timestamps, so "today" matches the phone.

const pad = (n: number) => String(n).padStart(2, '0');
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const todayISO = (): ISODate => toISO(new Date());
export const isISODate = (s: unknown): s is ISODate => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;

/** 'YYYY-MM' */
export const monthKey = (s: ISODate) => s.slice(0, 7);

export function daysInMonth(s: ISODate): number {
  const d = fromISO(s);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
/** Days left in the month, counting today. */
export const daysLeftInMonth = (s: ISODate) => daysInMonth(s) - fromISO(s).getDate() + 1;
/** Days left in the week (Monday to Sunday), counting today. */
export const daysLeftInWeek = (s: ISODate) => 7 - ((fromISO(s).getDay() + 6) % 7);
export const endOfMonth = (s: ISODate): ISODate => `${monthKey(s)}-${pad(daysInMonth(s))}`;
export const startOfMonth = (s: ISODate): ISODate => `${monthKey(s)}-01`;

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Adds months, keeping the anchor day when the month has it (Jan 31 -> Feb 28 -> Mar 31). */
export function addMonths(s: ISODate, n: number, anchorDay?: number): ISODate {
  const d = fromISO(s);
  const day = anchorDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dim = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, dim));
  return toISO(target);
}

/** Whole days from a to b (b - a). Rounding absorbs daylight-saving hours. */
export const diffDays = (a: ISODate, b: ISODate) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

/** "Dec 14" */
export function fmtShort(s: ISODate): string {
  const d = fromISO(s);
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}
/** "Mon, Dec 14" */
export const fmtDay = (s: ISODate) => `${DOW[fromISO(s).getDay()]}, ${fmtShort(s)}`;
/** "December" */
export const fmtMonth = (s: ISODate) => MONTHS[fromISO(s).getMonth()];

/** "today", "tomorrow", "in 4 days", "yesterday", "3 days late" */
export function relDays(from: ISODate, to: ISODate): string {
  const n = diffDays(from, to);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return '1 day late';
  return n > 0 ? `in ${n} days` : `${-n} days late`;
}
