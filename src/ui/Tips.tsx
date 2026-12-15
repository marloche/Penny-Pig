import { useState } from 'react';
import { fmtMonth } from '../logic/dates';
import { CHECKED_ON, TAX_TIPS, TAX_YEAR, TIP_CATS, tipOfDay, type TaxTip, type TipCat } from '../logic/taxTips';
import { useApp } from './App';
import { Icon, Penny } from './bits';

const CAT_NAME = Object.fromEntries(TIP_CATS.map((c) => [c.id, c.name])) as Record<TipCat, string>;
/** "December 15, 2026" */
const CHECKED = `${fmtMonth(CHECKED_ON)} ${Number(CHECKED_ON.slice(8))}, ${CHECKED_ON.slice(0, 4)}`;

/** The IRS page behind a tip. Nothing loads until it's tapped, and it opens outside the app. */
function Source({ tip }: { tip: TaxTip }) {
  return (
    <a className="srclink" href={tip.url} target="_blank" rel="noopener noreferrer">
      {tip.source}
      <span aria-hidden="true"> ›</span>
    </a>
  );
}

function TipCard({ tip }: { tip: TaxTip }) {
  return (
    <article className="card tip">
      <div className="tiph">
        <span className="badge">{CAT_NAME[tip.cat]}</span>
        <span className="tiny muted">For {tip.for.toLowerCase()}</span>
      </div>
      <h3>{tip.title}</h3>
      <p>{tip.body}</p>
      <Source tip={tip} />
    </article>
  );
}

/** Home card: one tip a day, the same one all day. */
export function TipOfDay() {
  const { today, go } = useApp();
  const tip = tipOfDay(today);
  return (
    <section className="card tip" aria-label="Tax tip of the day">
      <div className="tipday">
        <Penny size={52} mood="smile" />
        <div className="grow">
          <span className="label">Tax tip of the day</span>
          <h3>{tip.title}</h3>
        </div>
      </div>
      <p>{tip.body}</p>
      <div className="tipf">
        <Source tip={tip} />
        <button type="button" className="btn sm plain" onClick={() => go('tips')}>
          More tips
        </button>
      </div>
    </section>
  );
}

export function Tips() {
  const { go, from } = useApp();
  const [cat, setCat] = useState<TipCat | 'all'>('all');
  const shown = cat === 'all' ? TAX_TIPS : TAX_TIPS.filter((t) => t.cat === cat);
  const chip = (id: TipCat | 'all', name: string) => (
    <button type="button" key={id} className={`chip${cat === id ? ' hl' : ''}`} aria-pressed={cat === id} onClick={() => setCat(id)}>
      {name}
    </button>
  );

  return (
    <>
      <header className="hdr">
        <div className="left">
          <button type="button" className="iconbtn" aria-label="Back" onClick={() => go(from === 'settings' ? 'settings' : 'home')}>
            <Icon name="back" />
          </button>
          <h1>Tax tips</h1>
        </div>
      </header>

      <p className="small muted">
        How US federal tax works, in {TAX_TIPS.length} short tips. Numbers are for tax year {TAX_YEAR}.
      </p>
      <div className="chips" role="group" aria-label="Topics">
        {chip('all', 'All')}
        {TIP_CATS.map((c) => chip(c.id, c.name))}
      </div>

      {shown.map((t) => (
        <TipCard key={t.id} tip={t} />
      ))}

      <p className="tiny muted center">
        General info, not tax advice. Rules have limits and exceptions, so read the IRS page or ask a tax pro before acting on one. Checked
        against IRS.gov on {CHECKED}.
      </p>
    </>
  );
}
