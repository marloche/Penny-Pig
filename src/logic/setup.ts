// First-run setup: the answers behind the intro screens, and turning them into real data.
import { addMonths } from './dates';
import { ACCOUNT_TEMPLATES, CATEGORY_TEMPLATES, makeAccount, makeCategories, type NewId } from './defaults';
import { parseMoney, splitBy, sum, toInput } from './money';
import { tidyName } from './quickAdd';
import type { TipFor } from './taxTips';
import { SOLO, type AccountKind, type Bill, type Cents, type ColorName, type Data, type ISODate, type IconName, type Jar, type Settings, type StarterKey } from './types';

/** The five questions, in order. 'hi' and 'how' come before them. */
export const QUESTIONS = ['you', 'money', 'bills', 'budget', 'jar'] as const;
export type Question = (typeof QUESTIONS)[number];
export const STEPS = ['hi', 'how', ...QUESTIONS] as const;
export type Step = (typeof STEPS)[number];

export interface BillDraft {
  id: string;
  /** Which chip added it; 'other' can be added more than once. */
  idea: string;
  name: string;
  icon: IconName;
  color: ColorName;
  amount: string;
  /** Day of the month, 1 to 31. */
  day: number;
}

/** Amounts stay as typed text, so a half-typed "12." survives. */
export interface SetupDraft {
  v: 1;
  step: Step;
  name: string;
  tip_for: TipFor[];
  accounts: { name: string; kind: AccountKind; on: boolean; opening: string }[];
  bills: BillDraft[];
  budget: string;
  split: Partial<Record<StarterKey, string>>;
  jar: { idea: string; name: string; goal: string } | null;
}

export const BILL_IDEAS: { idea: string; name: string; icon: IconName; color: ColorName }[] = [
  { idea: 'rent', name: 'Rent', icon: 'home', color: 'gold' },
  { idea: 'phone', name: 'Phone', icon: 'phone', color: 'blue' },
  { idea: 'internet', name: 'Internet', icon: 'wifi', color: 'mint' },
  { idea: 'power', name: 'Power', icon: 'bolt', color: 'orange' },
  { idea: 'streaming', name: 'Streaming', icon: 'tv', color: 'pink' },
  { idea: 'music', name: 'Music', icon: 'music', color: 'purple' },
  { idea: 'gym', name: 'Gym', icon: 'gym', color: 'red' },
  { idea: 'insurance', name: 'Insurance', icon: 'shield', color: 'mint' },
];

export const JAR_IDEAS: { idea: string; name: string; icon: IconName }[] = [
  { idea: 'emergency', name: 'Emergency fund', icon: 'shield' },
  { idea: 'trip', name: 'Trip', icon: 'plane' },
  { idea: 'gift', name: 'Gift', icon: 'gift' },
  { idea: 'taxes', name: 'Taxes', icon: 'book' },
];

/** A starting split of one monthly number, in percent. Every part can be changed. */
const SHARES: [StarterKey, number][] = [['groc', 45], ['dine', 10], ['fun', 15], ['trans', 12], ['shop', 18]];
export const FLEX = CATEGORY_TEMPLATES.filter((t) => t.kind === 'flex');

/** A name as typed, without stray spaces and short enough for the header. */
export const tidyPerson = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 24);

export const emptyDraft = ({ name, tip_for }: Pick<Settings, 'name' | 'tip_for'>): SetupDraft => ({
  v: 1,
  step: 'hi',
  name,
  tip_for,
  accounts: ACCOUNT_TEMPLATES.map((t, i) => ({ ...t, on: i === 0, opening: '' })),
  bills: [],
  budget: '',
  split: {},
  jar: null,
});

/** The saved answers, or a blank set. A draft from another version of setup is ignored rather than trusted. */
export const currentDraft = (s: Settings): SetupDraft => (s.setup_draft?.v === 1 ? s.setup_draft : emptyDraft(s));

/** Skip: the same draft with this question's answers left out. */
export function clearAnswer(d: SetupDraft, q: Question, s: Settings): SetupDraft {
  const blank = emptyDraft(s);
  switch (q) {
    case 'you':
      return { ...d, name: blank.name, tip_for: blank.tip_for };
    case 'money':
      return { ...d, accounts: blank.accounts };
    case 'bills':
      return { ...d, bills: [] };
    case 'budget':
      return { ...d, budget: '', split: {} };
    case 'jar':
      return { ...d, jar: null };
  }
}

const positive = (text: string) => {
  const cents = parseMoney(text);
  return cents !== null && cents > 0 ? cents : null;
};
/** Blank counts as zero; anything that isn't a plain amount gives null. */
const zeroOrMore = (text: string) => {
  if (!text.trim()) return 0;
  const cents = parseMoney(text);
  return cents !== null && cents >= 0 ? cents : null;
};

/** What to fix before moving on, or null. */
export function checkAnswer(d: SetupDraft, q: Question): string | null {
  if (q === 'money') {
    const bad = d.accounts.find((a) => a.on && a.opening.trim() && parseMoney(a.opening) === null);
    return bad ? `${bad.name}: type an amount, like 840, or leave it blank.` : null;
  }
  if (q === 'bills') {
    if (d.bills.some((b) => !b.name.trim())) return 'Give that bill a name, or remove it.';
    const bad = d.bills.find((b) => positive(b.amount) === null);
    return bad ? `How much is ${bad.name.trim()}? Type an amount, like 45.` : null;
  }
  if (q === 'budget') {
    const ok = zeroOrMore(d.budget) !== null && Object.values(d.split).every((v) => zeroOrMore(v ?? '') !== null);
    return ok ? null : 'Type plain amounts, like 600.';
  }
  if (q === 'jar' && d.jar) {
    if (!d.jar.name.trim()) return 'Give your jar a name.';
    return positive(d.jar.goal) === null ? 'How much do you need? Type a goal, like 400.' : null;
  }
  return null;
}

export const billsTotal = (bills: BillDraft[]): Cents => sum(bills.map((b) => positive(b.amount) ?? 0));

/** One monthly number shared over the categories, in $5 steps. */
export function splitBudget(total: Cents): Partial<Record<StarterKey, string>> {
  const parts = splitBy(total, SHARES.map(([, share]) => share), 500);
  return Object.fromEntries(SHARES.map(([key], i) => [key, toInput(parts[i])]));
}
export const splitTotal = (split: SetupDraft['split']): Cents => sum(FLEX.map((t) => zeroOrMore(split[t.starter] ?? '') ?? 0));

/** "Help me": money in, minus bills and saving. `use` is rounded down to $10 so it never overstates. */
export function leftToSpend(money_in: Cents, bills: Cents, saving: Cents): { left: Cents; use: Cents } {
  const left = money_in - bills - saving;
  return { left, use: left >= 1000 ? Math.floor(left / 1000) * 1000 : Math.max(0, left) };
}

/** The next time this day of the month comes round, counting today. The 31st means the last day of shorter months. */
export function nextOnDay(today: ISODate, day: number): ISODate {
  const here = addMonths(today, 0, day);
  return here >= today ? here : addMonths(today, 1, day);
}

/** Everything the app needs, from the answers. Anything unfinished is left out. */
export function finishSetup(d: SetupDraft, settings: Settings, today: ISODate, newId: NewId, now: number): Data {
  const accounts = d.accounts
    .filter((a) => a.on)
    .map((a, i) => {
      const cents = parseMoney(a.opening) ?? 0;
      // A card balance is typed as what you owe, and stored as money below zero.
      const opening = a.kind === 'credit' && cents !== 0 ? -Math.abs(cents) : cents;
      return makeAccount(SOLO, newId(), a.name, a.kind, opening, i);
    });
  const account_id = accounts[0]?.id ?? null;

  const budgets: Partial<Record<StarterKey, Cents>> = {};
  for (const t of FLEX) budgets[t.starter] = zeroOrMore(d.split[t.starter] ?? '') ?? 0;

  const bills: Bill[] = d.bills
    .filter((b) => b.name.trim() && positive(b.amount) !== null)
    .map((b, order) => ({
      id: newId(),
      workspace_id: SOLO,
      name: tidyName(b.name.trim()),
      amount_cents: positive(b.amount)!,
      icon: b.icon,
      color: b.color,
      next_due: nextOnDay(today, b.day),
      due_day: b.day,
      freq: 'monthly',
      account_id,
      order,
    }));

  const goal = d.jar && d.jar.name.trim() ? positive(d.jar.goal) : null;
  const jars: Jar[] = goal ? [{ id: newId(), workspace_id: SOLO, name: tidyName(d.jar!.name.trim()), goal_cents: goal, color: 'gold', order: 0, created_at: now }] : [];

  return {
    accounts,
    categories: makeCategories(SOLO, newId, budgets),
    transactions: [],
    bills,
    jars,
    rules: [],
    settings: {
      ...settings,
      name: tidyPerson(d.name),
      tip_for: d.tip_for,
      setup_done: true,
      setup_draft: null,
      demo: false,
      default_account_id: account_id,
      featured_jar_id: jars[0]?.id ?? null,
      started_on: splitTotal(d.split) > 0 ? today : null,
    },
  };
}

/**
 * iPhone and iPad keep a Home Screen app's data apart from Safari's, so setting up in Safari first would leave the
 * installed app empty. `standalone` only exists on those devices; false means "still in the browser".
 */
export const shouldInstallFirst = (n: { userAgent: string; maxTouchPoints: number; standalone?: boolean }) =>
  n.standalone === false && (/iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1));
