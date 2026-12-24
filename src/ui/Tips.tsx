import { useId, useRef, useState, type ReactNode } from 'react';
import { fmtMonth, fmtShort, relDays } from '../logic/dates';
import { CHECKED_ON, TAX_TIPS, TAX_YEAR, TIP_CATS, TIP_GROUPS, dailyTip, searchTips, taxDateOn, tipFits, type TaxTip } from '../logic/taxTips';
import type { ISODate } from '../logic/types';
import { useApp } from './App';
import { Bar, Icon, Penny, Seg } from './bits';

/** "December 23, 2026" */
const CHECKED = `${fmtMonth(CHECKED_ON)} ${Number(CHECKED_ON.slice(8))}, ${CHECKED_ON.slice(0, 4)}`;

/** Adds the item, or takes it out if it's already there. */
const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** The IRS page behind a tip. Nothing loads until it's tapped, and it opens outside the app. */
function Source({ tip }: { tip: TaxTip }) {
  return (
    <a className="srclink" href={tip.url} target="_blank" rel="noopener noreferrer">
      {tip.source}
      <span aria-hidden="true"> ›</span>
    </a>
  );
}

/** "Dec 31 · in 8 days" */
function DateBadge({ by }: { by: ISODate }) {
  const { today } = useApp();
  return (
    <span className="badge">
      {fmtShort(by)} · {relDays(today, by)}
    </span>
  );
}

/** Save and Got it. On Home, "Got it" swaps the tip out, so there it also offers Undo. */
function TipActions({ tip, home = false }: { tip: TaxTip; home?: boolean }) {
  const { data, commit } = useApp();
  const { tips_saved, tips_done } = data.settings;
  const saved = tips_saved.includes(tip.id);
  const done = tips_done.includes(tip.id);
  return (
    <>
      <button
        type="button"
        className={`btn sm ${saved ? 'ghost saved' : 'plain'}`}
        onClick={() => commit({ settings: { tips_saved: flip(tips_saved, tip.id) } }, saved ? 'Removed from Saved' : undefined)}
      >
        <Icon name="mark" size={16} /> {saved ? 'Saved' : 'Save'}
      </button>
      <button
        type="button"
        className={`btn sm ${done ? 'on' : 'plain'}`}
        aria-pressed={done}
        onClick={() => commit({ settings: { tips_done: flip(tips_done, tip.id) } }, home && !done ? `Got it: ${tip.title}` : undefined)}
      >
        <Icon name="check" size={16} /> Got it
      </button>
    </>
  );
}

/** Home card: today's tip, with the deadline it belongs to when one is close. */
export function TipOfDay() {
  const { data, today, go } = useApp();
  const { tip, date } = dailyTip(today, data.settings.tip_for, data.settings.tips_done);
  return (
    <section className="card tip" aria-label="Tax tip of the day">
      <div className="tipday">
        <Penny size={52} mood="smile" />
        <div className="grow">
          <span className="label">Tax tip of the day</span>
          <h3>{tip.title}</h3>
        </div>
      </div>
      {date && <DateBadge by={date.by} />}
      <p>{tip.body}</p>
      <Source tip={tip} />
      <div className="tipacts">
        <TipActions tip={tip} home />
        <button type="button" className="linkbtn more" onClick={() => go('tips')}>
          More tips
        </button>
      </div>
    </section>
  );
}

/** One line in a list: the title, which opens to the tip itself. */
function TipRow({ tip }: { tip: TaxTip }) {
  const { tips_saved, tips_done } = useApp().data.settings;
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const done = tips_done.includes(tip.id);
  return (
    <div className={`tipitem${done ? ' done' : ''}`}>
      <h3>
        <button type="button" className="tiprow" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={() => setOpen(!open)}>
          <span className="grow">{tip.title}</span>
          {tips_saved.includes(tip.id) && (
            <span className="st mark">
              <Icon name="mark" size={16} />
              <span className="sr">, saved</span>
            </span>
          )}
          {done && (
            <span className="st ok">
              <Icon name="check" size={18} />
              <span className="sr">, learned</span>
            </span>
          )}
          <span className="chev">
            <Icon name="down" size={18} />
          </span>
        </button>
      </h3>
      {open && (
        <div className="tipbody" id={bodyId}>
          <p>{tip.body}</p>
          <Source tip={tip} />
          <div className="tipacts">
            <TipActions tip={tip} />
          </div>
        </div>
      )}
    </div>
  );
}

function TipGroup({ name, side, tips }: { name: string; side?: ReactNode; tips: TaxTip[] }) {
  if (!tips.length) return null;
  return (
    <section className="tipgrp" aria-label={name}>
      <div className="tipgh">
        <h2>{name}</h2>
        {side}
      </div>
      <div className="card tiplist">
        {tips.map((t) => (
          <TipRow key={t.id} tip={t} />
        ))}
      </div>
    </section>
  );
}

type List = 'you' | 'all' | 'saved';

export function Tips() {
  const { data, today, commit, go, from } = useApp();
  const { tip_for, tips_saved, tips_done } = data.settings;
  const [list, setList] = useState<List>('you');
  const [query, setQuery] = useState('');
  const box = useRef<HTMLInputElement>(null);

  const searching = query.trim() !== '';
  const hits = searchTips(query);
  const shown = TAX_TIPS.filter((t) => (list === 'all' ? true : list === 'you' ? tipFits(t, tip_for) : tips_saved.includes(t.id)));
  const learned = (tips: TaxTip[]) => tips.filter((t) => tips_done.includes(t.id)).length;
  // A close deadline's tips move from their topics to the top. Saved stays in plain topic order.
  const date = list === 'saved' ? null : taxDateOn(today);
  const due = date ? date.tips.flatMap((id) => shown.find((t) => t.id === id) ?? []) : [];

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

      <div className="search" role="search">
        <Icon name="search" size={20} />
        <input
          ref={box}
          className="input"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-label="Search every tax tip"
          placeholder={`Search ${TAX_TIPS.length} tips`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur(); // puts the phone's keyboard away
            if (e.key === 'Escape') setQuery('');
          }}
        />
        {query && (
          <button
            type="button"
            className="clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              box.current?.focus();
            }}
          >
            <Icon name="x" size={18} />
          </button>
        )}
      </div>

      {searching ? (
        <>
          <p className="small muted tipcount" role="status">
            {hits.length === 0 ? 'No tip mentions' : hits.length === 1 ? '1 tip mentions' : `${hits.length} tips mention`} "{query.trim()}"
          </p>
          {hits.length > 0 && (
            <div className="card tiplist">
              {hits.map((t) => (
                <TipRow key={t.id} tip={t} />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <Seg label="Which tips" value={list} onChange={setList} options={[['you', 'For you'], ['all', 'All'], ['saved', 'Saved']]} />

          {list === 'you' && (
            <section className="card" aria-label="What fits you?">
              <p className="label">What fits you?</p>
              <div className="chips tipfor">
                {TIP_GROUPS.map((g) => {
                  const on = tip_for.includes(g.id);
                  return (
                    <button type="button" key={g.id} className={`chip${on ? ' hl' : ''}`} aria-pressed={on} onClick={() => commit({ settings: { tip_for: flip(tip_for, g.id) } })}>
                      {g.name}
                    </button>
                  );
                })}
              </div>
              {tip_for.length === 0 && <p className="tiny muted">Pick any that fit. Until then you get every tip.</p>}
              <div className="tipprog">
                <Bar fraction={learned(shown) / shown.length} color="var(--accent)" />
                <span className="small muted num">
                  {learned(shown)} of {shown.length} learned
                </span>
              </div>
            </section>
          )}

          {date && <TipGroup name={date.name} side={<DateBadge by={date.by} />} tips={due} />}
          {TIP_CATS.map((c) => {
            const tips = shown.filter((t) => t.cat === c.id && !due.includes(t));
            return (
              <TipGroup
                key={c.id}
                name={c.name}
                tips={tips}
                side={
                  <span className="small muted num">
                    {learned(tips)} of {tips.length} learned
                  </span>
                }
              />
            );
          })}

          {list === 'saved' && shown.length === 0 && (
            <div className="card empty">
              <Penny size={96} mood="calm" />
              <h2>Nothing saved yet</h2>
              <p className="muted">Open a tip and tap Save to keep it here.</p>
            </div>
          )}
        </>
      )}

      <p className="tiny muted center">
        General info on US federal tax, not tax advice. Numbers are for tax year {TAX_YEAR}. Rules have limits and exceptions, so read the IRS
        page or ask a tax pro before acting on one. Checked against IRS.gov on {CHECKED}.
      </p>
    </>
  );
}
