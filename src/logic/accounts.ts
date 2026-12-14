import type { Account, Cents, Tx } from './types';

export const liveAccounts = (accounts: Account[]) => accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);

/** Starting balance plus every move on the account. */
export const accountBalance = (account: Account, transactions: Tx[]): Cents =>
  transactions.reduce((a, t) => (t.account_id === account.id ? a + t.amount_cents : a), account.opening_cents);
