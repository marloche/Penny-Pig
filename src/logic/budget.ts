import { daysInMonth, daysLeftInMonth, daysLeftInWeek, monthKey } from './dates';
import type { Category, Cents, ISODate, Tx } from './types';

export type Status = 'thriving' | 'on_track' | 'caution' | 'setup';

export interface SafeToSpend {
  flex_budget: Cents;
  flex_spent: Cents;
  /** Can go negative when over budget. */
  flex_left: Cents;
  days_left: number;
  days_in_month: number;
  /** Rounded down so it never overstates; 0 when nothing is left. */
  daily_safe: Cents;
  weekly_safe: Cents;
  /** daily_safe compared with an even split of the month's flexible budget. 1 = exactly on pace. */
  pace: number;
  status: Status;
  /** Gauge fill: share of the flexible budget still left (0..1). */
  left_fraction: number;
  /** Where the gauge would sit with perfectly even spending (0..1). */
  pace_fraction: number;
}

export const liveFlex = (categories: Category[]) => categories.filter((c) => c.kind === 'flex' && !c.archived);

/** Spending per category for one month ('YYYY-MM'). Refunds (positive amounts) reduce spending. */
export function spentByCategory(transactions: Tx[], month: string): Map<string, Cents> {
  const out = new Map<string, Cents>();
  for (const t of transactions) {
    if (t.kind !== 'spend' || !t.category_id || monthKey(t.date) !== month) continue;
    out.set(t.category_id, (out.get(t.category_id) ?? 0) - t.amount_cents);
  }
  return out;
}

/**
 * Budget-based safe-to-spend:
 *   flex_left  = flexible budgets - flexible spending this month (bills, jars, income excluded)
 *   daily_safe = floor(flex_left / days left in month, counting today)
 *   weekly     = daily_safe x days left this week (max 7, never past month end)
 *   pace       = daily_safe / (flexible budgets / days in month)
 *   status     = thriving (pace >= 1.1) | on_track (>= 0.8) | caution (< 0.8 or flex_left < 0)
 */
export function safeToSpend(categories: Category[], transactions: Tx[], today: ISODate): SafeToSpend {
  const flex = liveFlex(categories);
  const spent = spentByCategory(transactions, monthKey(today));
  const flex_budget = flex.reduce((a, c) => a + c.budget_cents, 0);
  const flex_spent = flex.reduce((a, c) => a + (spent.get(c.id) ?? 0), 0);
  const flex_left = flex_budget - flex_spent;
  const days_left = daysLeftInMonth(today);
  const days_in_month = daysInMonth(today);
  const daily_safe = flex_left > 0 ? Math.floor(flex_left / days_left) : 0;
  const weekly_safe = daily_safe * Math.min(daysLeftInWeek(today), days_left);
  const pace = flex_budget > 0 ? (daily_safe * days_in_month) / flex_budget : 0;
  let status: Status;
  if (flex_budget <= 0) status = 'setup';
  else if (flex_left < 0) status = 'caution';
  else if (pace >= 1.1) status = 'thriving';
  else if (pace >= 0.8) status = 'on_track';
  else status = 'caution';
  return {
    flex_budget,
    flex_spent,
    flex_left,
    days_left,
    days_in_month,
    daily_safe,
    weekly_safe,
    pace,
    status,
    left_fraction: flex_budget > 0 ? Math.max(0, Math.min(1, flex_left / flex_budget)) : 0,
    pace_fraction: days_left / days_in_month,
  };
}

export interface BudgetRow {
  category: Category;
  spent: Cents;
  /** budget - spent; negative when over. */
  left: Cents;
  /** Share of the budget used, 0..∞ (1 = all of it). */
  used: number;
}

export function budgetRows(categories: Category[], transactions: Tx[], today: ISODate): BudgetRow[] {
  const spent = spentByCategory(transactions, monthKey(today));
  return liveFlex(categories)
    .sort((a, b) => a.order - b.order)
    .map((category) => {
      const s = spent.get(category.id) ?? 0;
      return {
        category,
        spent: s,
        left: category.budget_cents - s,
        used: category.budget_cents > 0 ? s / category.budget_cents : s > 0 ? Infinity : 0,
      };
    });
}

/** Categories that are over budget this month, most over first. */
export const overBudget = (rows: BudgetRow[]) => rows.filter((r) => r.left < 0).sort((a, b) => a.left - b.left);
