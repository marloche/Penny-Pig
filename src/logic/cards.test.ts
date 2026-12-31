import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from './backup';
import { CARD_FACTS, CARDS_CHECKED_ON } from './cardFacts';
import {
  addTally, bestCard, billMoves, bonusState, buyKind, cardGuide, cardYear, catMap, countsFrom, earns, feeQuestion, firstMonth, foreignFee, heldCards, net, perkState, perksLeft, perksOf,
  rateOn, rateText, shownTallies, tally, topCard, yearTally, type Held, startingCards,
} from './cards';
import { makeAccount, makeCategories } from './defaults';
import { buildDemo } from './demo';
import { SOLO, type Account, type Bill, type CardInfo, type PerkUse, type StarterKey, type Tx } from './types';

let n = 0;
const id = () => `id${++n}`;
const categories = makeCategories(SOLO, id);
const cats = catMap(categories);
const cat = (s: StarterKey) => categories.find((c) => c.starter === s)!;

const account = (aid: string, card: Partial<CardInfo> & Pick<CardInfo, 'kind'>, order = 0): Account => ({
  id: aid, workspace_id: SOLO, name: aid, kind: 'credit', opening_cents: 0, order, card: { opened: '2025-03', since: '2000-01', uses: [], ...card },
});
const hold = (...accounts: Account[]): Held[] => heldCards(accounts);
const CSP = account('csp', { kind: 'csp' }, 1);
const RHG = account('rhg', { kind: 'rhg', opened: '2026-08' }, 0);
const [rhg, csp] = hold(RHG, CSP);
const both = [rhg, csp];
const use = (perk: string, date: string, amount_cents = 0): PerkUse => ({ perk, date, amount_cents });
const buy = (aid: string, date: string, merchant: string, cents: number, starter: StarterKey | null = null, kind: Tx['kind'] = 'spend'): Tx => ({
  id: id(), workspace_id: SOLO, date, amount_cents: -cents, merchant, category_id: starter && cat(starter).id, account_id: aid, kind, created_at: 0,
});
const TODAY = '2026-12-30';
const perk = (card: Held, pid: string) => card.facts.perks.find((p) => p.id === pid)!;

describe('what kind of purchase', () => {
  it.each<[string, StarterKey | null, Tx['kind'], string]>([
    ['Chipotle', 'dine', 'spend', 'dining'],
    ['Shell', 'trans', 'spend', 'gas'],
    ['Gas', null, 'bill', 'other'], // a gas bill is a utility
    ['Netflix', 'fun', 'spend', 'streaming'],
    ['Netflix', null, 'bill', 'streaming'],
    ['Disney+', null, 'bill', 'streaming'],
    ['Disney World', 'fun', 'spend', 'other'],
    ['Pandora', 'shop', 'spend', 'other'], // jewellery
    ["Trader Joe's", 'groc', 'spend', 'other'],
    ['Instacart', 'groc', 'spend', 'grocnet'],
    ['Lyft', 'trans', 'spend', 'lyft'],
    ['Uber', 'trans', 'spend', 'travel'],
    ['Uber Eats', 'dine', 'spend', 'dining'],
    ['Airbnb', 'fun', 'spend', 'homes'],
    ['Chase Travel Hotel', 'fun', 'spend', 'portal'],
    ['Marriott', 'fun', 'spend', 'trip'],
    ['Rent', null, 'bill', 'none'],
    ['Venmo', 'fun', 'spend', 'none'],
    ['Amazon', 'shop', 'spend', 'other'],
    ['', 'dine', 'spend', 'dining'],
  ])('%s in %s (%s) -> %s', (merchant, starter, kind, want) => expect(buyKind(merchant, starter && cat(starter), kind)).toBe(want));

  it('falls back to the name of a category you made yourself', () => {
    const own = { ...cat('fun'), starter: undefined };
    expect(buyKind('Wawa', { ...own, name: 'Gas' })).toBe('gas');
    expect(buyKind('Nonna', { ...own, name: 'Restaurants' })).toBe('dining');
  });
});

describe('which card', () => {
  const pick = (kind: Parameters<typeof rateOn>[1], today = TODAY) => bestCard(both, kind, [], cats, today)?.card.account.id ?? null;
  it('uses Sapphire where it ties or beats 3%, and Robinhood everywhere else', () => {
    for (const k of ['dining', 'gas', 'streaming', 'grocnet', 'homes', 'lyft', 'portal'] as const) expect(pick(k)).toBe('csp');
    for (const k of ['other', 'travel', 'trip'] as const) expect(pick(k)).toBe('rhg');
    expect(pick('none')).toBeNull();
  });
  it('drops Lyft to 2x after the offer ends', () => {
    expect(pick('lyft', '2027-09-30')).toBe('csp');
    expect(pick('lyft', '2027-10-01')).toBe('rhg');
    expect(rateOn(csp, 'lyft', '2027-10-01')).toBe(200);
  });
  it('works with one card, a card of your own, or none', () => {
    const [own] = hold(account('own', { kind: 'custom', rate_bp: 150, fee_cents: 0 }));
    expect(bestCard([csp, own], 'other', [], cats, TODAY)?.card).toBe(own);
    expect(bestCard([csp, own], 'dining', [], cats, TODAY)?.card).toBe(csp);
    expect(rateText(own.facts, 150)).toBe('1.5%');
    expect(topCard([], 'dining', TODAY)).toBeNull();
    expect(topCard(hold(account('zero', { kind: 'custom', rate_bp: 0, fee_cents: 0 })), 'other', TODAY)).toBeNull();
  });
  it('$14 at Chipotle is 42 points', () => expect(earns(1_400, 300)).toBe(42));
  it('ignores archived accounts and plain ones', () => {
    expect(heldCards([{ ...CSP, archived: true }, { ...RHG, card: undefined }])).toEqual([]);
  });
});

describe('welcome bonus', () => {
  const bonus = { spend_cents: 100_000, by: '2026-03-31', worth_cents: 75_000 };
  const [fresh] = hold(account('new', { kind: 'csp', opened: '2026-01', bonus }));
  it('leads for every purchase until it is met, then steps aside', () => {
    const before = [buy('new', '2026-01-10', 'Ikea', 60_000, 'shop')];
    expect(bonusState(fresh, before, cats, '2026-02-01')).toMatchObject({ spent: 60_000, left: 40_000, met: null, open: true });
    expect(bestCard([rhg, fresh], 'other', before, cats, '2026-02-01')).toMatchObject({ card: fresh, bonus: { left: 40_000 } });
    const after = [...before, buy('new', '2026-02-02', 'Ikea', 40_000, 'shop')];
    expect(bonusState(fresh, after, cats, '2026-02-03')).toMatchObject({ met: '2026-02-02', open: false, left: 0 });
    expect(bestCard([rhg, fresh], 'other', after, cats, '2026-02-03')?.card).toBe(rhg);
  });
  it('ignores late spending, rent, and spending before the card was opened; refunds count against it', () => {
    const txs = [
      buy('new', '2025-12-31', 'Ikea', 90_000, 'shop'), buy('new', '2026-01-05', 'Rent', 90_000, null, 'bill'),
      buy('new', '2026-01-06', 'Ikea', 50_000, 'shop'), buy('new', '2026-01-07', 'Ikea', -20_000, 'shop'), buy('new', '2026-04-01', 'Ikea', 90_000, 'shop'),
    ];
    expect(bonusState(fresh, txs, cats, '2026-05-01')).toEqual({ spent: 30_000, left: 70_000, met: null, open: false });
  });
  it('pays once, in the year it was met', () => {
    const txs = [buy('new', '2026-02-02', 'Ikea', 100_000, 'shop')];
    expect(yearTally(fresh, txs, cats, 2026, '2026-06-01')).toEqual({ rewards: 1_000 + 75_000, perks: 0, fees: 9_500 });
    expect(yearTally(fresh, txs, cats, 2027, '2027-06-01').rewards).toBe(0);
  });
});

describe('the year', () => {
  it('adds up the sample year in the mockup', () => {
    const [r, c] = hold(RHG, account('csp', { kind: 'csp', uses: [use('hotel', '2026-05-02', 10_000), ...['06', '08', '09', '11'].map((m) => use('doordash', `2026-${m}-10`, 1_000))] }, 1));
    const txs = [
      buy('csp', '2026-04-01', 'Chipotle', 72_000, 'dine'), buy('csp', '2026-04-02', 'Netflix', 19_200, null, 'bill'), buy('csp', '2026-04-03', 'Shell', 48_000, 'trans'),
      buy('rhg', '2026-09-01', 'Publix', 318_000, 'groc'), buy('rhg', '2026-09-02', 'Amazon', 126_000, 'shop'),
    ];
    const t = [c, r].map((x) => yearTally(x, txs, cats, 2026, TODAY));
    expect(t[0]).toEqual({ rewards: 4_176, perks: 14_000, fees: 9_500 });
    expect(t[1]).toEqual({ rewards: 13_320, perks: 0, fees: 5_000 });
    const shown = shownTallies(t);
    expect(shown.map(net)).toEqual([8_600, 8_300]);
    expect(net(shown.reduce(addTally))).toBe(16_900);
  });
  it('counts the fee from the month it lands, each year', () => {
    const fee = (year: number, today: string) => yearTally(csp, [], cats, year, today).fees;
    expect(fee(2025, '2025-02-28')).toBe(0);
    expect(fee(2025, '2025-03-01')).toBe(9_500);
    expect(fee(2026, '2026-02-28')).toBe(0);
    expect(fee(2026, TODAY)).toBe(9_500);
    expect(fee(2025, TODAY)).toBe(9_500);
  });
  it('starts counting when the card is added, so fees from before that never show as a loss', () => {
    const [late] = hold(account('csp', { kind: 'csp', since: '2026-12' }));
    const txs = [buy('csp', '2026-04-01', 'Chipotle', 72_000, 'dine'), buy('csp', '2026-12-05', 'Chipotle', 10_000, 'dine')];
    expect(countsFrom(late)).toBe('2026-12-01');
    expect(countsFrom(csp)).toBeNull();
    expect(yearTally(late, txs, cats, 2025, TODAY)).toEqual({ rewards: 0, perks: 0, fees: 0 });
    expect(yearTally(late, txs, cats, 2026, TODAY)).toEqual({ rewards: 300, perks: 0, fees: 0 });
    expect(yearTally(late, txs, cats, 2027, '2027-03-01').fees).toBe(9_500);
    const [fresh] = hold(account('csp', { kind: 'csp', opened: '2026-12', since: '2026-12' }));
    expect(yearTally(fresh, [], cats, 2026, TODAY).fees).toBe(9_500);
    expect(firstMonth(txs, 'csp', TODAY)).toBe('2026-04');
    expect(firstMonth(txs, 'other', TODAY)).toBe('2026-12');
  });
  it('gives refunds back, and pays nothing on rent, income or jars', () => {
    const txs = [
      buy('rhg', '2026-09-01', 'Amazon', 10_000, 'shop'), buy('rhg', '2026-09-02', 'Amazon', -4_000, 'shop'), buy('rhg', '2026-09-03', 'Rent', 65_000, null, 'bill'),
      buy('rhg', '2026-09-04', 'Paycheck', -90_000, 'income', 'income'), buy('rhg', '2026-09-05', 'To Trip', 5_000, null, 'jar'), buy('rhg', '2026-07-31', 'Amazon', 10_000, 'shop'),
    ];
    expect(yearTally(rhg, txs, cats, 2026, TODAY).rewards).toBe(180);
  });
  it('gives no points on the part of a Chase Travel stay the hotel credit paid for', () => {
    const [c] = hold(account('csp', { kind: 'csp', uses: [use('hotel', '2026-05-02', 10_000)] }));
    expect(yearTally(c, [buy('csp', '2026-05-01', 'Chase Travel', 25_000, 'fun')], cats, 2026, TODAY)).toEqual({ rewards: 750, perks: 10_000, fees: 9_500 });
  });
  it('shows exact cents until rewards reach $100', () => {
    const small = [{ rewards: 42, perks: 7_675, fees: 0 }];
    expect(shownTallies(small)).toEqual(small);
    expect(shownTallies([{ rewards: 10_099, perks: 7_675, fees: 1_050 }])).toEqual([{ rewards: 10_000, perks: 7_600, fees: 1_100 }]);
  });
});

describe('perks', () => {
  const state = (uses: PerkUse[], pid: string, today: string) => {
    const [c] = hold(account('csp', { kind: 'csp', uses }));
    return perkState(c, perk(c, pid), today);
  };
  it('Apple TV: can be turned on through Dec 31, 2026, then runs a year', () => {
    expect(state([], 'appletv', TODAY)).toMatchObject({ status: 'open', by: '2026-12-31', soon: true });
    expect(state([], 'appletv', '2026-12-31').status).toBe('open');
    expect(state([], 'appletv', '2027-01-01').status).toBe('gone');
    const on = [use('appletv', TODAY)];
    expect(state(on, 'appletv', '2027-06-01')).toMatchObject({ status: 'on', next: '2027-12-29' });
    expect(state(on, 'appletv', '2027-12-20')).toMatchObject({ status: 'ending', soon: true });
    expect(state(on, 'appletv', '2027-12-30').status).toBe('gone');
  });
  it('DoorDash: needs DashPass, comes back each month, and is urgent in the last week', () => {
    expect(state([], 'doordash', TODAY).status).toBe('locked');
    const on = use('dashpass', '2026-08-01');
    expect(state([on], 'doordash', '2026-12-10')).toMatchObject({ status: 'open', by: '2026-12-31', soon: false });
    expect(state([on], 'doordash', '2026-12-25')).toMatchObject({ status: 'open', soon: true });
    const used = [on, use('doordash', '2026-11-02', 1_000), use('doordash', '2026-12-02', 1_000)];
    expect(state(used, 'doordash', TODAY)).toMatchObject({ status: 'used', next: '2027-01-01', count: 2 });
    expect(state(used, 'doordash', '2027-01-01')).toMatchObject({ status: 'open', by: '2027-01-31', count: 0 });
  });
  it('DashPass: runs to the end of 2029, or 12 months if that is later', () => {
    expect(state([use('dashpass', '2026-08-01')], 'dashpass', TODAY)).toMatchObject({ status: 'on', next: '2029-12-31' });
    expect(state([use('dashpass', '2029-12-01')], 'dashpass', '2029-12-31')).toMatchObject({ status: 'on', next: '2030-11-30' });
  });
  it('hotel credit: turns over in the opening month, and keeps what is left of it', () => {
    expect(state([], 'hotel', TODAY)).toMatchObject({ status: 'open', by: '2027-02-28', left: 10_000, soon: false });
    expect(state([], 'hotel', '2027-02-01').soon).toBe(true);
    expect(state([use('hotel', '2026-05-01', 6_000)], 'hotel', TODAY)).toMatchObject({ status: 'open', left: 4_000 });
    expect(state([use('hotel', '2026-05-01', 10_000)], 'hotel', TODAY)).toMatchObject({ status: 'used', next: '2027-03-01' });
    expect(state([use('hotel', '2026-02-20', 10_000)], 'hotel', TODAY).status).toBe('open');
  });
  it('PreCheck: once every 4 years, never urgent', () => {
    expect(state([], 'precheck', TODAY)).toMatchObject({ status: 'open', by: null, soon: false });
    expect(state([use('precheck', '2026-05-01', 7_675)], 'precheck', TODAY)).toMatchObject({ status: 'used', next: '2030-05-01' });
    expect(state([use('precheck', '2026-05-01', 7_675)], 'precheck', '2030-05-01').status).toBe('open');
  });
  it('puts what runs out first on top', () => {
    const [c] = hold(account('csp', { kind: 'csp', uses: [use('dashpass', '2026-08-01'), use('hotel', '2026-05-01', 10_000)] }));
    expect(perksLeft([c], TODAY).map((i) => i.perk.id)).toEqual(['appletv', 'doordash', 'precheck']);
  });
  it("offers Robinhood's DashPass only without a Sapphire, and warns before it renews", () => {
    expect(perksOf(rhg, both, TODAY)).toEqual([]);
    expect(perksOf(rhg, [rhg], TODAY).map((i) => i.perk.id)).toEqual(['dashpass6']);
    const [on] = hold(account('rhg', { kind: 'rhg', uses: [use('dashpass6', '2026-07-01')] }));
    expect(perksOf(on, [on, csp], '2026-12-20')[0].state).toMatchObject({ status: 'ending', next: '2026-12-31', soon: true });
  });
});

describe('card year and fee', () => {
  it('turns over on the 1st of the opening month', () => {
    expect(cardYear(csp, '2026-02-28')).toEqual({ from: '2025-03-01', next: '2026-03-01' });
    expect(cardYear(csp, '2026-03-01')).toEqual({ from: '2026-03-01', next: '2027-03-01' });
  });
  it('asks about the fee from a month before, until you say keep', () => {
    expect(feeQuestion(csp, '2027-01-31')).toBeNull();
    expect(feeQuestion(csp, '2027-02-01')).toEqual({ month: '2027-03-01', from: '2026-03-01' });
    const [kept] = hold(account('csp', { kind: 'csp', kept: '2027-03' }));
    expect(feeQuestion(kept, '2027-02-01')).toBeNull();
    expect(feeQuestion(kept, '2028-02-01')).not.toBeNull();
    expect(feeQuestion(hold(account('free', { kind: 'custom', rate_bp: 200, fee_cents: 0 }))[0], '2027-02-01')).toBeNull();
  });
});

describe('starting cards', () => {
  const plain = (aid: string, name: string, kind: Account['kind']) => makeAccount(SOLO, aid, name, kind, 0, 0);
  it('adds both, with no opening month and counting from now', () => {
    const added = startingCards([plain('chk', 'Checking', 'checking')], [], TODAY, id);
    expect(added.map((a) => [a.name, a.kind, a.order, a.card])).toEqual([
      ['Sapphire', 'credit', 1, { kind: 'csp', opened: null, since: '2026-12', uses: [] }],
      ['Robinhood', 'credit', 2, { kind: 'rhg', opened: null, since: '2026-12', uses: [] }],
    ]);
  });
  it('skips a card that is already there', () => {
    expect(startingCards([CSP], [], TODAY, id).map((a) => a.card!.kind)).toEqual(['rhg']);
    expect(startingCards([CSP, RHG], [], TODAY, id)).toEqual([]);
  });
  it('uses a credit account with the same name, and counts from its first purchase', () => {
    const txs = [buy('old', '2026-10-04', 'Chipotle', 1_000, 'dine')];
    const [first] = startingCards([plain('old', 'Chase Sapphire', 'credit'), plain('rh', 'Robinhood', 'savings')], txs, TODAY, id);
    expect([first.id, first.name, first.card!.since]).toEqual(['old', 'Chase Sapphire', '2026-10']);
    expect(startingCards([plain('rh', 'Robinhood', 'savings')], [], TODAY, id)[1].id).not.toBe('rh');
  });
});

describe('a card with no opening month yet', () => {
  const uses = [use('hotel', '2026-12-10', 4_000)];
  const [c, r] = hold(account('csp', { kind: 'csp', opened: null, since: '2026-12', uses }), account('rhg', { kind: 'rhg', opened: null, since: '2026-12' }, 1));
  it('counts rewards and perks but no fee, and never asks about the fee', () => {
    const txs = [buy('csp', '2026-11-05', 'Chipotle', 9_000, 'dine'), buy('csp', '2026-12-05', 'Chipotle', 10_000, 'dine')];
    expect(yearTally(c, txs, cats, 2026, TODAY)).toEqual({ rewards: 300, perks: 4_000, fees: 0 });
    expect(cardYear(c, TODAY)).toBeNull();
    expect(feeQuestion(c, TODAY)).toBeNull();
  });
  it('keeps yearly perks usable without a reset date, and monthly ones as normal', () => {
    expect(perkState(c, perk(c, 'hotel'), TODAY)).toMatchObject({ status: 'open', by: null, next: null, left: 6_000, soon: false });
    expect(perkState(c, perk(c, 'appletv'), TODAY)).toMatchObject({ status: 'open', soon: true });
    expect(perksLeft([c, r], TODAY).map((i) => i.perk.id)).toContain('hotel');
  });
  it('still picks a card, and only says Robinhood may charge abroad', () => {
    expect(bestCard([c, r], 'dining', [], cats, TODAY)!.card).toBe(c);
    expect(bestCard([c, r], 'other', [], cats, TODAY)!.card).toBe(r);
    const abroad = cardGuide([c, r], TODAY).flatMap((g) => g.rows).find((x) => x.icon === 'globe')!;
    expect([abroad.rate, abroad.note]).toEqual(['no fee', 'Robinhood may add 3%']);
  });
  it('gets its fee back once the month is known', () => {
    const [known] = hold({ ...c.account, card: { ...c.info, opened: '2025-03' } });
    expect(feeQuestion(known, '2027-02-10')?.month).toBe('2027-03-01');
    expect(yearTally(known, [], cats, 2027, '2027-03-02').fees).toBe(9_500);
  });
  it('survives a backup', () => {
    const data = { ...buildDemo(TODAY, id, 0) };
    data.accounts = [c.account];
    data.settings = { ...data.settings, cards_added: true };
    const back = parseBackup(JSON.stringify(makeBackup(data, new Date(0))));
    expect(back.ok && back.data.accounts).toEqual([c.account]);
    expect(back.ok && back.data.settings.cards_added).toBe(true);
  });
});

describe('bills', () => {
  const bill = (name: string, cents: number, account_id: string | null, freq: Bill['freq'] = 'monthly'): Bill => ({
    id: id(), workspace_id: SOLO, name, amount_cents: cents, icon: 'bolt', color: 'blue', next_due: '2027-01-05', due_day: 5, freq, account_id, order: 0,
  });
  it('finds bills that would earn more elsewhere, biggest first, and leaves rent alone', () => {
    const moves = billMoves([bill('Streaming', 1_199, 'checking'), bill('Phone', 4_500, 'checking'), bill('Rent', 65_000, 'checking'), bill('Gym', 2_499, 'rhg'), bill('Phone 2', 4_500, 'csp')], both, TODAY);
    expect(moves.map((m) => [m.bill.name, m.to.account.id, m.gain])).toEqual([['Phone', 'rhg', 1_620], ['Phone 2', 'rhg', 1_080], ['Streaming', 'csp', 431]]);
  });
  it('is empty without cards', () => expect(billMoves([bill('Phone', 4_500, null)], [], TODAY)).toEqual([]));
});

describe('the "Which card?" table', () => {
  const lines = (cards: Held[], today = TODAY) => cardGuide(cards, today).map((g) => [g.card.facts.short, ...g.rows.map((r) => `${r.label}: ${r.rate}`)]);
  it('matches the mockup with both cards', () => {
    expect(lines(both)).toEqual([
      ['Sapphire', 'Restaurants and takeout: 3x', 'Gas and EV charging: 3x', 'Streaming: 3x', 'Groceries ordered online: 3x', 'Lyft, or trips on Chase Travel: 5x', 'Anything abroad: no fee'],
      ['Robinhood', 'Everything else: 3%'],
    ]);
    expect(cardGuide(both, TODAY)[0].rows[5].note).toBe('Robinhood adds 3%');
    expect(lines(both, '2027-10-01')[0]).toContain('Trips on Chase Travel: 5x');
  });
  it('folds a flat card into one line', () => {
    expect(lines([rhg])).toEqual([['Robinhood', 'Everything: 3%', 'Anything abroad: 3% fee']]);
    expect(lines([csp])[0].at(-1)).toBe('Everything else: 1x');
    expect(lines(hold(account('Mine', { kind: 'custom', rate_bp: 200, fee_cents: 0 })))).toEqual([['Mine', 'Everything: 2%']]);
    expect(lines([])).toEqual([]);
  });
  it("knows Robinhood's fee abroad depends on when it was opened", () => {
    const [old] = hold(account('rhg', { kind: 'rhg', opened: '2026-06' }));
    expect([foreignFee(old), foreignFee(rhg), foreignFee(csp)]).toEqual([0, 300, 0]);
    expect(lines([old, csp]).at(-1)).toEqual(['Robinhood', 'Anything abroad: no fee', 'Everything else: 3%']);
  });
});

describe('card facts', () => {
  it('are backed by a source and point at real perks', () => {
    expect(CARDS_CHECKED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const c of Object.values(CARD_FACTS)) {
      expect(c.proof.length).toBeGreaterThan(0);
      expect(new Set(c.perks.map((p) => p.id)).size).toBe(c.perks.length);
      for (const p of c.perks) if (p.needs) expect(c.perks.some((x) => x.id === p.needs)).toBe(true);
    }
  });
});

describe('storage', () => {
  const demo = buildDemo(TODAY, id, 1_000);
  const read = (card: unknown) => {
    const b = JSON.parse(JSON.stringify(makeBackup(demo, new Date(0))));
    b.data.accounts[0].card = card;
    return parseBackup(JSON.stringify(b));
  };
  it('the demo shows both cards at work', () => {
    const cards = heldCards(demo.accounts);
    expect(cards.map((c) => c.info.kind)).toEqual(['csp', 'rhg']);
    expect(tally(cards[0], demo.transactions, catMap(demo.categories), '2026-01-01', TODAY)).toMatchObject({ perks: 13_000, fees: 9_500 });
    expect(billMoves(demo.bills, cards, TODAY).map((m) => m.bill.name)).toEqual(['Car Insurance', 'Phone', 'Gym', 'Streaming']);
  });
  it('backs cards up and brings them back', () => {
    const settings = { ...demo.settings, show_cards: false, pick_card: false, cards_once: ['autopay'] };
    const parsed = parseBackup(JSON.stringify(makeBackup({ ...demo, settings }, new Date(0))));
    expect(parsed.ok && parsed.data.accounts).toEqual(demo.accounts);
    expect(parsed.ok && parsed.data.settings).toEqual(settings);
  });
  it('reads backups from before cards, and refuses broken ones', () => {
    expect(read(undefined).ok).toBe(true);
    const good = { kind: 'custom', opened: '2026-02', since: '2026-02', uses: [], rate_bp: 150, fee_cents: 0 };
    expect(read(good).ok).toBe(true);
    for (const bad of [null, { ...good, kind: 'amex' }, { ...good, opened: '2026-13' }, { ...good, since: undefined }, { ...good, rate_bp: 1.5 }, { ...good, uses: [{ perk: 'x', date: 'soon', amount_cents: 0 }] }, { ...good, bonus: { spend_cents: 5 } }])
      expect(read(bad)).toEqual({ ok: false, error: 'accounts[0].card is not valid.' });
  });
});
