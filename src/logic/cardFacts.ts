// What each known credit card pays, costs and comes with. Facts only; the math is in cards.ts.
// Card rules change without much notice, so every fact here is backed by `proof`: wording the issuer's page must
// still contain. `npm run check-cards` fetches the pages and checks it. Run it every three months, fix what changed,
// then update CARDS_CHECKED_ON. After STALE_DAYS the app itself says the rules may be old.
// Only type imports here, so Node can load this file straight from scripts/check-cards.mjs.
import type { Cents, ColorName, IconName, ISODate } from './types';

export const CARDS_CHECKED_ON: ISODate = '2026-12-30';
export const STALE_DAYS = 120;

/** Kinds of purchase a card can treat differently. 'trip' is a flight or hotel; 'none' never earns (rent, taxes, sending cash). */
export type Buy = 'dining' | 'gas' | 'streaming' | 'grocnet' | 'homes' | 'lyft' | 'portal' | 'trip' | 'travel' | 'other' | 'none';

/** Rates are in basis points of the purchase: 300 = 3% or 3 points per $1. A point counts as 1 cent. */
export interface Rate {
  bp: number;
  /** Last day of a limited-time rate, and what it falls back to. */
  until?: ISODate;
  then?: number;
}

export interface Perk {
  id: string;
  name: string;
  icon: IconName;
  color: ColorName;
  /** credit = money back each period. switch = turned on once, then it runs by itself. */
  kind: 'credit' | 'switch';
  /** 'year' runs from the month the card was opened, not from January. */
  every: 'month' | 'year' | '4years' | 'once';
  /** Most it can pay per period. Switches count as 0: they only save money if you'd have paid for them. */
  value_cents: Cents;
  /** Always the full amount, so one tap logs it. Otherwise Penny asks how much came back. */
  fixed?: boolean;
  /** Last day the offer can be used or turned on. */
  until?: ISODate;
  /** How long a switch runs, in months, and the date it runs to if that is later. */
  lasts?: number;
  lasts_to?: ISODate;
  /** What it costs once the free time is over, if it renews by itself. */
  renews?: string;
  /** Another perk on the same card that has to be on first. */
  needs?: string;
  /** Days before its deadline that it moves to the top and onto Home. */
  soon: number;
  /** A few words for the row. */
  line: string;
  /** How to use it, for the sheet. */
  how: string;
  /** Purchases of this kind earn nothing up to the credited amount. */
  unpaid?: Buy;
}

export interface CardFacts {
  name: string;
  short: string;
  issuer: string;
  color: ColorName;
  unit: 'points' | 'cash';
  fee_cents: Cents;
  /** What the yearly fee is for, when it isn't the card itself. */
  fee_for?: string;
  /** Pays this on anything without its own rate. */
  base: number;
  rates: Partial<Record<Buy, Rate>>;
  /** Fee on purchases abroad. `from`: only for cards opened in that month or later. */
  foreign: { bp: number; from?: string };
  /** Lowest interest rate new cardholders get, when the issuer publishes one. */
  apr?: string;
  perks: Perk[];
  site: string;
  url: string;
  proof: { url: string; says: string[] }[];
}

export type KnownCard = 'csp' | 'rhg';

export const CARD_FACTS: Record<KnownCard, CardFacts> = {
  csp: {
    name: 'Sapphire Preferred',
    short: 'Sapphire',
    issuer: 'Chase',
    color: 'blue',
    unit: 'points',
    fee_cents: 9_500,
    base: 100,
    rates: {
      dining: { bp: 300 },
      gas: { bp: 300 },
      streaming: { bp: 300 },
      grocnet: { bp: 300 },
      homes: { bp: 300 },
      lyft: { bp: 500, until: '2027-09-30', then: 200 },
      portal: { bp: 500 },
      trip: { bp: 200 },
      travel: { bp: 200 },
    },
    foreign: { bp: 0 },
    apr: '19.49%',
    perks: [
      {
        id: 'appletv', name: 'Apple TV, free for a year', icon: 'tv', color: 'pink', kind: 'switch', every: 'once', value_cents: 0,
        until: '2026-12-31', lasts: 12, soon: 60, line: 'Free for a year',
        how: 'In the Chase app, open Benefits & Rewards and link your Apple ID. Read the terms there for what happens when the free year ends.',
      },
      {
        id: 'doordash', name: '$10 off a DoorDash shop', icon: 'basket', color: 'orange', kind: 'credit', every: 'month', value_cents: 1_000, fixed: true,
        until: '2029-12-31', needs: 'dashpass', soon: 7, line: 'not for restaurants',
        how: 'Order from a grocery store or shop, not a restaurant. Pay with this card and pick the discount at checkout. It works on one order, so anything left of the $10 is lost.',
      },
      {
        id: 'hotel', name: '$100 hotel credit', icon: 'home', color: 'blue', kind: 'credit', every: 'year', value_cents: 10_000,
        soon: 45, line: 'On Chase Travel', unpaid: 'portal',
        how: 'Book a prepaid hotel on Chase Travel with this card. The money comes back by itself, usually within 3 business days.',
      },
      {
        id: 'dashpass', name: 'DashPass', icon: 'car', color: 'red', kind: 'switch', every: 'once', value_cents: 0,
        until: '2029-12-31', lasts: 12, lasts_to: '2029-12-31', soon: 60, line: 'Free delivery',
        how: 'Add this card in the DoorDash app, then activate DashPass. Eligible orders have no delivery fee, and it unlocks $10 off one shop order a month.',
      },
      {
        id: 'precheck', name: '$120 for TSA PreCheck', icon: 'shield', color: 'mint', kind: 'credit', every: '4years', value_cents: 12_000,
        soon: 0, line: 'Once every 4 years',
        how: 'Pay for TSA PreCheck, Global Entry or NEXUS with this card. The first fee you pay comes back, up to $120.',
      },
    ],
    site: 'chase.com',
    url: 'https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred',
    proof: [
      {
        url: 'https://media.chase.com/news/Meet-the-New-Chase-Sapphire-Preferred',
        says: [
          '3x points on dining worldwide', '3x points on gas and ev charging', '3x points on top streaming services', '3x points on online grocery purchases',
          'vacation home purchases made directly through the following platforms: airbnb, vrbo', '5x points on all chase travel purchases', '2x points on all other travel worldwide',
          '1x points on all other purchases', 'every four years', 'complimentary apple tv when activated by december 31, 2026', 'benefits & rewards section',
          'does require a prepaid hotel booking through chase travel',
        ],
      },
      {
        url: 'https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred',
        says: [
          '$95 annual fee', 'no foreign transaction fees', '19.49', 'lyft mobile application through 09/30/2027', 'annual means the year beginning with your account open date',
          'the first $100 in chase travel hotel purchases will not earn rewards points', 'within 3 business days', 'one statement credit every four years (up to $120)',
          'from activation until december 31, 2029 or for 12 months, whichever is longer', 'on one qualifying non-restaurant order', 'the remaining value will be forfeited',
        ],
      },
    ],
  },
  rhg: {
    name: 'Robinhood Gold',
    short: 'Robinhood',
    issuer: 'Robinhood',
    color: 'gold',
    unit: 'cash',
    fee_cents: 5_000,
    fee_for: 'Gold',
    base: 300,
    rates: {},
    foreign: { bp: 300, from: '2026-07' },
    perks: [
      {
        id: 'dashpass6', name: 'DashPass for 6 months', icon: 'car', color: 'red', kind: 'switch', every: 'once', value_cents: 0,
        lasts: 6, renews: '$9.99 a month', soon: 0, line: 'Free delivery',
        how: 'Make this card the default in DoorDash, then claim it in the Robinhood app. It only works if you had no DashPass in the last 6 months. It renews at $9.99 a month, so cancel before it ends.',
      },
    ],
    site: 'robinhood.com',
    url: 'https://robinhood.com/us/en/support/articles/robinhood-gold-card-rewards/',
    proof: [
      {
        url: 'https://api.robinhood.com/creditcard/legal/reward-terms',
        says: [
          'an active annual robinhood gold membership is required to earn points', 'you will earn three (3) points for each dollar of eligible purchases',
          'robinhood travel portal, which are no longer eligible for extra points', 'rent/housing payments and taxes',
          'the value of points redeemed for statement credit is less than $.01 per point', 'robinhood financial brokerage account. if choosing to redeem in this way, the value of your points will be $.01 per point',
        ],
      },
      { url: 'https://robinhood.com/creditcard/', says: ['robinhood gold membership ($50/year)'] },
      {
        url: 'https://robinhood.com/us/en/support/articles/robinhood-gold-card-faq/',
        says: ['you will not be charged a foreign transaction fee if you opened your account before july 1, 2026', '3% foreign transaction fee'],
      },
      {
        url: 'https://robinhood.com/us/en/support/articles/robinhood-gold-card-doordash/',
        says: ['6 months of dashpass', 'automatically be charged the current monthly rate ($9.99/month)', "haven't had an active dashpass membership in the last 6 months"],
      },
    ],
  },
};
