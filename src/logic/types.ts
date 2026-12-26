// Shared data shapes. Money is always integer cents (USD). Dates are local calendar days, 'YYYY-MM-DD'.
import type { SetupDraft } from './setup';
import type { TipFor } from './taxTips';

export type Cents = number;
export type ISODate = string;

/** Every record belongs to a workspace. Only 'solo' exists for now; Family can be added later without migrating data. */
export const SOLO = 'solo';

export type IconName =
  | 'basket' | 'cup' | 'star' | 'car' | 'bag' | 'home' | 'phone' | 'gym' | 'tv' | 'shield'
  | 'bolt' | 'wifi' | 'heart' | 'gift' | 'book' | 'game' | 'paw' | 'music' | 'plane' | 'income' | 'jar' | 'tag';
export type ColorName = 'pink' | 'mint' | 'gold' | 'blue' | 'purple' | 'orange' | 'red';

export type AccountKind = 'checking' | 'savings' | 'cash' | 'credit';
export interface Account {
  id: string;
  workspace_id: string;
  name: string;
  kind: AccountKind;
  opening_cents: Cents;
  order: number;
  archived?: boolean;
}

/** Built-in categories carry a starter key so the starter merchant list can find them. */
export type StarterKey = 'groc' | 'dine' | 'fun' | 'trans' | 'shop' | 'income';
export interface Category {
  id: string;
  workspace_id: string;
  name: string;
  /** flex = counts toward safe-to-spend; income = money in. Bills are their own records, not categories. */
  kind: 'flex' | 'income';
  icon: IconName;
  color: ColorName;
  budget_cents: Cents;
  order: number;
  starter?: StarterKey;
  archived?: boolean;
}

/** spend/income use a category; bill and jar moves never count as spending. */
export type TxKind = 'spend' | 'income' | 'bill' | 'jar';
export interface Tx {
  id: string;
  workspace_id: string;
  date: ISODate;
  /** Signed: negative = money out of the account, positive = money in. */
  amount_cents: Cents;
  merchant: string;
  category_id: string | null;
  account_id: string | null;
  kind: TxKind;
  bill_id?: string;
  jar_id?: string;
  created_at: number;
}

export type Freq = 'weekly' | 'monthly' | 'yearly';
export interface Bill {
  id: string;
  workspace_id: string;
  name: string;
  amount_cents: Cents;
  icon: IconName;
  color: ColorName;
  next_due: ISODate;
  /** Day of month the bill is anchored to, so a bill on the 31st stays on the 31st when the month allows. */
  due_day: number;
  freq: Freq;
  account_id: string | null;
  order: number;
  archived?: boolean;
}

export interface Jar {
  id: string;
  workspace_id: string;
  name: string;
  goal_cents: Cents;
  color: ColorName;
  order: number;
  created_at: number;
  archived?: boolean;
}

/** A learned merchant -> category link. id = workspace + normalized merchant. */
export interface MerchantRule {
  id: string;
  workspace_id: string;
  key: string;
  category_id: string;
  updated_at: number;
}

export interface Settings {
  mode: 'system' | 'light' | 'dark';
  /** null = follow the phone's setting. */
  reduce_motion: boolean | null;
  sounds: boolean;
  default_account_id: string | null;
  setup_done: boolean;
  /** Answers so far, kept while setup is unfinished so closing the app loses nothing. */
  setup_draft: SetupDraft | null;
  /** What Penny calls you. Empty = "Hi there!". */
  name: string;
  /** Day the first budget was set. That month only counts the days from here on. */
  started_on: ISODate | null;
  demo: boolean;
  last_backup_at: number | null;
  featured_jar_id: string | null;
  /** Show the tax tip of the day card on Home. */
  show_tip: boolean;
  /** Who the tax tips should fit. Empty = every tip. */
  tip_for: TipFor[];
  /** Tax tips bookmarked, and marked "Got it", by tip id. */
  tips_saved: string[];
  tips_done: string[];
}

export interface Tables {
  accounts: Account[];
  categories: Category[];
  transactions: Tx[];
  bills: Bill[];
  jars: Jar[];
  rules: MerchantRule[];
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['accounts', 'categories', 'transactions', 'bills', 'jars', 'rules'];

export interface Data extends Tables {
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'system',
  reduce_motion: null,
  sounds: true,
  default_account_id: null,
  setup_done: false,
  setup_draft: null,
  name: '',
  started_on: null,
  demo: false,
  last_backup_at: null,
  featured_jar_id: null,
  show_tip: true,
  tip_for: [],
  tips_saved: [],
  tips_done: [],
};

export const emptyData = (): Data => ({
  accounts: [],
  categories: [],
  transactions: [],
  bills: [],
  jars: [],
  rules: [],
  settings: { ...DEFAULT_SETTINGS },
});
