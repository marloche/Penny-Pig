import { budgetRows, budgetSpan, safeToSpend } from '../logic/budget';
import { addMonths, endOfMonth, fmtMonth, fmtShort, startOfMonth } from '../logic/dates';
import { formatMoney } from '../logic/money';
import { useApp } from './App';
import { Bar, CatIcon, COLOR_VAR, Icon, Money } from './bits';

export function Budgets() {
  const { data, today, open } = useApp();
  const { started_on } = data.settings;
  const rows = budgetRows(data.categories, data.transactions, today, started_on);
  const s = safeToSpend(data.categories, data.transactions, today, started_on);
  const span = budgetSpan(today, started_on);
  const pace = 1 - s.pace_fraction; // share of the budgeted days already gone
  const income = data.categories.filter((c) => c.kind === 'income' && !c.archived);

  return (
    <>
      <header className="hdr">
        <div>
          <h1>Budgets</h1>
          <p className="sub">
            {span.part && s.flex_budget > 0
              ? `${fmtShort(span.first)}${span.days > 1 ? `–${Number(endOfMonth(today).slice(8))}` : ''} · ${span.days} ${span.days === 1 ? "day's" : "days'"} worth. Full budgets from ${fmtShort(addMonths(startOfMonth(today), 1))}`
              : `${fmtMonth(today)} · resets on the 1st`}
          </p>
        </div>
        <button type="button" className="iconbtn" aria-label="New category" onClick={() => open({ kind: 'category' })}>
          <Icon name="plus" />
        </button>
      </header>

      <section className="card">
        <div className="cardh">
          <span className="label">Flexible spending</span>
          <span className="small">
            <Money cents={s.flex_spent} /> <span className="muted">of</span> <Money cents={s.flex_budget} />
          </span>
        </div>
        <Bar big fraction={s.flex_budget ? s.flex_spent / s.flex_budget : 0} over={s.flex_left < 0} pace={pace} color="var(--accent)" />
        <p className="tiny muted" style={{ marginTop: 6 }}>
          Black tick = how much of the month has gone by. Bills and jars don't count here.
        </p>
      </section>

      <section className="card">
        {rows.length === 0 && <p className="muted small">No categories yet. Tap + to add one.</p>}
        {rows.map((r) => {
          const over = r.left < 0;
          return (
            <button type="button" className="brow" key={r.category.id} onClick={() => open({ kind: 'category', id: r.category.id })}>
              <span className="bhead">
                <CatIcon icon={r.category.icon} color={r.category.color} />
                <span className="bname ell">{r.category.name}</span>
                <span className="small">
                  <Money cents={r.spent} /> <span className="muted">/ {formatMoney(r.budget, { whole: true })}</span>
                </span>
              </span>
              <Bar fraction={r.used} over={over} color={COLOR_VAR[r.category.color]} pace={r.category.budget_cents ? pace : undefined} />
              <span className="bsub">
                {r.category.budget_cents === 0 ? (
                  <span className={r.spent > 0 ? 'overword' : ''}>{r.spent > 0 ? 'Spent with no budget · tap to set one' : 'No budget set · tap to add one'}</span>
                ) : over ? (
                  <span className="overword">{formatMoney(-r.left)} over</span>
                ) : (
                  <span>{formatMoney(r.left)} left</span>
                )}
              </span>
            </button>
          );
        })}
      </section>

      {income.length > 0 && (
        <section className="card">
          <p className="label" style={{ marginBottom: 4 }}>Income (tracked, not budgeted)</p>
          {income.map((c) => (
            <button type="button" className="srow" key={c.id} onClick={() => open({ kind: 'category', id: c.id })}>
              <span className="row">
                <CatIcon icon={c.icon} color={c.color} />
                {c.name}
              </span>
              <Icon name="edit" size={18} />
            </button>
          ))}
        </section>
      )}
    </>
  );
}
