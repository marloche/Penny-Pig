import { useState } from 'react';
import { formatMoney } from '../logic/money';
import type { IconName } from '../logic/types';
import { useApp } from './App';
import { Icon, Penny } from './bits';

// A made-up month to play with: $300 left, 10 days to go.
const BUDGET = 30_000;
const DAYS = 10;
const BUYS: { name: string; icon: IconName; cents: number; says: [string, string] }[] = [
  { name: 'Coffee', icon: 'cup', cents: 500, says: ['A ', ' coffee'] },
  { name: 'Groceries', icon: 'basket', cents: 4_000, says: ['', ' of groceries'] },
  { name: 'Movie', icon: 'star', cents: 1_500, says: ['A ', ' movie'] },
];

/** Safe-to-spend in one picture you can poke. Used by setup and by Settings. */
export function How() {
  const [bought, setBought] = useState<string[]>([]);
  const left = BUYS.reduce((a, b) => a - (bought.includes(b.name) ? b.cents : 0), BUDGET);
  const last = BUYS.find((b) => b.name === bought[bought.length - 1]);
  const off = last ? last.cents / DAYS : 0;
  return (
    <>
      <section className="card">
        <div className="eq">
          <div className="stat">
            <span className="num">{formatMoney(left, { whole: true })}</span>
            <span className="label">budget left</span>
          </div>
          <i>÷</i>
          <div className="stat">
            <span className="num">{DAYS}</span>
            <span className="label">days left</span>
          </div>
          <i>=</i>
        </div>
        <div className="row eqout">
          <Penny size={92} mood="happy" />
          <div className="grow">
            <div className="gnum">{formatMoney(left / DAYS)}</div>
            <p className="gcap muted small">safe to spend today</p>
          </div>
        </div>
      </section>
      <div className="stack">
        <p className="label">Try it. Tap something you bought:</p>
        <div className="chips roomy">
          {BUYS.map((b) => {
            const on = bought.includes(b.name);
            return (
              <button type="button" key={b.name} className={`chip${on ? ' hl' : ''}`} aria-pressed={on} onClick={() => setBought(on ? bought.filter((x) => x !== b.name) : [...bought, b.name])}>
                <Icon name={b.icon} size={16} />
                {b.name} {formatMoney(b.cents, { whole: true })}
              </button>
            );
          })}
        </div>
      </div>
      <div className="banner" role="status">
        <span className="grow">
          {last
            ? `${last.says[0]}${formatMoney(last.cents, { whole: true })}${last.says[1]} takes ${off < 100 ? `${off}¢` : formatMoney(off, { whole: true })} off each day, because it's shared over the ${DAYS} days left.`
            : `${formatMoney(BUDGET, { whole: true })} shared over ${DAYS} days is ${formatMoney(BUDGET / DAYS, { whole: true })} a day.`}
        </span>
      </div>
      <p className="small muted">Bills and savings jars stay out of this number, so rent day never looks like overspending.</p>
    </>
  );
}

/** The same thing, opened again from Settings. */
export function HowScreen() {
  const { go } = useApp();
  return (
    <>
      <header className="hdr">
        <div className="left">
          <button type="button" className="iconbtn" aria-label="Back to Settings" onClick={() => go('settings')}>
            <Icon name="back" />
          </button>
          <h1>How I work</h1>
        </div>
      </header>
      <How />
    </>
  );
}
