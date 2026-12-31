import { describe, expect, it } from 'vitest';
import { accountBalance } from './accounts';
import { makeBackup, parseBackup } from './backup';
import { nextDue, dueRestOfMonth, markPaid, paidThisMonth } from './bills';
import { budgetRows, overBudget, safeToSpend } from './budget';
import { addDays, addMonths, daysLeftInMonth, daysLeftInWeek, diffDays, fmtDay, isISODate, relDays } from './dates';
import { makeCategories } from './defaults';
import { buildDemo, keptPrefs } from './demo';
import { crossedMilestones, jarPercent, jarSaved, reachedMilestones } from './jars';
import { learnRule, merchantKey, suggestCategory } from './merchants';
import { formatMoney, parseMoney, toInput } from './money';
import { parseQuickAdd, tidyName } from './quickAdd';
import { TAX_DATES, TAX_TIPS, TIP_CATS, TIP_GROUPS, TIP_ROTATION, dailyTip, searchTips, taxDateOn, tipFits, type TipFor } from './taxTips';
import { DEFAULT_SETTINGS, SOLO, type Bill, type Category, type Settings, type Tx } from './types';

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
  it('keeps who the tips fit, and the saved and learned ones', () => {
    const settings = { ...demo.settings, tip_for: ['Students', 'Investors'] as TipFor[], tips_saved: ['wash-sale'], tips_done: ['brackets', 'match'] };
    const parsed = parseBackup(JSON.stringify(makeBackup({ ...demo, settings }, new Date(0))));
    expect(parsed.ok && parsed.data.settings).toEqual(settings);
  });
  it('reads backups from before those existed, and drops junk in them', () => {
    const read = (patch: Record<string, unknown>) => {
      const b = JSON.parse(JSON.stringify(makeBackup(demo, new Date(0))));
      Object.assign(b.data.settings, patch); // undefined values disappear in the next stringify
      const parsed = parseBackup(JSON.stringify(b));
      return parsed.ok ? [parsed.data.settings.tip_for, parsed.data.settings.tips_saved, parsed.data.settings.tips_done] : null;
    };
    expect(read({ tip_for: undefined, tips_saved: undefined, tips_done: undefined })).toEqual([[], [], []]);
    expect(read({ tip_for: ['Investors', 'Pirates', 5], tips_saved: ['a', 'a', null, 7], tips_done: 'brackets' })).toEqual([['Investors'], ['a'], []]);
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
  it('comes and goes without touching look-and-feel or tip progress, and brings none of the old data along', () => {
    const look: Partial<Settings> = { name: 'Robin', mode: 'dark', reduce_motion: true, sounds: false, show_tip: false, tip_for: ['Investors'], tips_saved: ['wash-sale'], tips_done: ['match'], show_cards: false, pick_card: false, setup_draft: null };
    expect(keptPrefs({ ...DEFAULT_SETTINGS, ...look, default_account_id: 'old', featured_jar_id: 'old', last_backup_at: 5, setup_done: true, started_on: '2026-12-01', cards_once: ['autopay'] })).toEqual(look);
  });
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
  it('offer a choice for every group a tip is written for', () => {
    const groups = new Set(TAX_TIPS.map((t) => t.for).filter((f) => f !== 'Everyone'));
    expect(new Set(TIP_GROUPS.map((g) => g.id))).toEqual(groups);
  });
});

describe('tax deadlines', () => {
  it('are working days, in order, without overlaps, and name real tips', () => {
    const ids = new Set(TAX_TIPS.map((t) => t.id));
    let last = '';
    for (const d of TAX_DATES) {
      expect(isISODate(d.from) && isISODate(d.by), d.by).toBe(true);
      expect(d.from > last && d.from < d.by, d.by).toBe(true);
      expect(['Sat', 'Sun'], d.by).not.toContain(fmtDay(d.by).slice(0, 3));
      expect(d.tips.length > 0 && d.tips.every((t) => ids.has(t)), d.by).toBe(true);
      expect(d.url, d.by).toMatch(/^https:\/\/www\.irs\.gov\//);
      expect(d.proof.length, d.by).toBeGreaterThan(0);
      last = d.by;
    }
  });
  it('lead from the first day through the deadline itself', () => {
    expect(taxDateOn('2026-11-30')).toBeNull();
    expect(taxDateOn('2026-12-01')?.by).toBe('2026-12-31');
    expect(taxDateOn('2026-12-31')?.by).toBe('2026-12-31');
    expect(taxDateOn('2027-01-01')).toBeNull();
    expect(taxDateOn('2027-04-15')?.name).toBe('Tax day');
  });
});

describe('daily tip', () => {
  /** Tip ids shown on n days in a row. */
  const run = (start: string, n: number, picks: TipFor[] = [], learned: string[] = []) =>
    Array.from({ length: n }, (_, i) => dailyTip(addDays(start, i), picks, learned).tip.id);
  const quiet = '2027-07-01'; // no deadline until September

  it('rotates one a day: every tip once per cycle, then the same order again', () => {
    const n = TAX_TIPS.length;
    expect(new Set(TIP_ROTATION).size).toBe(n);
    const days = run(quiet, n);
    expect(new Set(days).size).toBe(n);
    expect(dailyTip(addDays(quiet, n), [], []).tip.id).toBe(days[0]);
    expect(run(quiet, 1)).toEqual(run(quiet, 1));
  });
  it('sticks to what you picked, plus tips for everyone', () => {
    const picks: TipFor[] = ['Students', 'Investors'];
    const fits = TAX_TIPS.filter((t) => tipFits(t, picks));
    expect(new Set(fits.map((t) => t.for))).toEqual(new Set(['Everyone', 'Students', 'Investors']));
    expect(new Set(run(quiet, fits.length, picks))).toEqual(new Set(fits.map((t) => t.id)));
  });
  it('lets a close deadline lead, but only with tips that fit', () => {
    const seen = new Set(run('2026-12-01', 31, ['Students', 'Investors']));
    expect(seen).toEqual(new Set(['paper-loss', 'wash-sale', 'losses-offset', 'tuition-dec', 'gift-dec31']));
    expect(dailyTip('2026-12-23', ['Investors'], []).date?.by).toBe('2026-12-31');
    // W-2 week has nothing for someone who only invests, so it's a normal day.
    expect(dailyTip('2027-01-28', ['Investors'], []).date).toBeNull();
    expect(dailyTip('2027-01-28', ['Workers'], [])).toMatchObject({ tip: { id: 'w2-by-feb' }, date: { by: '2027-02-01' } });
  });
  it('moves on when you tap Got it, and drops the date once that deadline is learned', () => {
    const learned: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { tip, date } = dailyTip('2026-12-23', [], learned);
      expect(date?.by).toBe('2026-12-31');
      expect(learned).not.toContain(tip.id);
      learned.push(tip.id);
    }
    const next = dailyTip('2026-12-23', [], learned);
    expect(next.date).toBeNull();
    expect(learned).not.toContain(next.tip.id);
  });
  it('starts over once everything is learned, and ignores ids of tips that are gone', () => {
    const all = TAX_TIPS.map((t) => t.id);
    expect(new Set(run(quiet, all.length, [], all)).size).toBe(all.length);
    expect(dailyTip('2026-12-23', [], all).date).toBeNull();
    expect(run(quiet, 5, [], ['no-such-tip'])).toEqual(run(quiet, 5));
  });
});

describe('tip search', () => {
  const ids = (q: string) => searchTips(q).map((t) => t.id);
  it('finds words in the title, text or topic, in any order', () => {
    expect(ids('wash sale')).toContain('wash-sale');
    expect(ids('SALE wash')).toEqual(ids('wash sale'));
    expect(ids('side gig')).toEqual(expect.arrayContaining(TAX_TIPS.filter((t) => t.cat === 'side').map((t) => t.id)));
  });
  it('forgives punctuation people skip or phones change', () => {
    expect(ids('401k')).toEqual(expect.arrayContaining(['match', 'limits', 'solo-401k']));
    expect(ids('w2')).toContain('w2-by-feb');
    expect(ids('2500')).toContain('aotc');
    expect(ids('can’t')).toEqual(ids("can't"));
    expect(ids('can’t').length).toBeGreaterThan(0);
  });
  it('needs every word, and finds nothing for nothing', () => {
    expect(ids('roth zebra')).toEqual([]);
    expect(ids('')).toEqual([]);
    expect(ids('  - ')).toEqual([]);
  });
});
