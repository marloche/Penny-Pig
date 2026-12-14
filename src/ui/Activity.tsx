import { useState } from 'react';
import { fmtDay, fmtMonth, monthKey, addMonths, startOfMonth } from '../logic/dates';
import { sum } from '../logic/money';
import type { Tx } from '../logic/types';
import { useApp } from './App';
import { CatIcon, Icon, Money, Penny } from './bits';

export function Activity() {
  const { data, today, open } = useApp();
  const [month, setMonth] = useState(startOfMonth(today));
  const key = monthKey(month);
  const txs = data.transactions
    .filter((t) => monthKey(t.date) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at - a.created_at);
  const byDay = new Map<string, Tx[]>();
  for (const t of txs) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]);
  const cat = new Map(data.categories.map((c) => [c.id, c]));
  const jar = new Map(data.jars.map((j) => [j.id, j]));
  const bill = new Map(data.bills.map((b) => [b.id, b]));
  const acct = new Map(data.accounts.map((a) => [a.id, a]));
  const isNow = key === monthKey(today);

  const out = -sum(txs.filter((t) => t.kind === 'spend' || t.kind === 'bill').map((t) => t.amount_cents));
  const inn = sum(txs.filter((t) => t.kind === 'income').map((t) => t.amount_cents));

  const look = (t: Tx) => {
    if (t.kind === 'jar') return { icon: 'jar' as const, color: jar.get(t.jar_id ?? '')?.color ?? 'gold', label: 'Jar' };
    if (t.kind === 'bill') {
      const b = bill.get(t.bill_id ?? '');
      return { icon: b?.icon ?? ('bolt' as const), color: b?.color ?? 'blue', label: 'Bill' };
    }
    const c = cat.get(t.category_id ?? '');
    return { icon: c?.icon ?? ('tag' as const), color: c?.color ?? 'purple', label: c?.name ?? 'Uncategorized' };
  };

  return (
    <>
      <header className="hdr">
        <div>
          <h1>Activity</h1>
          <p className="sub">
            Out <Money cents={out} /> · In <Money cents={inn} />
          </p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="iconbtn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <Icon name="back" size={20} />
          </button>
          <button type="button" className="iconbtn" aria-label="Next month" disabled={isNow} style={{ opacity: isNow ? 0.4 : 1, transform: 'scaleX(-1)' }} onClick={() => setMonth(addMonths(month, 1))}>
            <Icon name="back" size={20} />
          </button>
        </div>
      </header>
      <p className="label sectl">{fmtMonth(month)} {month.slice(0, 4)}</p>
      {txs.length === 0 ? (
        <div className="card empty">
          <Penny size={96} mood="calm" />
          <p className="muted">{isNow ? 'Nothing logged this month yet. Tap + to add your first one.' : 'Nothing logged this month.'}</p>
        </div>
      ) : (
        [...byDay].map(([day, list]) => (
          <section className="card tl" key={day}>
            <div className="dayh">
              <span>{day === today ? 'Today' : fmtDay(day)}</span>
              <Money cents={sum(list.filter((t) => t.kind !== 'income').map((t) => t.amount_cents))} sign="never" />
            </div>
            {list.map((t) => {
              const l = look(t);
              const a = acct.get(t.account_id ?? '');
              return (
                <button type="button" className="trow" key={t.id} onClick={() => open({ kind: 'tx', id: t.id })}>
                  <CatIcon icon={l.icon} color={l.color} />
                  <span className="grow">
                    <span className="tname ell" style={{ display: 'block' }}>{t.merchant || l.label}</span>
                    <span className="tsub ell" style={{ display: 'block' }}>
                      {l.label}
                      {a ? ` · ${a.name}` : ''}
                    </span>
                  </span>
                  <Money
                    cents={t.amount_cents}
                    sign={t.amount_cents > 0 ? 'always' : 'auto'}
                    className={`tamt ${t.kind === 'income' || t.amount_cents > 0 ? 'in' : ''} ${t.kind === 'jar' ? 'save' : ''}`}
                  />
                </button>
              );
            })}
          </section>
        ))
      )}
    </>
  );
}
