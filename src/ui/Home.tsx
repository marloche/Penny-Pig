import { liveAccounts } from '../logic/accounts';
import { upcomingBills } from '../logic/bills';
import { budgetRows, overBudget, safeToSpend, type Status } from '../logic/budget';
import { fmtDay, relDays } from '../logic/dates';
import { jarPercent, jarSaved } from '../logic/jars';
import { formatMoney } from '../logic/money';
import { tidyPerson } from '../logic/setup';
import { useApp } from './App';
import { CatIcon, Gauge, Icon, JarArt, Money, Penny, type Mood } from './bits';
import { CardsOnHome } from './Cards';
import { TipOfDay } from './Tips';

const MOOD: Record<Status, Mood> = { thriving: 'happy', on_track: 'smile', caution: 'worried', setup: 'calm' };
const STATUS_TEXT: Record<Exclude<Status, 'setup'>, string> = { thriving: 'Thriving', on_track: 'On track', caution: 'Careful' };

export function Home() {
  const { data, today, go, open } = useApp();
  const { started_on } = data.settings;
  const name = tidyPerson(data.settings.name);
  const s = safeToSpend(data.categories, data.transactions, today, started_on);
  const over = overBudget(budgetRows(data.categories, data.transactions, today, started_on));
  const bills = upcomingBills(data.bills).slice(0, 3);
  const jars = data.jars.filter((j) => !j.archived).sort((a, b) => a.order - b.order).slice(0, 3);
  const noAccounts = liveAccounts(data.accounts).length === 0;

  return (
    <>
      <header className="hdr">
        <div>
          <h1>Hi {name || 'there'}!</h1>
          <p className="sub">{fmtDay(today)}</p>
        </div>
        <button type="button" className="iconbtn" aria-label="Settings" onClick={() => go('settings')}>
          <Icon name="gear" />
        </button>
      </header>

      {data.settings.demo && (
        <div className="banner">
          <span className="grow">You're looking at demo data.</span>
          <button type="button" className="btn sm plain" onClick={() => go('settings')}>
            Clear it
          </button>
        </div>
      )}

      <section className="card" aria-label="Safe to spend">
        {s.status === 'setup' ? (
          <div className="empty">
            <Penny size={110} mood="calm" />
            <h2>Give Penny a budget</h2>
            <p className="muted">Set a monthly amount for a category or two and she'll tell you what's safe to spend each day.</p>
            <button type="button" className="btn" onClick={() => go('budgets')}>
              Set budgets
            </button>
          </div>
        ) : (
          <>
            <div className="cardh">
              <span className="label">Safe to spend today</span>
              <span className="label">{s.days_left === 1 ? 'last day' : `${s.days_left} days left`}</span>
            </div>
            <div className="gauge">
              <Gauge left={s.left_fraction} pace={s.pace_fraction} />
              <div className="gpig">
                <Penny size={104} mood={MOOD[s.status]} />
              </div>
            </div>
            <div className="gnum">{formatMoney(s.daily_safe)}</div>
            <p className="gcap muted small">a day · tick = even pace</p>
            <div className="stats">
              <div className="stat">
                <Money cents={s.weekly_safe} whole />
                <span className="label">this week</span>
              </div>
              <div className="stat">
                <Money cents={s.flex_left} whole className={s.flex_left < 0 ? 'bad' : ''} />
                <span className="label">left in month</span>
              </div>
              <div className="stat">
                <Money cents={s.flex_spent} whole />
                <span className="label">spent</span>
              </div>
            </div>
            <div className="statusrow">
              <span className={`pill ${s.status}`}>{STATUS_TEXT[s.status]}</span>
              {over.length > 0 && (
                <button type="button" className="linkbtn" onClick={() => go('budgets')}>
                  {over.length === 1 ? `${over[0].category.name} is over` : `${over.length} budgets are over`}
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {noAccounts && (
        <div className="banner">
          <span className="grow">Add an account so Penny knows where money lives.</span>
          <button type="button" className="btn sm plain" onClick={() => open({ kind: 'account' })}>
            Add
          </button>
        </div>
      )}

      {data.settings.show_cards && <CardsOnHome />}

      <section className="card">
        <div className="cardh">
          <h3>Coming up</h3>
          <button type="button" className="linkbtn" onClick={() => go('bills')}>
            All bills
          </button>
        </div>
        {bills.length === 0 ? (
          <p className="muted small">No bills yet. Add rent, phone or subscriptions on the Bills tab.</p>
        ) : (
          bills.map((b) => (
            <div className="trow" key={b.id}>
              <CatIcon icon={b.icon} color={b.color} />
              <div className="grow">
                <div className="tname ell">{b.name}</div>
                <div className={`tsub ${b.next_due < today ? 'late' : ''}`}>{relDays(today, b.next_due)}</div>
              </div>
              <Money cents={b.amount_cents} className="tamt" />
            </div>
          ))
        )}
      </section>

      <section className="card">
        <div className="cardh">
          <h3>Jars</h3>
          <button type="button" className="linkbtn" onClick={() => go('jars')}>
            All jars
          </button>
        </div>
        {jars.length === 0 ? (
          <p className="muted small">Start a jar for something you're saving up for.</p>
        ) : (
          <div className="minijars">
            {jars.map((j) => {
              const saved = jarSaved(j.id, data.transactions);
              const pct = jarPercent(saved, j.goal_cents);
              return (
                <button type="button" className="mj" key={j.id} onClick={() => open({ kind: 'contribute', jar_id: j.id })}>
                  <JarArt fraction={pct / 100} size={62} />
                  <span className="mjn ell">{j.name}</span>
                  <span className="num small">{pct}%</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {data.settings.show_tip && <TipOfDay />}
    </>
  );
}
