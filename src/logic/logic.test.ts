import { describe, expect, it } from 'vitest';
import { accountBalance } from './accounts';
import { makeBackup, parseBackup } from './backup';
import { nextDue, dueRestOfMonth, markPaid, paidThisMonth } from './bills';
import { budgetRows, overBudget, safeToSpend } from './budget';
import { addDays, addMonths, daysLeftInMonth, daysLeftInWeek, diffDays, fmtDay, isISODate, relDays } from './dates';
import { makeCategories } from './defaults';
import { buildDemo } from './demo';
import { crossedMilestones, jarPercent, jarSaved, reachedMilestones } from './jars';
import { learnRule, merchantKey, suggestCategory } from './merchants';
import { formatMoney, parseMoney, toInput } from './money';
import { parseQuickAdd, tidyName } from './quickAdd';
import { TAX_TIPS, TIP_CATS, TIP_ROTATION, tipOfDay } from './taxTips';
import { SOLO, type Bill, type Category, type Tx } from './types';

let n = 0;
const id = () => `id${++n}`;

describe('parseMoney', () => {
  it.each([
    ['0.01', 1], ['19.99', 1999], ['1000000.55', 100000055], ['-5.25', -525], ['5', 500], ['5.5', 550], ['.5', 50],
    ['5.', 500], ['$42.15', 4215], ['1,234.56', 123456], ['+612.40', 61240], ['−3', -300], [' 7 ', 700], ['0', 0], ['-0', 0],
  ])('%s -> %i', (input, cents) => expect(parseMoney(input)).toBe(cents));
  it.each(['', 'abc', '1.234', '1,23', '--5', '5.5.5', '1e3', '.', '$', '12a', 'NaN', 'Infinity', '100000001', '0x10'])('rejects %j', (input) =>
    expect(parseMoney(input)).toBeNull(),
  );
  it('never goes through floats: 0.1 + 0.2 style sums stay exact', () => {
    expect(parseMoney('0.10')! + parseMoney('0.20')!).toBe(30);
  });
});

describe('formatMoney', () => {
  it('formats with integer math', () => {
    expect(formatMoney(1)).toBe('$0.01');
    expect(formatMoney(-525)).toBe('−$5.25');
    expect(formatMoney(123456789)).toBe('$1,234,567.89');
    expect(formatMoney(100000, { whole: true })).toBe('$1,000');
    expect(formatMoney(100050, { whole: true })).toBe('$1,000.50');
    expect(formatMoney(61240, { sign: 'always' })).toBe('+$612.40');
    expect(formatMoney(-550, { sign: 'never' })).toBe('$5.50');
    expect(formatMoney(0, { sign: 'always' })).toBe('$0.00');
  });
  it('toInput round-trips through parseMoney', () => {
    for (const c of [0, 1, 50, 500, 550, 123456]) expect(parseMoney(toInput(c))).toBe(c);
    expect(toInput(-550)).toBe('5.50');
  });
});

describe('parseQuickAdd', () => {
  it('reads name + amount in either order', () => {
    expect(parseQuickAdd('coffee 5.50')).toEqual({ amount_cents: 550, merchant: 'Coffee', income: false });
    expect(parseQuickAdd('5.50 coffee')).toEqual({ amount_cents: 550, merchant: 'Coffee', income: false });
    expect(parseQuickAdd("$42.15 trader joe's")).toEqual({ amount_cents: 4215, merchant: "Trader Joe's", income: false });
  });
  it('marks a leading + as income', () => {
    expect(parseQuickAdd('paycheck +612.40')).toEqual({ amount_cents: 61240, merchant: 'Paycheck', income: true });
  });
  it('prefers the token that looks most like money', () => {
    expect(parseQuickAdd('2 tacos 6.00')!.amount_cents).toBe(600);
    expect(parseQuickAdd('2 tacos 6.00')!.merchant).toBe('2 Tacos');
    expect(parseQuickAdd('2 tacos 6')!.amount_cents).toBe(600);
    expect(parseQuickAdd('7-eleven 3.20')).toEqual({ amount_cents: 320, merchant: '7-eleven', income: false });
  });
  it('needs an amount above zero', () => {
    expect(parseQuickAdd('coffee')).toBeNull();
    expect(parseQuickAdd('')).toBeNull();
    expect(parseQuickAdd('coffee 0')).toBeNull();
    expect(parseQuickAdd('coffee 1.234')).toBeNull();
  });
  it('keeps typed capitals', () => expect(tidyName('new iPhone case')).toBe('New iPhone Case'));
});

describe('merchants', () => {
  const cats = makeCategories(SOLO, id);
  const dine = cats.find((c) => c.starter === 'dine')!;
  const groc = cats.find((c) => c.starter === 'groc')!;
  const fun = cats.find((c) => c.starter === 'fun')!;
  it('normalizes keys', () => {
    expect(merchantKey("Trader Joe's #123")).toBe('trader joes');
    expect(merchantKey('  COFFEE  ')).toBe('coffee');
  });
  it('guesses from the starter list, bigrams first', () => {
    expect(suggestCategory('Coffee', [], cats)).toEqual({ category_id: dine.id, source: 'guess' });
    expect(suggestCategory("Trader Joe's", [], cats)).toEqual({ category_id: groc.id, source: 'guess' });
    expect(suggestCategory('Uber Eats', [], cats)).toEqual({ category_id: dine.id, source: 'guess' });
    expect(suggestCategory('Zorblax', [], cats)).toEqual({ category_id: null, source: null });
  });
  it('a learned rule beats the starter guess', () => {
    const rule = learnRule(SOLO, 'Coffee', fun.id, 1)!;
    expect(suggestCategory('coffee', [rule], cats)).toEqual({ category_id: fun.id, source: 'learned' });
    expect(suggestCategory('Coffee Shop', [rule], cats).category_id).toBe(fun.id);
  });
  it('skips archived categories', () => {
    const archived: Category[] = cats.map((c) => (c.id === dine.id ? { ...c, archived: true } : c));
    expect(suggestCategory('Coffee', [], archived).category_id).toBeNull();
  });
  it('learns nothing without a name or category', () => {
    expect(learnRule(SOLO, '', dine.id, 1)).toBeNull();
    expect(learnRule(SOLO, 'Coffee', null, 1)).toBeNull();
  });
});

describe('dates', () => {
  it('counts days left including today', () => {
    expect(daysLeftInMonth('2026-12-14')).toBe(18);
    expect(daysLeftInMonth('2026-12-31')).toBe(1);
    expect(daysLeftInWeek('2026-12-14')).toBe(7); // Monday
    expect(daysLeftInWeek('2026-12-20')).toBe(1); // Sunday
  });
  it('keeps the anchor day across short months', () => {
    expect(addMonths('2027-01-31', 1, 31)).toBe('2027-02-28');
    expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(addMonths('2028-01-31', 1, 31)).toBe('2028-02-29');
  });
  it('formats and compares days', () => {
    expect(fmtDay('2026-12-14')).toBe('Mon, Dec 14');
    expect(diffDays('2026-12-14', '2026-12-18')).toBe(4);
    expect(diffDays('2026-03-07', '2026-03-09')).toBe(2); // across a DST change
    expect(relDays('2026-12-14', '2026-12-18')).toBe('in 4 days');
    expect(relDays('2026-12-14', '2026-12-12')).toBe('2 days late');
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-02-28')).toBe(true);
  });
});

/** The mockup's numbers: $580 of flexible budgets, $272.75 spent, Mon Dec 14 2026. */
function mockupMonth() {
  const cats = makeCategories(SOLO, id, { groc: 26000, dine: 6000, fun: 9000, trans: 7000, shop: 10000 });
  const c = (s: string) => cats.find((x) => x.starter === s)!.id;
  const t = (date: string, cents: number, cat: string | null, kind: Tx['kind'] = 'spend', extra: Partial<Tx> = {}): Tx => ({
    id: id(), workspace_id: SOLO, date, amount_cents: cents, merchant: 'x', category_id: cat, account_id: 'acc', kind, created_at: 0, ...extra,
  });
  const txs: Tx[] = [
    t('2026-12-03', -13230, c('groc')),
    t('2026-12-05', -6450, c('dine')),
    t('2026-12-08', -3500, c('fun')),
    t('2026-12-09', -2275, c('trans')),
    t('2026-12-11', -1820, c('shop')),
    // None of these count as flexible spending:
    t('2026-12-13', 61240, c('income'), 'income'),
    t('2026-12-01', -65000, null, 'bill'),
    t('2026-12-12', -5000, null, 'jar', { jar_id: 'j' }),
    t('2026-11-30', -9999, c('dine')), // last month
  ];
  return { cats, txs, c };
}

describe('safeToSpend', () => {
  it('matches the mockup: $17.06 a day, $119.42 this week, on track', () => {
    const { cats, txs } = mockupMonth();
    const s = safeToSpend(cats, txs, '2026-12-14');
    expect(s.flex_budget).toBe(58000);
    expect(s.flex_spent).toBe(27275);
    expect(s.flex_left).toBe(30725);
    expect(s.days_left).toBe(18);
    expect(s.daily_safe).toBe(1706); // floor(30725 / 18)
    expect(s.weekly_safe).toBe(11942);
    expect(s.status).toBe('on_track');
    expect(s.pace_fraction).toBeCloseTo(18 / 31);
  });
  it('refunds lower spending', () => {
    const { cats, txs, c } = mockupMonth();
    txs.push({ ...txs[0], id: id(), amount_cents: 1000, category_id: c('groc') });
    expect(safeToSpend(cats, txs, '2026-12-14').flex_spent).toBe(26275);
  });
  it('over budget: caution and nothing safe to spend', () => {
    const { cats, txs, c } = mockupMonth();
    txs.push({ ...txs[0], id: id(), amount_cents: -40000, category_id: c('shop') });
    const s = safeToSpend(cats, txs, '2026-12-14');
    expect(s.flex_left).toBe(-9275);
    expect(s.daily_safe).toBe(0);
    expect(s.weekly_safe).toBe(0);
    expect(s.status).toBe('caution');
    expect(s.left_fraction).toBe(0);
  });
  it('no budgets yet: setup', () => {
    expect(safeToSpend(makeCategories(SOLO, id), [], '2026-12-14').status).toBe('setup');
  });
  it('thriving when well under pace', () => {
    const { cats } = mockupMonth();
    expect(safeToSpend(cats, [], '2026-12-14').status).toBe('thriving');
  });
  it('weekly never runs past month end', () => {
    const { cats } = mockupMonth();
    const s = safeToSpend(cats, [], '2026-12-29'); // Tuesday, 3 days left in month, 6 in week
    expect(s.weekly_safe).toBe(s.daily_safe * 3);
  });
  it('budget rows flag what is over', () => {
    const { cats, txs } = mockupMonth();
    const rows = budgetRows(cats, txs, '2026-12-14');
    expect(rows).toHaveLength(5);
    const over = overBudget(rows);
    expect(over).toHaveLength(1);
    expect(over[0].category.name).toBe('Dining Out');
    expect(over[0].left).toBe(-450);
  });
});

describe('bills', () => {
  const bill: Bill = {
    id: 'b1', workspace_id: SOLO, name: 'Phone', amount_cents: 4500, icon: 'phone', color: 'blue',
    next_due: '2026-12-18', due_day: 18, freq: 'monthly', account_id: 'acc', order: 0,
  };
  it('moves monthly, weekly and yearly due dates', () => {
    expect(nextDue(bill)).toBe('2027-01-18');
    expect(nextDue({ ...bill, freq: 'weekly' })).toBe('2026-12-25');
    expect(nextDue({ ...bill, freq: 'yearly' })).toBe('2027-12-18');
    expect(nextDue({ ...bill, next_due: '2027-02-28', due_day: 31 })).toBe('2027-03-31');
  });
  it('mark paid logs a payment and advances the bill', () => {
    const { tx, bill: moved } = markPaid(bill, '2026-12-14', 'acc', 't1', 5);
    expect(tx).toMatchObject({ amount_cents: -4500, kind: 'bill', bill_id: 'b1', date: '2026-12-14', category_id: null });
    expect(moved.next_due).toBe('2027-01-18');
    expect(paidThisMonth([tx], '2026-12-14')).toBe(4500);
  });
  it('sums what is still due this month, counting weekly repeats', () => {
    expect(dueRestOfMonth([bill], '2026-12-14')).toBe(4500);
    expect(dueRestOfMonth([{ ...bill, freq: 'weekly' }], '2026-12-14')).toBe(9000); // 18th and 25th
    expect(dueRestOfMonth([{ ...bill, next_due: '2027-01-02' }], '2026-12-14')).toBe(0);
  });
});

describe('jars', () => {
  it('sums contributions and withdrawals', () => {
    const t = (cents: number, jar_id = 'j1'): Tx => ({ id: id(), workspace_id: SOLO, date: '2026-12-01', amount_cents: cents, merchant: '', category_id: null, account_id: 'a', kind: 'jar', jar_id, created_at: 0 });
    expect(jarSaved('j1', [t(-70000), t(-5000), t(2000), t(-999, 'j2')])).toBe(73000);
  });
  it('finds milestones crossed, exactly at the line', () => {
    expect(crossedMilestones(70000, 75000, 100000)).toEqual([75]);
    expect(crossedMilestones(74999, 75000, 100000)).toEqual([75]);
    expect(crossedMilestones(75000, 76000, 100000)).toEqual([]);
    expect(crossedMilestones(0, 100000, 100000)).toEqual([25, 50, 75, 100]);
    expect(crossedMilestones(80000, 70000, 100000)).toEqual([]);
    expect(crossedMilestones(0, 100, 0)).toEqual([]);
    expect(crossedMilestones(0, 1, 3)).toEqual([25]); // 1/3 > 25%, integer compare
  });
  it('percent rounds down and caps', () => {
    expect(jarPercent(74999, 100000)).toBe(74);
    expect(jarPercent(150000, 100000)).toBe(100);
    expect(reachedMilestones(75000, 100000)).toEqual([25, 50, 75]);
  });
});

describe('accounts', () => {
  it('balance = opening + moves', () => {
    const acc = { id: 'a', workspace_id: SOLO, name: 'Checking', kind: 'checking' as const, opening_cents: 10000, order: 0 };
    const t = (c: number, a = 'a'): Tx => ({ id: id(), workspace_id: SOLO, date: '2026-12-01', amount_cents: c, merchant: '', category_id: null, account_id: a, kind: 'spend', created_at: 0 });
    expect(accountBalance(acc, [t(-550), t(61240), t(-100, 'b')])).toBe(70690);
  });
});

describe('backup', () => {
  const demo = buildDemo('2026-12-14', id, 1_000);
  it('round-trips the demo data', () => {
    const text = JSON.stringify(makeBackup(demo, new Date(0)));
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data).toEqual(demo);
  });
  it('keeps the tip-of-the-day choice', () => {
    const off = { ...demo, settings: { ...demo.settings, show_tip: false } };
    const parsed = parseBackup(JSON.stringify(makeBackup(off, new Date(0))));
    expect(parsed.ok && parsed.data.settings.show_tip).toBe(false);
  });
  it('rejects money that is not whole cents', () => {
    const bad = makeBackup(demo, new Date(0));
    bad.data.transactions[0] = { ...bad.data.transactions[0], amount_cents: 5.5 };
    const parsed = parseBackup(JSON.stringify(bad));
    expect(parsed).toEqual({ ok: false, error: 'transactions[0].amount_cents is not valid.' });
  });
  it('rejects other files', () => {
    expect(parseBackup('nope').ok).toBe(false);
    expect(parseBackup('{"app":"munch-meter"}').ok).toBe(false);
    expect(parseBackup('{"app":"penny-pig","version":1,"data":{}}')).toEqual({ ok: false, error: 'The backup is missing "accounts".' });
  });
});

describe('demo data', () => {
  it('is on track, has every record in the solo workspace, and shows the 75% jar', () => {
    const d = buildDemo('2026-12-14', id, 1_000);
    const all = [...d.accounts, ...d.categories, ...d.transactions, ...d.bills, ...d.jars];
    expect(all.every((r) => r.workspace_id === SOLO)).toBe(true);
    expect(all.every((r) => !('amount_cents' in r) || Number.isSafeInteger((r as { amount_cents: number }).amount_cents))).toBe(true);
    expect(jarPercent(jarSaved(d.jars[0].id, d.transactions), d.jars[0].goal_cents)).toBe(75);
    expect(safeToSpend(d.categories, d.transactions, '2026-12-14').status).not.toBe('setup');
  });
});

describe('tax tips', () => {
  it('have unique ids, known topics, and every topic has tips', () => {
    expect(new Set(TAX_TIPS.map((t) => t.id)).size).toBe(TAX_TIPS.length);
    const cats = TIP_CATS.map((c) => c.id);
    expect(TAX_TIPS.every((t) => cats.includes(t.cat))).toBe(true);
    expect(cats.every((c) => TAX_TIPS.some((t) => t.cat === c))).toBe(true);
  });
  it('each cite an IRS page with wording to check, and stay short', () => {
    for (const t of TAX_TIPS) {
      expect(t.url, t.id).toMatch(/^https:\/\/www\.irs\.gov\//);
      expect(t.proof.length, t.id).toBeGreaterThan(0);
      expect(t.title.length, t.id).toBeLessThanOrEqual(40);
      expect(t.body.length, t.id).toBeLessThanOrEqual(210);
    }
  });
  it('rotate one a day: same tip all day, every tip once per cycle', () => {
    const n = TAX_TIPS.length;
    expect(TIP_ROTATION).toHaveLength(n);
    expect(new Set(TIP_ROTATION).size).toBe(n);
    expect(tipOfDay('2026-12-15')).toBe(tipOfDay('2026-12-15'));
    expect(tipOfDay('2026-12-15')).not.toBe(tipOfDay('2026-12-16'));
    const start = '2026-12-15';
    const seen = new Set(Array.from({ length: n }, (_, i) => tipOfDay(addDays(start, i)).id));
    expect(seen.size).toBe(n);
    expect(tipOfDay(addDays(start, n))).toBe(tipOfDay(start));
  });
});
