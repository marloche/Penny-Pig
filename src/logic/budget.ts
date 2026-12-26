import { daysInMonth, daysLeftInMonth, daysLeftInWeek, monthKey, startOfMonth } from './dates';
import { splitBy, sum } from './money';
import type { Category, Cents, ISODate, Tx } from './types';

export type Status = 'thriving' | 'on_track' | 'caution' | 'setup';

export interface SafeToSpend {
  flex_budget: Cents;
  flex_spent: Cents;
  /** Can go negative when over budget. */
  flex_left: Cents;
  days_left: number;
  /** Days this month's budget covers: the whole month, or fewer in the month Penny started. */
  budget_days: number;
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

/** True when saving `next` sets the first budget there is. That day is when the fair start begins. */
export const isFirstBudget = (categories: Category[], next: Category): boolean =>
  next.kind === 'flex' && next.budget_cents > 0 && !liveFlex(categories).some((c) => c.budget_cents > 0);

export interface BudgetSpan {
  /** First day this month's budget covers. */
  first: ISODate;
  days: number;
  /** True when that is less than the whole month. */
  part: boolean;
}

/**
 * Fair start: a budget first set on the 25th covers the 25th to month end, not the whole month.
 * Without this, a full month's money would be shared over the few days left. Later months are always whole.
 */
export function budgetSpan(today: ISODate, started_on: ISODate | null): BudgetSpan {
  const late = started_on !== null && started_on <= today && monthKey(started_on) === monthKey(today);
  const first = late ? started_on : startOfMonth(today);
  const days = daysLeftInMonth(first);
  return { first, days, part: days < daysInMonth(today) };
}

/** Each category's budget for this month, adding up exactly to the month's total. */
function monthBudgets(flex: Category[], today: ISODate, span: BudgetSpan): Cents[] {
  const full = flex.map((c) => c.budget_cents);
  return span.part ? splitBy(Math.floor((sum(full) * span.days) / daysInMonth(today)), full) : full;
}

/** Spending per category for one month ('YYYY-MM'), from `first` on. Refunds (positive amounts) reduce spending. */
export function spentByCategory(transactions: Tx[], month: string, first: ISODate = `${month}-01`): Map<string, Cents> {
  const out = new Map<string, Cents>();
  for (const t of transactions) {
    if (t.kind !== 'spend' || !t.category_id || monthKey(t.date) !== month || t.date < first) continue;
    out.set(t.category_id, (out.get(t.category_id) ?? 0) - t.amount_cents);
  }
  return out;
}

/**
 * Budget-based safe-to-spend:
 *   flex_left  = flexible budgets - flexible spending this month (bills, jars, income excluded)
 *   daily_safe = floor(flex_left / days left in month, counting today)
 *   weekly     = daily_safe x days left this week (max 7, never past month end)
 *   pace       = daily_safe / (flexible budgets / days they cover)
 *   status     = thriving (pace >= 1.1) | on_track (>= 0.8) | caution (< 0.8 or flex_left < 0)
 */
export function safeToSpend(categories: Category[], transactions: Tx[], today: ISODate, started_on: ISODate | null = null): SafeToSpend {
  const flex = liveFlex(categories);
  const span = budgetSpan(today, started_on);
  const spent = spentByCategory(transactions, monthKey(today), span.first);
  const flex_budget = sum(monthBudgets(flex, today, span));
  const flex_spent = flex.reduce((a, c) => a + (spent.get(c.id) ?? 0), 0);
  const flex_left = flex_budget - flex_spent;
  const days_left = daysLeftInMonth(today);
  const budget_days = span.days;
  const daily_safe = flex_left > 0 ? Math.floor(flex_left / days_left) : 0;
  const weekly_safe = daily_safe * Math.min(daysLeftInWeek(today), days_left);
  const pace = flex_budget > 0 ? (daily_safe * budget_days) / flex_budget : 0;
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
    budget_days,
    daily_safe,
    weekly_safe,
    pace,
    status,
    left_fraction: flex_budget > 0 ? Math.max(0, Math.min(1, flex_left / flex_budget)) : 0,
    pace_fraction: days_left / budget_days,
  };
}

export interface BudgetRow {
  category: Category;
  /** This month's budget: category.budget_cents, or its share of it in a part month. */
  budget: Cents;
  spent: Cents;
  /** budget - spent; negative when over. */
  left: Cents;
  /** Share of the budget used, 0..∞ (1 = all of it). */
  used: number;
}

export function budgetRows(categories: Category[], transactions: Tx[], today: ISODate, started_on: ISODate | null = null): BudgetRow[] {
  const span = budgetSpan(today, started_on);
  const spent = spentByCategory(transactions, monthKey(today), span.first);
  const flex = liveFlex(categories);
  const budgets = monthBudgets(flex, today, span);
  return flex
    .map((category, i) => {
      const s = spent.get(category.id) ?? 0;
      const budget = budgets[i];
      return { category, budget, spent: s, left: budget - s, used: budget > 0 ? s / budget : s > 0 ? Infinity : 0 };
    })
    .sort((a, b) => a.category.order - b.category.order);
}

/** Categories that are over budget this month, most over first. */
export const overBudget = (rows: BudgetRow[]) => rows.filter((r) => r.left < 0).sort((a, b) => a.left - b.left);
