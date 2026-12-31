// Credit card math: which card pays most on a purchase, what the cards made this year, and which perks are left.
// A card is an account with `card` filled in, so purchases logged on that account are what it earned on.
// Points count as 1 cent each, so the totals never promise more than the cash value.
import { addDays, addMonths, diffDays, endOfMonth, monthKey, startOfMonth } from './dates';
import { CARD_FACTS, type Buy, type CardFacts, type KnownCard, type Perk } from './cardFacts';
import { liveAccounts } from './accounts';
import { liveBills } from './bills';
import { makeAccount, type NewId } from './defaults';
import { SOLO, type Account, type Bill, type CardInfo, type Category, type Cents, type IconName, type ISODate, type Tx } from './types';

export interface Held {
  account: Account;
  info: CardInfo;
  facts: CardFacts;
}

const NO_FACTS: Omit<CardFacts, 'name' | 'short' | 'base' | 'fee_cents'> = {
  issuer: '', color: 'purple', unit: 'cash', rates: {}, foreign: { bp: 0 }, perks: [], site: '', url: '', proof: [],
};

/** The cards you have, in account order. */
export const heldCards = (accounts: Account[]): Held[] =>
  liveAccounts(accounts).flatMap((account) => {
    const info = account.card;
    if (!info) return [];
    const facts: CardFacts =
      info.kind === 'custom'
        ? { ...NO_FACTS, name: account.name, short: account.name, base: info.rate_bp ?? 0, fee_cents: info.fee_cents ?? 0 }
        : CARD_FACTS[info.kind];
    return [{ account, info, facts }];
  });

/* ---------- what kind of purchase is it ---------- */
const words = (list: string) => new Set(list.split(',').map((w) => w.trim()));
const NONE = words('rent, mortgage, tax, taxes, irs, venmo, zelle, cash app, cashapp, atm, loan, student loan, car payment, gift card, lottery, casino, credit card, money order, wire');
const PORTAL = words('chase travel');
const HOMES = words('airbnb, vrbo, plum guide, homeaway, homestay, vacasa');
const STREAM = words(
  'streaming, netflix, hulu, spotify, disney plus, espn plus, hbo, hbo max, peacock, paramount, paramount plus, pandora, showtime, siriusxm, sirius xm, sling, fubo, fubo tv, fubotv, vudu, apple tv, apple music, youtube premium, youtube tv',
);
const GAS = words('gas, fuel, gas station, shell, chevron, exxon, exxonmobil, mobil, bp, sunoco, citgo, valero, arco, texaco, racetrac, speedway, supercharger, chargepoint, ev charging, electrify america, evgo');
const GROC_ONLINE = words('instacart, freshdirect, fresh direct, amazon fresh');
const DINING = words('dining, restaurant, restaurants, takeout, eating out');
const TRIP = words('hotel, hotels, flight, flights, airline, airlines, marriott, hilton, hyatt, delta, southwest, jetblue, american airlines, united airlines');
const TRAVEL = words('uber, taxi, cab, train, amtrak, brightline, bus, metro, transit, toll, tolls, sunpass, parking, travel, car rental');

/** Every word and pair of neighbouring words. "Disney+" becomes "disney plus" so it isn't mistaken for a theme park. */
function grams(text: string): string[] {
  const ws = text.toLowerCase().replace(/['’]/g, '').replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  return [...ws.slice(0, -1).map((w, i) => `${w} ${ws[i + 1]}`), ...ws];
}

function byWords(text: string, starter: Category['starter'], isBill: boolean): Buy | null {
  const g = grams(text);
  const has = (set: Set<string>) => g.some((w) => set.has(w));
  if (has(NONE)) return 'none';
  if (g.includes('lyft')) return 'lyft';
  if (has(PORTAL)) return 'portal';
  if (has(HOMES)) return 'homes';
  // "Pandora" under Shopping is jewellery, not music.
  if (starter !== 'shop' && starter !== 'groc' && starter !== 'dine' && has(STREAM)) return 'streaming';
  // A gas bill is a utility, not a gas station.
  if (!isBill && (starter === 'trans' || !starter) && has(GAS)) return 'gas';
  if (has(GROC_ONLINE)) return 'grocnet';
  if (starter === 'dine' || (!starter && has(DINING))) return 'dining';
  if (starter === 'shop' || starter === 'groc') return null;
  if (has(TRIP)) return 'trip';
  if (has(TRAVEL)) return 'travel';
  return null;
}

/** Reads the merchant first, then the category's own name ("Gas", "Restaurants"). */
export function buyKind(merchant: string, category: Category | null, kind: Tx['kind'] = 'spend'): Buy {
  const isBill = kind === 'bill';
  return byWords(merchant, category?.starter, isBill) ?? (category ? byWords(category.name, category.starter, isBill) : null) ?? 'other';
}

/* ---------- rates ---------- */
export function rateOn(card: Held, buy: Buy, date: ISODate): number {
  if (buy === 'none') return 0;
  const r = card.facts.rates[buy];
  if (!r) return card.facts.base;
  return r.until && date > r.until ? r.then ?? card.facts.base : r.bp;
}

/** What a rate is worth on an amount, rounded down to whole cents (or whole points). */
export const earns = (cents: Cents, bp: number): Cents => Math.trunc((cents * bp) / 10_000);

/** "3x" or "3%" */
export const rateText = (facts: CardFacts, bp: number) => `${bp / 100}${facts.unit === 'points' ? 'x' : '%'}`;

/** Highest rate first. On a tie the points card wins, because its points can be worth more than a cent on some travel. */
function ranked(cards: Held[], rate: (c: Held) => number): Held[] {
  return [...cards].sort((a, b) => rate(b) - rate(a) || Number(b.facts.unit === 'points') - Number(a.facts.unit === 'points') || a.account.order - b.account.order);
}

export const topCard = (cards: Held[], buy: Buy, date: ISODate): Held | null => {
  const top = ranked(cards, (c) => rateOn(c, buy, date))[0];
  return top && rateOn(top, buy, date) > 0 ? top : null;
};

/* ---------- purchases on a card ---------- */
export type CatMap = Map<string, Category>;
export const catMap = (categories: Category[]): CatMap => new Map(categories.map((c) => [c.id, c]));

const openedOn = (card: Held): ISODate | null => (card.info.opened ? `${card.info.opened}-01` : null);

/** The first day that counts, or null when Penny has had the card since it was opened. */
export const countsFrom = (card: Held): ISODate | null => (!card.info.opened || card.info.since > card.info.opened ? `${card.info.since}-01` : null);

/** Month to start counting a card that's being added: this one, or the first with something logged on its account. */
export function firstMonth(txs: Tx[], account_id: string, today: ISODate): string {
  return txs.reduce((m, t) => (t.account_id === account_id && monthKey(t.date) < m ? monthKey(t.date) : m), monthKey(today));
}

/**
 * The cards this app starts with: one person uses it, and these are the two it knows. Skips any already here, and uses
 * a credit account that already has the card's name instead of making a second one.
 */
export function startingCards(accounts: Account[], txs: Tx[], today: ISODate, newId: NewId): Account[] {
  let order = accounts.reduce((m, a) => Math.max(m, a.order + 1), 0);
  return (Object.keys(CARD_FACTS) as KnownCard[])
    .filter((kind) => !accounts.some((a) => a.card?.kind === kind))
    .map((kind) => {
      const { short } = CARD_FACTS[kind];
      const old = liveAccounts(accounts).find((a) => a.kind === 'credit' && !a.card && a.name.toLowerCase().includes(short.toLowerCase()));
      const account = old ?? makeAccount(SOLO, newId(), short, 'credit', 0, order++);
      return { ...account, card: { kind, opened: null, since: firstMonth(txs, account.id, today), uses: [] } };
    });
}

/** Purchases, bill payments and refunds on the card between two days, never from before it was opened. */
function purchases(card: Held, txs: Tx[], cats: CatMap, from: ISODate, to: ISODate) {
  const opened = openedOn(card);
  const start = opened && opened > from ? opened : from;
  return txs
    .filter((t) => t.account_id === card.account.id && (t.kind === 'spend' || t.kind === 'bill') && t.date >= start && t.date <= to)
    .map((t) => ({ date: t.date, cents: -t.amount_cents, buy: buyKind(t.merchant, cats.get(t.category_id ?? '') ?? null, t.kind) }));
}

/* ---------- welcome bonus ---------- */
export interface BonusState {
  spent: Cents;
  left: Cents;
  /** The day the spending got there, or null. */
  met: ISODate | null;
  /** Still time, and still short. */
  open: boolean;
}

export function bonusState(card: Held, txs: Tx[], cats: CatMap, today: ISODate): BonusState | null {
  const b = card.info.bonus;
  if (!b) return null;
  const rows = purchases(card, txs, cats, openedOn(card) ?? `${card.info.since}-01`, b.by < today ? b.by : today)
    .filter((p) => p.buy !== 'none')
    .sort((x, y) => x.date.localeCompare(y.date));
  let spent = 0;
  let met: ISODate | null = null;
  for (const p of rows) {
    spent += p.cents;
    if (met === null && spent >= b.spend_cents) met = p.date;
  }
  return { spent, left: met ? 0 : Math.max(0, b.spend_cents - spent), met, open: met === null && today <= b.by };
}

/* ---------- which card for this purchase ---------- */
export interface Advice {
  card: Held;
  buy: Buy;
  bp: number;
  /** Set when the card leads because its welcome bonus isn't finished yet. */
  bonus: BonusState | null;
}

/** The card to pay with. An unfinished welcome bonus comes first: it is worth far more than any everyday rate. */
export function bestCard(cards: Held[], buy: Buy, txs: Tx[], cats: CatMap, today: ISODate): Advice | null {
  if (buy === 'none') return null;
  const chasing = cards
    .map((card) => ({ card, state: bonusState(card, txs, cats, today) }))
    .filter((x) => x.state?.open)
    .sort((a, b) => a.card.info.bonus!.by.localeCompare(b.card.info.bonus!.by))[0];
  const card = chasing?.card ?? topCard(cards, buy, today);
  return card ? { card, buy, bp: rateOn(card, buy, today), bonus: chasing?.state ?? null } : null;
}

/* ---------- what a card made ---------- */
export interface Tally {
  rewards: Cents;
  perks: Cents;
  fees: Cents;
}
export const net = (t: Tally): Cents => t.rewards + t.perks - t.fees;
export const addTally = (a: Tally, b: Tally): Tally => ({ rewards: a.rewards + b.rewards, perks: a.perks + b.perks, fees: a.fees + b.fees });
export const NO_TALLY: Tally = { rewards: 0, perks: 0, fees: 0 };

const within = (d: ISODate, from: ISODate, to: ISODate) => d >= from && d <= to;

/** Rewards, perks and fees between two days. Fees count from the month they are charged: the month the card was opened. */
export function tally(card: Held, txs: Tx[], cats: CatMap, start: ISODate, to: ISODate): Tally {
  const since = countsFrom(card);
  const from = since && since > start ? since : start;
  const uses = card.info.uses.filter((u) => within(u.date, from, to));
  const rows = purchases(card, txs, cats, from, to);
  let points = rows.reduce((a, p) => a + p.cents * rateOn(card, p.buy, p.date), 0);
  for (const perk of card.facts.perks) {
    const kind = perk.unpaid;
    if (!kind) continue;
    const spent = Math.max(0, rows.reduce((a, p) => (p.buy === kind ? a + p.cents : a), 0));
    const credited = uses.reduce((a, u) => (u.perk === perk.id ? a + u.amount_cents : a), 0);
    points -= Math.min(spent, credited) * rateOn(card, kind, to);
  }
  const bonus = bonusState(card, txs, cats, to);
  const won = bonus?.met && within(bonus.met, from, to) ? card.info.bonus!.worth_cents : 0;
  let fees = 0;
  for (let d = openedOn(card); d && d <= to; d = addMonths(d, 12)) if (d >= from) fees += card.facts.fee_cents;
  return { rewards: Math.trunc(points / 10_000) + won, perks: uses.reduce((a, u) => a + u.amount_cents, 0), fees };
}

/** One calendar year, up to today. */
export const yearTally = (card: Held, txs: Tx[], cats: CatMap, year: number, today: ISODate): Tally => {
  const end = `${year}-12-31`;
  return tally(card, txs, cats, `${year}-01-01`, end < today ? end : today);
};

/**
 * For showing: whole dollars once there is $100 of rewards, exact cents before that. Each card is rounded by itself
 * (money in down, fees up), so the numbers on screen always add up and never overstate.
 */
export function shownTallies(tallies: Tally[]): Tally[] {
  if (tallies.reduce((a, t) => a + t.rewards, 0) < 10_000) return tallies;
  const down = (c: Cents) => Math.floor(c / 100) * 100;
  return tallies.map((t) => ({ rewards: down(t.rewards), perks: down(t.perks), fees: Math.ceil(t.fees / 100) * 100 }));
}

/* ---------- the card's own year ---------- */
/** The 12 months the yearly perks and fee run on. Only the opening month is known, so it turns over on the 1st. null until it is. */
export function cardYear(card: Held, today: ISODate): { from: ISODate; next: ISODate } | null {
  let from = openedOn(card);
  if (!from) return null;
  while (addMonths(from, 12) <= today) from = addMonths(from, 12);
  return { from, next: addMonths(from, 12) };
}

/** From a month before the yearly fee until it lands: is the card still worth it? Gone once you say you're keeping it. */
export function feeQuestion(card: Held, today: ISODate): { month: ISODate; from: ISODate } | null {
  if (!card.facts.fee_cents) return null;
  const year = cardYear(card, today);
  if (!year) return null;
  const { from, next } = year;
  return today >= addMonths(next, -1) && card.info.kept !== monthKey(next) ? { month: next, from } : null;
}

/* ---------- perks ---------- */
export interface PerkState {
  /** ending = free time is nearly over. locked = another perk has to be on first. gone = too late, or run out. */
  status: 'open' | 'used' | 'on' | 'ending' | 'locked' | 'gone';
  /** Last day to use it or turn it on. */
  by: ISODate | null;
  /** used: when it comes back. on, ending: its last day. */
  next: ISODate | null;
  left: Cents;
  soon: boolean;
  /** Times used this calendar year. */
  count: number;
}

const ENDING_DAYS = 14;

export function perkState(card: Held, perk: Perk, today: ISODate): PerkState {
  const uses = card.info.uses.filter((u) => u.perk === perk.id && u.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const count = uses.filter((u) => u.date.slice(0, 4) === today.slice(0, 4)).length;
  const last = uses[uses.length - 1];
  const base: PerkState = { status: 'open', by: perk.until ?? null, next: null, left: perk.value_cents, soon: false, count };

  if (perk.kind === 'switch' && last) {
    const ran = addDays(addMonths(last.date, perk.lasts ?? 12), -1);
    const end = perk.lasts_to && perk.lasts_to > ran ? perk.lasts_to : ran;
    const days = diffDays(today, end);
    return { ...base, by: null, next: end, status: days < 0 ? 'gone' : days <= ENDING_DAYS ? 'ending' : 'on', soon: days >= 0 && days <= ENDING_DAYS };
  }
  if (perk.until && today > perk.until) return { ...base, status: 'gone', left: 0 };

  if (perk.needs) {
    const needed = card.facts.perks.find((p) => p.id === perk.needs)!;
    const s = perkState(card, needed, today).status;
    if (s !== 'on' && s !== 'ending') return { ...base, status: 'locked' };
  }

  let from = '';
  let end: ISODate | null = perk.until ?? null;
  let next: ISODate | null = null;
  if (perk.every === 'month') {
    from = startOfMonth(today);
    end = endOfMonth(today);
    next = addDays(end, 1);
  } else if (perk.every === 'year') {
    const y = cardYear(card, today);
    // Without the opening month there is no reset date, so anything used so far counts as this year's.
    if (y) {
      from = y.from;
      next = y.next;
      end = addDays(y.next, -1);
    }
  } else if (perk.every === '4years' && last && addMonths(last.date, 48) > today) {
    return { ...base, status: 'used', next: addMonths(last.date, 48), left: 0 };
  }
  if (perk.every === 'month' || perk.every === 'year') {
    const got = uses.filter((u) => u.date >= from).reduce((a, u) => a + u.amount_cents, 0);
    const left = Math.max(0, perk.value_cents - got);
    if (left === 0) return { ...base, status: 'used', by: end, next, left };
    return { ...base, by: end, next, left, soon: end !== null && diffDays(today, end) < perk.soon };
  }
  return { ...base, soon: end !== null && diffDays(today, end) < perk.soon };
}

export interface PerkItem {
  card: Held;
  perk: Perk;
  state: PerkState;
}

/** Robinhood's DashPass renews at a price and Sapphire's doesn't, so with both cards only Sapphire's is offered. */
export const skipsDashPass = (card: Held, cards: Held[]) => card.info.kind === 'rhg' && cards.some((c) => c.info.kind === 'csp') && !card.info.uses.some((u) => u.perk === 'dashpass6');

export const perksOf = (card: Held, cards: Held[], today: ISODate): PerkItem[] =>
  card.facts.perks
    .filter((p) => !(p.id === 'dashpass6' && skipsDashPass(card, cards)))
    .map((perk) => ({ card, perk, state: perkState(card, perk, today) }))
    .filter((i) => i.state.status !== 'gone');

/** Perks still waiting to be used, the ones about to run out first. */
export function perksLeft(cards: Held[], today: ISODate): PerkItem[] {
  const when = (i: PerkItem) => i.state.by ?? i.state.next ?? '9999';
  return cards
    .flatMap((c) => perksOf(c, cards, today))
    .filter((i) => i.state.status === 'open' || i.state.status === 'ending')
    .sort((a, b) => Number(b.state.soon) - Number(a.state.soon) || when(a).localeCompare(when(b)));
}

/* ---------- bills on the wrong card ---------- */
export interface BillMove {
  bill: Bill;
  to: Held;
  gain: Cents;
}

const PER_YEAR: Record<Bill['freq'], number> = { weekly: 52, monthly: 12, yearly: 1 };

/** Bills that would earn more on another card, with what that adds up to in a year. Rent, loans and taxes are left alone. */
export function billMoves(bills: Bill[], cards: Held[], today: ISODate): BillMove[] {
  return liveBills(bills)
    .flatMap((bill) => {
      const buy = buyKind(bill.name, null, 'bill');
      const to = topCard(cards, buy, today);
      if (!to) return [];
      const now = cards.find((c) => c.account.id === bill.account_id);
      const more = rateOn(to, buy, today) - (now ? rateOn(now, buy, today) : 0);
      return more > 0 ? [{ bill, to, gain: earns(bill.amount_cents * PER_YEAR[bill.freq], more) }] : [];
    })
    .sort((a, b) => b.gain - a.gain);
}

/* ---------- the "Which card?" table ---------- */
export interface GuideRow {
  icon: IconName | 'globe';
  label: string;
  rate: string;
  note?: string;
}
export interface GuideGroup {
  card: Held;
  rows: GuideRow[];
}

/** Counts the fee when the opening month isn't known: expecting one that never comes is the cheaper mistake. */
export const foreignFee = (card: Held): number => (card.facts.foreign.from && card.info.opened && card.info.opened < card.facts.foreign.from ? 0 : card.facts.foreign.bp);

/** Grouped by the card to use. A card that pays the same on everything gets one "Everything else" line. */
export function cardGuide(cards: Held[], today: ISODate): GuideGroup[] {
  const rest = topCard(cards, 'other', today);
  if (!rest) return [];
  const groups = new Map<string, GuideGroup>();
  const add = (card: Held, row: GuideRow) => {
    const g = groups.get(card.account.id) ?? { card, rows: [] };
    g.rows.push(row);
    groups.set(card.account.id, g);
  };
  const portal = cards.some((c) => c.facts.rates.portal);
  const lyft = cards.some((c) => rateOn(c, 'lyft', today) === c.facts.rates.portal?.bp);
  const kinds: { buy: Buy; icon: GuideRow['icon']; label: string; note?: string }[] = [
    { buy: 'dining', icon: 'cup', label: 'Restaurants and takeout' },
    { buy: 'gas', icon: 'car', label: 'Gas and EV charging' },
    { buy: 'streaming', icon: 'tv', label: 'Streaming' },
    { buy: 'grocnet', icon: 'basket', label: 'Groceries ordered online', note: 'not Target, Walmart or Costco' },
    ...(portal ? [{ buy: 'portal' as const, icon: 'plane' as const, label: lyft ? 'Lyft, or trips on Chase Travel' : 'Trips on Chase Travel' }] : []),
  ];
  for (const k of kinds) {
    const card = topCard(cards, k.buy, today)!;
    const bp = rateOn(card, k.buy, today);
    if (card === rest && bp === card.facts.base) continue;
    add(card, { icon: k.icon, label: k.label, note: k.note, rate: rateText(card.facts, bp) });
  }
  // Foreign fees are only known for the cards in cardFacts.ts.
  const known = cards.filter((c) => c.info.kind !== 'custom');
  if (known.length) {
    const card = ranked(known, (c) => c.facts.base - foreignFee(c))[0];
    const costly = known.filter((c) => c !== card && foreignFee(c) > 0);
    const fee = foreignFee(card);
    add(card, {
      icon: 'globe', label: 'Anything abroad', rate: fee ? `${fee / 100}% fee` : 'no fee',
      note: costly.length ? `${costly.map((c) => c.facts.short).join(' and ')} ${costly.some((c) => c.facts.foreign.from && !c.info.opened) ? 'may add' : 'adds'} ${foreignFee(costly[0]) / 100}%` : undefined,
    });
  }
  const alone = groups.size === 0 || (groups.size === 1 && groups.has(rest.account.id) && groups.get(rest.account.id)!.rows.every((r) => r.icon === 'globe'));
  const row: GuideRow = { icon: 'bag', label: alone ? 'Everything' : 'Everything else', rate: rateText(rest.facts, rest.facts.base), note: alone ? undefined : 'in-store groceries, Amazon, clothes…' };
  const own = groups.get(rest.account.id);
  groups.delete(rest.account.id);
  return [...groups.values(), { card: rest, rows: alone ? [row, ...(own?.rows ?? [])] : [...(own?.rows ?? []), row] }];
}

