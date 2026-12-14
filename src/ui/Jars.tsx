import { jarPercent, jarSaved, reachedMilestones, MILESTONES } from '../logic/jars';
import { formatMoney } from '../logic/money';
import type { Jar } from '../logic/types';
import { useApp } from './App';
import { Icon, JarArt, Money, Penny } from './bits';

export function Jars() {
  const { data, open, commit } = useApp();
  const jars = data.jars.filter((j) => !j.archived).sort((a, b) => a.order - b.order);
  const featured = jars.find((j) => j.id === data.settings.featured_jar_id) ?? jars[0];
  const rest = jars.filter((j) => j !== featured);
  const total = jars.reduce((s, j) => s + jarSaved(j.id, data.transactions), 0);

  const info = (j: Jar) => {
    const saved = jarSaved(j.id, data.transactions);
    return { saved, pct: jarPercent(saved, j.goal_cents), hit: reachedMilestones(saved, j.goal_cents) };
  };

  return (
    <>
      <header className="hdr">
        <div>
          <h1>Jars</h1>
          <p className="sub">
            <Money cents={total} /> saved in all
          </p>
        </div>
        <button type="button" className="iconbtn" aria-label="New jar" onClick={() => open({ kind: 'jar' })}>
          <Icon name="plus" />
        </button>
      </header>

      {!featured ? (
        <div className="card empty">
          <Penny size={110} mood="happy" />
          <h2>Save up for something</h2>
          <p className="muted">A jar holds money for one goal. Penny cheers at 25, 50, 75 and 100%.</p>
          <button type="button" className="btn" onClick={() => open({ kind: 'jar' })}>
            Start a jar
          </button>
        </div>
      ) : (
        (() => {
          const f = info(featured);
          return (
            <section className="card feat">
              <button type="button" className="jarbtn" aria-label={`Edit ${featured.name}`} onClick={() => open({ kind: 'jar', id: featured.id })}>
                <JarArt fraction={f.pct / 100} size={112} />
              </button>
              <div className="grow">
                <span className="badge">{f.pct >= 100 ? 'Done!' : `${f.pct}%`}</span>
                <button type="button" className="jname ell" style={{ display: 'block', maxWidth: '100%' }} onClick={() => open({ kind: 'jar', id: featured.id })}>
                  {featured.name}
                </button>
                <p className="jamt">
                  <span className="num">{formatMoney(f.saved)}</span> of {formatMoney(featured.goal_cents, { whole: true })}
                </p>
                <div className="dots" aria-label={`Milestones reached: ${f.hit.length} of 4`}>
                  {MILESTONES.map((m) => (
                    <i key={m} className={f.hit.includes(m) ? 'on' : ''} />
                  ))}
                </div>
                <div className="jbtns">
                  <button type="button" className="btn sm" onClick={() => open({ kind: 'contribute', jar_id: featured.id })}>
                    Add money
                  </button>
                  <button type="button" className="btn sm ghost" onClick={() => open({ kind: 'contribute', jar_id: featured.id, out: true })}>
                    Take out
                  </button>
                </div>
              </div>
            </section>
          );
        })()
      )}

      {rest.length > 0 && (
        <div className="jgrid">
          {rest.map((j) => {
            const x = info(j);
            return (
              <section className="card jcard" key={j.id}>
                <button type="button" className="jarbtn" aria-label={`Edit ${j.name}`} onClick={() => open({ kind: 'jar', id: j.id })}>
                  <JarArt fraction={x.pct / 100} size={78} />
                </button>
                <span className="jname s ell" style={{ maxWidth: '100%' }}>{j.name}</span>
                <p className="jamt">
                  <span className="num">{formatMoney(x.saved, { whole: x.saved % 100 === 0 })}</span> · {x.pct}%
                </p>
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn sm" onClick={() => open({ kind: 'contribute', jar_id: j.id })}>
                    Add
                  </button>
                  <button type="button" className="btn sm ghost" aria-label={`Feature ${j.name}`} onClick={() => commit({ settings: { featured_jar_id: j.id } })}>
                    <Icon name="star" size={16} />
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
