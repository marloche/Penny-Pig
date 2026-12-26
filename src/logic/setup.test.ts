import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from './backup';
import { budgetRows, budgetSpan, isFirstBudget, safeToSpend } from './budget';
import { makeCategories } from './defaults';
import { roughMoney, splitBy, sum } from './money';
import {
  BILL_IDEAS, FLEX, billsTotal, checkAnswer, clearAnswer, currentDraft, emptyDraft, finishSetup, leftToSpend, nextOnDay,
  shouldInstallFirst, splitBudget, splitTotal, tidyPerson, type BillDraft, type SetupDraft,
} from './setup';
import { DEFAULT_SETTINGS, SOLO, type Settings, type Tx } from './types';

let n = 0;
const id = () => `s${++n}`;
const bill = (idea: string, amount: string, day: number): BillDraft => ({ ...BILL_IDEAS.find((b) => b.idea === idea)!, id: id(), amount, day });
const spend = (date: string, cents: number, category_id: string): Tx => ({
  id: id(), workspace_id: SOLO, date, amount_cents: -cents, merchant: 'x', category_id, account_id: null, kind: 'spend', created_at: 0,
});
const filled = (): SetupDraft => ({
  ...emptyDraft(DEFAULT_SETTINGS),
  name: ' Robin ',
  tip_for: ['Students'],
  accounts: [
    { name: 'Checking', kind: 'checking', on: true, opening: '840' },
    { name: 'Cash', kind: 'cash', on: false, opening: '25' },
    { name: 'Credit card', kind: 'credit', on: true, opening: '120' },
  ],
  bills: [bill('rent', '650', 1), bill('phone', '45', 12), bill('music', '5.99', 28)],
  budget: '590',
  split: splitBudget(59_000),
  jar: { idea: 'trip', name: 'Trip', goal: '400' },
});

describe('splitBy', () => {
  it('always adds up to the total', () => {
    for (const total of [1, 99, 100, 101, 11_419, 59_000, 1_000_000_007])
      for (const weights of [[1, 1, 1], [45, 10, 15, 12, 18], [26_000, 0, 9_000, 1]])
        for (const step of [1, 500]) expect(sum(splitBy(total, weights, step))).toBe(total);
  });
  it('gives nothing to a weight of zero, and nothing at all when there is nothing to share', () => {
    expect(splitBy(101, [1, 0, 1])).toEqual([51, 0, 50]);
    expect(splitBy(500, [0, 0])).toEqual([0, 0]);
    expect(splitBy(0, [1, 2])).toEqual([0, 0]);
  });
});

describe('fair start', () => {
  const cats = makeCategories(SOLO, id, { groc: 50_000 });
  it('a $500 budget first set on Dec 25 is an even $16.12 a day, not $71.42', () => {
    expect(safeToSpend(cats, [], '2026-12-25').daily_safe).toBe(7142);
    const s = safeToSpend(cats, [], '2026-12-25', '2026-12-25');
    expect(s).toMatchObject({ flex_budget: 11_290, budget_days: 7, days_left: 7, daily_safe: 1612, status: 'on_track', pace_fraction: 1 });
  });
  it('the very last day gets one day of money', () => {
    expect(safeToSpend(cats, [], '2026-12-31', '2026-12-31').daily_safe).toBe(1612);
  });
  it('spending before the start day does not count against the part month', () => {
    const c = cats.find((x) => x.starter === 'groc')!.id;
    const txs = [spend('2026-12-20', 9_000, c), spend('2026-12-26', 1_000, c)];
    expect(safeToSpend(cats, txs, '2026-12-26', '2026-12-25').flex_spent).toBe(1_000);
    expect(safeToSpend(cats, txs, '2026-12-26').flex_spent).toBe(10_000);
  });
  it('is whole again from the next month, when started on the 1st, or without a start day', () => {
    expect(safeToSpend(cats, [], '2027-01-01', '2026-12-25').flex_budget).toBe(50_000);
    expect(budgetSpan('2026-12-14', '2026-12-01')).toEqual({ first: '2026-12-01', days: 31, part: false });
    expect(budgetSpan('2026-12-14', null)).toEqual({ first: '2026-12-01', days: 31, part: false });
    expect(budgetSpan('2026-12-14', '2026-12-20').part).toBe(false); // the clock went back
  });
  it('category budgets add up exactly to the month total', () => {
    const five = makeCategories(SOLO, id, { groc: 26_500, dine: 6_000, fun: 9_000, trans: 7_000, shop: 10_500 });
    for (let d = 1; d <= 31; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      const rows = budgetRows(five, [], day, day);
      expect(sum(rows.map((r) => r.budget))).toBe(safeToSpend(five, [], day, day).flex_budget);
      expect(rows.map((r) => r.category.starter)).toEqual(['groc', 'dine', 'fun', 'trans', 'shop']);
    }
  });
});

describe('a budget added after setup was skipped', () => {
  const none = makeCategories(SOLO, id);
  const groc = { ...none[0], budget_cents: 50_000 };
  it('starts the fair month only for the very first budget', () => {
    expect(isFirstBudget(none, groc)).toBe(true);
    expect(isFirstBudget(none, none[0])).toBe(false); // saved without an amount
    expect(isFirstBudget([groc, ...none.slice(1)], { ...none[1], budget_cents: 5_000 })).toBe(false);
    expect(isFirstBudget([{ ...groc, archived: true }, ...none.slice(1)], { ...none[1], budget_cents: 5_000 })).toBe(true);
  });
});

describe('roughMoney', () => {
  it('drops cents from $10 up, and never rounds up', () => {
    expect([11_499, 1_000, 999, 64, 0].map(roughMoney)).toEqual(['$114', '$10', '$9.99', '$0.64', '$0']);
  });
});

describe('setup answers', () => {
  it('splits one number into $5 steps that add up to it', () => {
    expect(splitBudget(59_000)).toEqual({ groc: '265', dine: '60', fun: '90', trans: '70', shop: '105' });
    for (const cents of [100, 499, 12_345, 60_000, 123_456]) expect(splitTotal(splitBudget(cents))).toBe(cents);
  });
  it('"Help me" takes off bills and saving, then rounds down', () => {
    const bills = billsTotal(filled().bills);
    expect(bills).toBe(70_099);
    expect(leftToSpend(140_000, bills, 10_000)).toEqual({ left: 59_901, use: 59_000 });
    expect(leftToSpend(50_000, bills, 0)).toEqual({ left: -20_099, use: 0 });
    expect(leftToSpend(1_000, 0, 250)).toEqual({ left: 750, use: 750 });
  });
  it('finds the next time a day of the month comes round', () => {
    expect(nextOnDay('2026-12-26', 1)).toBe('2027-01-01');
    expect(nextOnDay('2026-12-26', 26)).toBe('2026-12-26');
    expect(nextOnDay('2026-12-26', 28)).toBe('2026-12-28');
    expect(nextOnDay('2027-02-10', 31)).toBe('2027-02-28');
    expect(nextOnDay('2027-01-31', 30)).toBe('2027-02-28');
  });
  it('says what to fix, and lets blanks through', () => {
    const d = filled();
    for (const q of ['you', 'money', 'bills', 'budget', 'jar'] as const) {
      expect(checkAnswer(d, q)).toBeNull();
      expect(checkAnswer(emptyDraft(DEFAULT_SETTINGS), q)).toBeNull();
    }
    expect(checkAnswer({ ...d, accounts: [{ name: 'Checking', kind: 'checking', on: true, opening: 'lots' }] }, 'money')).toContain('Checking');
    expect(checkAnswer({ ...d, bills: [bill('rent', '', 1)] }, 'bills')).toContain('Rent');
    expect(checkAnswer({ ...d, bills: [{ ...bill('rent', '5', 1), name: ' ' }] }, 'bills')).toContain('name');
    expect(checkAnswer({ ...d, budget: '-5' }, 'budget')).not.toBeNull();
    expect(checkAnswer({ ...d, split: { groc: 'x' } }, 'budget')).not.toBeNull();
    expect(checkAnswer({ ...d, jar: { idea: 'trip', name: 'Trip', goal: '' } }, 'jar')).toContain('goal');
  });
  it('Skip leaves out only that question', () => {
    const s: Settings = { ...DEFAULT_SETTINGS, tip_for: ['Investors'] };
    const d = filled();
    expect(clearAnswer(d, 'bills', s)).toEqual({ ...d, bills: [] });
    expect(clearAnswer(d, 'jar', s)).toEqual({ ...d, jar: null });
    expect(clearAnswer(d, 'budget', s)).toEqual({ ...d, budget: '', split: {} });
    expect(clearAnswer(d, 'you', s)).toEqual({ ...d, name: '', tip_for: ['Investors'] });
  });
  it('ignores a draft from another version of setup', () => {
    const d = filled();
    expect(currentDraft({ ...DEFAULT_SETTINGS, setup_draft: d })).toBe(d);
    expect(currentDraft({ ...DEFAULT_SETTINGS, setup_draft: { v: 2 } as unknown as SetupDraft })).toEqual(emptyDraft(DEFAULT_SETTINGS));
  });
  it('tidies a name', () => {
    expect(tidyPerson('  Robin   L ')).toBe('Robin L');
    expect(tidyPerson('x'.repeat(40))).toHaveLength(24);
  });
});

describe('finishSetup', () => {
  const today = '2026-12-26';
  const done = finishSetup(filled(), { ...DEFAULT_SETTINGS, mode: 'dark', tips_done: ['match'] }, today, id, 1_000);

  it('turns the answers into accounts, bills, budgets and a jar', () => {
    expect(done.accounts.map((a) => [a.name, a.opening_cents])).toEqual([['Checking', 84_000], ['Credit card', -12_000]]);
    expect(done.bills.map((b) => [b.name, b.icon, b.amount_cents, b.next_due, b.due_day])).toEqual([
      ['Rent', 'home', 65_000, '2027-01-01', 1],
      ['Phone', 'phone', 4_500, '2027-01-12', 12],
      ['Music', 'music', 599, '2026-12-28', 28],
    ]);
    expect(done.jars).toMatchObject([{ name: 'Trip', goal_cents: 40_000 }]);
    expect(done.settings).toMatchObject({
      name: 'Robin', tip_for: ['Students'], setup_done: true, setup_draft: null, demo: false, started_on: today, mode: 'dark', tips_done: ['match'],
      default_account_id: done.accounts[0].id, featured_jar_id: done.jars[0].id,
    });
  });
  it('matches the mockup: $19.03 a day, $114.19 for the 6 days left', () => {
    const s = safeToSpend(done.categories, done.transactions, today, done.settings.started_on);
    expect([s.flex_budget, s.daily_safe, s.days_left]).toEqual([11_419, 1_903, 6]);
  });
  it('survives a backup', () => {
    const parsed = parseBackup(JSON.stringify(makeBackup(done, new Date(0))));
    expect(parsed.ok && parsed.data).toEqual(done);
  });
  it('works with every question skipped, and starts the fair month only once there is a budget', () => {
    const d = finishSetup(emptyDraft(DEFAULT_SETTINGS), DEFAULT_SETTINGS, today, id, 1_000);
    expect(d.accounts.map((a) => [a.name, a.opening_cents])).toEqual([['Checking', 0]]);
    expect([d.bills, d.jars]).toEqual([[], []]);
    expect(d.settings).toMatchObject({ setup_done: true, started_on: null, featured_jar_id: null, name: '' });
    expect(d.categories.filter((c) => c.kind === 'flex')).toHaveLength(FLEX.length);
  });
  it('leaves out anything unfinished', () => {
    const d = finishSetup({ ...filled(), bills: [bill('gym', '', 3)], jar: { idea: 'trip', name: 'Trip', goal: 'x' } }, DEFAULT_SETTINGS, today, id, 1);
    expect([d.bills, d.jars]).toEqual([[], []]);
  });
});

describe('Home Screen first', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15';
  it('only asks in the browser on an iPhone or iPad', () => {
    expect(shouldInstallFirst({ userAgent: iphone, maxTouchPoints: 5, standalone: false })).toBe(true);
    expect(shouldInstallFirst({ userAgent: iphone, maxTouchPoints: 5, standalone: true })).toBe(false);
    expect(shouldInstallFirst({ userAgent: mac, maxTouchPoints: 5, standalone: false })).toBe(true); // iPads say they are Macs
    expect(shouldInstallFirst({ userAgent: mac, maxTouchPoints: 0, standalone: false })).toBe(false);
    expect(shouldInstallFirst({ userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/143.0', maxTouchPoints: 0 })).toBe(false);
  });
});
