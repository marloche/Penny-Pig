import { addDays, addMonths, fromISO, monthKey, startOfMonth } from './dates';
import { makeAccount, makeCategories, type NewId } from './defaults';
import { DEFAULT_SETTINGS, SOLO, type Account, type Bill, type Data, type Jar, type Settings, type Tx } from './types';

/** Your name, look-and-feel choices, tax tip progress and unfinished setup, which survive loading or clearing demo data. */
export const keptPrefs = ({ name, mode, reduce_motion, sounds, show_tip, tip_for, tips_saved, tips_done, show_cards, pick_card, setup_draft }: Settings): Partial<Settings> => ({
  name, mode, reduce_motion, sounds, show_tip, tip_for, tips_saved, tips_done, show_cards, pick_card, setup_draft,
});

/** Realistic sample data around `today`, for trying the app. Marked demo so Settings can clear it. */
export function buildDemo(today: string, newId: NewId, now: number): Data {
  const ws = SOLO;
  const checking = makeAccount(ws, newId(), 'Checking', 'checking', 320_000, 0);
  const cash = makeAccount(ws, newId(), 'Cash', 'cash', 6_000, 1);
  const month = startOfMonth(today);
  const credit: Account = {
    ...makeAccount(ws, newId(), 'Sapphire', 'credit', -28_965, 2),
    card: {
      kind: 'csp',
      opened: monthKey(addMonths(month, -9)),
      since: monthKey(addMonths(month, -9)),
      uses: [
        { perk: 'dashpass', date: addMonths(month, -5), amount_cents: 0 },
        { perk: 'hotel', date: addMonths(month, -4), amount_cents: 10_000 },
        ...[-3, -2, -1].map((n) => ({ perk: 'doordash', date: addMonths(month, n), amount_cents: 1_000 })),
      ],
    },
  };
  const flat: Account = { ...makeAccount(ws, newId(), 'Robinhood', 'credit', 0, 3), card: { kind: 'rhg', opened: monthKey(addMonths(month, -4)), since: monthKey(addMonths(month, -4)), uses: [] } };
  const categories = makeCategories(ws, newId, { groc: 26_000, dine: 6_000, fun: 9_000, trans: 7_000, shop: 10_000 });
  const cat = (starter: string) => categories.find((c) => c.starter === starter)!.id;

  const tx = (daysAgo: number, merchant: string, cents: number, kind: Tx['kind'], category: string | null, account = checking.id, extra: Partial<Tx> = {}): Tx => ({
    id: newId(),
    workspace_id: ws,
    date: addDays(today, -daysAgo),
    amount_cents: cents,
    merchant,
    category_id: category,
    account_id: account,
    kind,
    created_at: now - daysAgo * 86_400_000,
    ...extra,
  });

  const jars: Jar[] = [
    { id: newId(), workspace_id: ws, name: 'Emergency Fund', goal_cents: 100_000, color: 'gold', order: 0, created_at: now },
    { id: newId(), workspace_id: ws, name: 'Japan Trip', goal_cents: 240_000, color: 'pink', order: 1, created_at: now },
    { id: newId(), workspace_id: ws, name: 'New Amp', goal_cents: 30_000, color: 'blue', order: 2, created_at: now },
  ];
  const day = fromISO(today).getDate();
  const transactions: Tx[] = [
    tx(0, 'Coffee', -550, 'spend', cat('dine')),
    tx(1, 'Paycheck', 61_240, 'income', cat('income')),
    tx(1, 'Movie Night', -1_400, 'spend', cat('fun'), cash.id),
    tx(1, 'Gas Station', -2_275, 'spend', cat('trans'), credit.id),
    tx(2, 'Pizza Place', -1_820, 'spend', cat('dine')),
    tx(2, 'To Emergency Fund', -5_000, 'jar', null, checking.id, { jar_id: jars[0].id }),
    tx(3, "Trader Joe's", -3_890, 'spend', cat('groc')),
    tx(4, 'Target', -1_820, 'spend', cat('shop'), flat.id),
    tx(5, 'Groceries', -4_510, 'spend', cat('groc')),
    tx(6, 'Burrito', -1_240, 'spend', cat('dine')),
    tx(8, 'Bowling', -2_100, 'spend', cat('fun'), cash.id),
    tx(9, "Trader Joe's", -4_830, 'spend', cat('groc')),
    tx(10, 'Coffee', -475, 'spend', cat('dine')),
    tx(11, 'Ramen', -2_365, 'spend', cat('dine')),
    tx(12, 'Costco', -3_000, 'spend', cat('groc'), flat.id),
    tx(30, 'To Emergency Fund', -70_000, 'jar', null, checking.id, { jar_id: jars[0].id }),
    tx(30, 'To Japan Trip', -42_000, 'jar', null, checking.id, { jar_id: jars[1].id }),
    tx(20, 'To New Amp', -9_500, 'jar', null, checking.id, { jar_id: jars[2].id }),
  ];

  const bill = (name: string, cents: number, icon: Bill['icon'], color: Bill['color'], due: string, order: number): Bill => ({
    id: newId(),
    workspace_id: ws,
    name,
    amount_cents: cents,
    icon,
    color,
    next_due: due,
    due_day: fromISO(due).getDate(),
    freq: 'monthly',
    account_id: checking.id,
    order,
  });
  const rentDue = addMonths(startOfMonth(today), 1);
  const bills: Bill[] = [
    bill('Rent', 65_000, 'home', 'gold', rentDue, 0),
    bill('Phone', 4_500, 'phone', 'blue', addDays(today, 4), 1),
    bill('Gym', 2_499, 'gym', 'purple', addDays(today, 6), 2),
    bill('Streaming', 1_199, 'tv', 'pink', addDays(today, 8), 3),
    bill('Car Insurance', 9_800, 'shield', 'mint', addDays(today, 14), 4),
  ];
  // Rent was paid on the 1st of this month.
  transactions.push(tx(day - 1, 'Rent', -65_000, 'bill', null, checking.id, { bill_id: bills[0].id }));

  return {
    accounts: [checking, cash, credit, flat],
    categories,
    transactions,
    bills,
    jars,
    rules: [],
    settings: { ...DEFAULT_SETTINGS, setup_done: true, demo: true, default_account_id: checking.id, featured_jar_id: jars[0].id },
  };
}
