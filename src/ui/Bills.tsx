import { dueRestOfMonth, markPaid, paidThisMonth, upcomingBills } from '../logic/bills';
import { endOfMonth, fmtDay, relDays } from '../logic/dates';
import type { Bill } from '../logic/types';
import { newId } from '../storage/store';
import { useApp } from './App';
import { CatIcon, Icon, Money, Penny } from './bits';

const FREQ: Record<Bill['freq'], string> = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

export function Bills() {
  const { data, today, open, commit, celebrate } = useApp();
  const bills = upcomingBills(data.bills);
  const monthEnd = endOfMonth(today);
  const thisMonth = bills.filter((b) => b.next_due <= monthEnd);
  const later = bills.filter((b) => b.next_due > monthEnd);
  const paidIds = new Set(
    data.transactions.filter((t) => t.kind === 'bill' && t.date.slice(0, 7) === today.slice(0, 7)).map((t) => t.bill_id),
  );
  const paidList = data.bills.filter((b) => !b.archived && paidIds.has(b.id) && b.next_due > monthEnd);

  const pay = (b: Bill) => {
    const account = data.accounts.find((a) => a.id === b.account_id && !a.archived) ? b.account_id : data.settings.default_account_id;
    const { tx, bill } = markPaid(b, today, account, newId(), Date.now());
    commit({ put: { transactions: [tx], bills: [bill] } }, `${b.name} paid. Next: ${fmtDay(bill.next_due)}`);
    celebrate('coin');
  };

  const row = (b: Bill, paid = false) => (
    <section className="card bill" key={b.id + (paid ? 'p' : '')}>
      <button type="button" className="row grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit', minWidth: 0 }} onClick={() => open({ kind: 'bill', id: b.id })}>
        <CatIcon icon={b.icon} color={b.color} />
        <span className="grow">
          <span className="tname ell" style={{ display: 'block' }}>{b.name}</span>
          <span className={`tsub ${!paid && b.next_due < today ? 'late' : ''}`} style={{ display: 'block' }}>
            {paid ? `Paid · next ${fmtDay(b.next_due)}` : `${relDays(today, b.next_due)} · ${FREQ[b.freq]}`}
          </span>
        </span>
      </button>
      <div className="bcol">
        <Money cents={b.amount_cents} className="tamt" />
        {paid ? (
          <span className="paidtag">
            <Icon name="check" size={16} /> Paid
          </span>
        ) : (
          <button type="button" className="btn sm" onClick={() => pay(b)}>
            Mark paid
          </button>
        )}
      </div>
    </section>
  );

  return (
    <>
      <header className="hdr">
        <div>
          <h1>Bills</h1>
          <p className="sub">
            <Money cents={dueRestOfMonth(data.bills, today)} /> still due · <Money cents={paidThisMonth(data.transactions, today)} /> paid
          </p>
        </div>
        <button type="button" className="iconbtn" aria-label="New bill" onClick={() => open({ kind: 'bill' })}>
          <Icon name="plus" />
        </button>
      </header>
      {bills.length === 0 ? (
        <div className="card empty">
          <Penny size={100} mood="calm" />
          <h2>No bills yet</h2>
          <p className="muted">Add rent, phone and subscriptions. Penny shows what's coming and logs them when you mark them paid.</p>
          <button type="button" className="btn" onClick={() => open({ kind: 'bill' })}>
            Add a bill
          </button>
        </div>
      ) : (
        <>
          {thisMonth.length > 0 && <p className="label sectl">Due this month</p>}
          {thisMonth.map((b) => row(b))}
          {paidList.length > 0 && <p className="label sectl">Paid this month</p>}
          {paidList.map((b) => row(b, true))}
          {later.filter((b) => !paidIds.has(b.id)).length > 0 && <p className="label sectl">Later</p>}
          {later.filter((b) => !paidIds.has(b.id)).map((b) => row(b))}
        </>
      )}
    </>
  );
}
