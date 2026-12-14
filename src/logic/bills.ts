import { addDays, addMonths, endOfMonth, monthKey } from './dates';
import type { Bill, Cents, ISODate, Tx } from './types';

/** The due date after this one. */
export function nextDue(bill: Pick<Bill, 'next_due' | 'freq' | 'due_day'>): ISODate {
  if (bill.freq === 'weekly') return addDays(bill.next_due, 7);
  return addMonths(bill.next_due, bill.freq === 'yearly' ? 12 : 1, bill.due_day);
}

export const liveBills = (bills: Bill[]) => bills.filter((b) => !b.archived);
export const upcomingBills = (bills: Bill[]) => liveBills(bills).sort((a, b) => a.next_due.localeCompare(b.next_due) || a.order - b.order);

/** What is still due this month: every unpaid occurrence from next_due up to month end. */
export function dueRestOfMonth(bills: Bill[], today: ISODate): Cents {
  const end = endOfMonth(today);
  let total = 0;
  for (const b of liveBills(bills)) {
    let due = b.next_due;
    let guard = 0;
    while (due <= end && guard++ < 10) {
      total += b.amount_cents;
      due = nextDue({ ...b, next_due: due });
    }
  }
  return total;
}

/** Bill payments logged this month (positive cents). */
export function paidThisMonth(transactions: Tx[], today: ISODate): Cents {
  const m = monthKey(today);
  return transactions.filter((t) => t.kind === 'bill' && monthKey(t.date) === m).reduce((a, t) => a - t.amount_cents, 0);
}

/** "Mark paid": the payment to log and the bill moved to its next due date. */
export function markPaid(bill: Bill, today: ISODate, account_id: string | null, id: string, now: number): { tx: Tx; bill: Bill } {
  return {
    tx: {
      id,
      workspace_id: bill.workspace_id,
      date: today,
      amount_cents: -bill.amount_cents,
      merchant: bill.name,
      category_id: null,
      account_id,
      kind: 'bill',
      bill_id: bill.id,
      created_at: now,
    },
    bill: { ...bill, next_due: nextDue(bill) },
  };
}
