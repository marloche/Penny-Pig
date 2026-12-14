import type { Cents, Tx } from './types';

export const MILESTONES = [25, 50, 75, 100] as const;

/** Money in a jar: contributions are negative account moves, so saved = -(sum). */
export const jarSaved = (jar_id: string, transactions: Tx[]): Cents =>
  transactions.filter((t) => t.kind === 'jar' && t.jar_id === jar_id).reduce((a, t) => a - t.amount_cents, 0);

/** Percent of the goal, rounded down (so 75% shows only once 75% is really there), capped at 100. */
export const jarPercent = (saved: Cents, goal: Cents) => (goal > 0 ? Math.min(100, Math.max(0, Math.floor((saved * 100) / goal))) : 0);

/** Milestones crossed going from `before` to `after`. Integer compare: before*100 < m*goal <= after*100. */
export function crossedMilestones(before: Cents, after: Cents, goal: Cents): number[] {
  if (goal <= 0 || after <= before) return [];
  return MILESTONES.filter((m) => before * 100 < m * goal && m * goal <= after * 100);
}

/** Milestones already reached (for the dots under a jar). */
export const reachedMilestones = (saved: Cents, goal: Cents) => MILESTONES.filter((m) => goal > 0 && m * goal <= saved * 100);
