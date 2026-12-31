import type { ReactNode } from 'react';
import { CARDS_CHECKED_ON, STALE_DAYS } from '../logic/cardFacts';
import {
  NO_TALLY, addTally, billMoves, bonusState, cardGuide, cardYear, catMap, countsFrom, earns, feeQuestion, heldCards, net, perksLeft, perksOf, rateOn, shownTallies, skipsDashPass, tally, yearTally,
  type Advice, type Held, type PerkItem,
} from '../logic/cards';
import { addMonths, diffDays, fmtMonth, fmtShort, monthKey } from '../logic/dates';
import { formatMoney } from '../logic/money';
import type { Cents, ColorName, ISODate, PerkUse } from '../logic/types';
import { useApp } from './App';
import { AskOpened } from './CardForms';
import { Bar, COLOR_VAR, CatIcon, Icon, Money, Penny, Toggle } from './bits';

/* ---------- shared ---------- */
/** The little card picture. */
export function Plastic({ color, big = false }: { color: ColorName; big?: boolean }) {
  return (
    <span className={`plastic${big ? ' big' : ''}`} style={{ ['--cc' as string]: COLOR_VAR[color] }} aria-hidden="true">
      <i />
    </span>
  );
}

const whole = (cents: Cents) => formatMoney(cents, { whole: true });
/** "42¢" under a dollar, "$1.26" above. */
const small = (cents: Cents) => (cents < 100 ? `${cents}¢` : whole(cents));
const signed = (cents: Cents) => formatMoney(cents, { whole: true, sign: 'always' });
const longDate = (d: ISODate) => `${fmtShort(d)}, ${d.slice(0, 4)}`;

export function useCards() {
  const { data } = useApp();
  return { cards: heldCards(data.accounts), cats: catMap(data.categories), txs: data.transactions };
}

/** Logs a perk as used (or turned on) today. */
export function useLogPerk() {
  const { today, commit, celebrate } = useApp();
  return ({ card, perk }: PerkItem, cents: Cents) => {
    const uses: PerkUse[] = [...card.info.uses, { perk: perk.id, date: today, amount_cents: cents }];
    commit({ put: { accounts: [{ ...card.account, card: { ...card.info, uses } }] } }, perk.kind === 'switch' ? `${perk.name}: on` : `${whole(cents)} back from ${card.account.name}`);
    celebrate('coin');
  };
}

export function perkLine({ perk, state }: PerkItem, today: ISODate, detail = false): string {
  const { status, by, next, left, soon, count } = state;
  if (status === 'locked') return 'Turn on DashPass first';
  if (status === 'ending') return `Ends ${fmtShort(next!)}${perk.renews ? `, then ${perk.renews}` : ' · check if it renews'}`;
  if (status === 'on') return perk.lasts_to ? `${perk.line}, turned on` : `Free until ${longDate(next!)}`;
  if (status === 'used') {
    if (perk.every === 'month') return `${count} of 12 used · back ${fmtShort(next!)}`;
    if (!next) return `${perk.line} · back once a year`;
    return perk.every === 'year' ? `${perk.line} · back in ${fmtMonth(next)}` : `Back in ${fmtMonth(next)} ${next.slice(0, 4)}`;
  }
  if (perk.kind === 'switch') {
    if (!soon) return `${perk.line} · not turned on yet`;
    const days = diffDays(today, by!);
    return `Turn it on ${days === 0 ? 'today' : days === 1 ? 'by tomorrow' : `by ${fmtShort(by!)}`}`;
  }
  if (perk.every === 'month') {
    if (detail) return `${count} of 12 used · ${perk.line}`;
    return `${soon ? `Gone ${fmtShort(next!)}` : `Until ${fmtShort(by!)}`} · back every month`;
  }
  if (perk.every === 'year') return `${left < perk.value_cents ? `${whole(left)} left` : perk.line} · ${!next ? 'once a year' : soon ? `gone ${fmtShort(next)}` : `resets in ${fmtMonth(next)}`}`;
  return detail ? perk.line : `${perk.line} · no rush`;
}

/** Tap the row for how it works; the button logs it. */
function PerkRow({ item, detail = false }: { item: PerkItem; detail?: boolean }) {
  const { today, open } = useApp();
  const log = useLogPerk();
  const { card, perk, state } = item;
  const label = perk.kind === 'switch' ? 'Done' : 'Used it';
  const more = () => open({ kind: 'perk', account_id: card.account.id, perk: perk.id });
  return (
    <div className="trow">
      <button type="button" className="rowbtn" onClick={more}>
        <CatIcon icon={perk.icon} color={perk.color} />
        <span className="grow">
          <span className="tname">{perk.name}</span>
          <span className={`tsub${state.soon ? ' late' : ''}`}>{perkLine(item, today, detail)}</span>
        </span>
      </button>
      {state.status === 'open' && (
        <button
          type="button"
          className={`btn sm${state.soon ? '' : ' plain'}`}
          aria-label={`${label}: ${perk.name}`}
          onClick={() => (perk.kind === 'credit' && !perk.fixed ? more() : log(item, perk.kind === 'credit' ? state.left : 0))}
        >
          {label}
        </button>
      )}
      {(state.status === 'used' || state.status === 'on') && (
        <span className="paidtag">
          <Icon name="check" size={16} /> {state.status === 'on' ? 'On' : 'Used'}
        </span>
      )}
    </div>
  );
}

/* ---------- Quick add: why this card ---------- */
const ON: Partial<Record<Advice['buy'], string>> = {
  dining: 'on dining', gas: 'on gas', streaming: 'on streaming', grocnet: 'on online groceries', homes: 'on vacation homes', lyft: 'on Lyft', portal: 'on Chase Travel', trip: 'on travel', travel: 'on travel',
};

/** `account_id` is what's picked right now. Another card that pays the same is just as good, so then this talks about that one. */
export function WhyCard({ advice, cents, cards, account_id }: { advice: Advice; cents: Cents; cards: Held[]; account_id: string | null }) {
  const { today } = useApp();
  const { bp, buy, bonus } = advice;
  const picked = cards.find((c) => c.account.id === account_id);
  const card = picked && !bonus && rateOn(picked, buy, today) === bp ? picked : advice.card;
  const chosen = card === picked;
  const back = earns(cents, bp);
  const points = card.facts.unit === 'points';
  const portal = buy === 'trip' ? cards.find((c) => c.facts.rates.portal) : undefined;
  return (
    <div className="banner why" role="status">
      <Plastic color={card.facts.color} />
      <span className="grow">
        {!chosen && <b>{card.account.name} is better here. </b>}
        {bonus ? (
          <>
            <b>It counts toward your {whole(card.info.bonus!.worth_cents)} bonus.</b> {whole(bonus.left)} to go by {fmtShort(card.info.bonus!.by)}.
          </>
        ) : points ? (
          <>
            <b>
              {bp / 100} point{bp === 100 ? '' : 's'} per $1
            </b>{' '}
            {card.facts.rates[buy] ? ON[buy] : 'on this'}.{back > 0 && ` That's ${back.toLocaleString('en-US')} point${back === 1 ? '' : 's'}, worth ${small(back)} or more.`}
          </>
        ) : (
          <>
            <b>{bp / 100}% back</b> on everything.{back > 0 && ` That's ${small(back)}.`}
            {portal && card !== portal && ` Booking on Chase Travel? ${portal.account.name} gets ${portal.facts.rates.portal!.bp / 100} points per $1 there.`}
          </>
        )}
      </span>
    </div>
  );
}

/* ---------- Home ---------- */
export function CardsOnHome() {
  const { today, go } = useApp();
  const { cards, cats, txs } = useCards();
  if (!cards.length) {
    return (
      <section className="card" aria-label="Cards">
        <div className="row">
          <Plastic color="blue" />
          <p className="grow small">
            <b>Got a credit card?</b> I'll pick the best one each time you pay, and chase its perks.
          </p>
          <button type="button" className="btn sm" onClick={() => go('addcards')}>
            Add it
          </button>
        </div>
      </section>
    );
  }
  const soon = perksLeft(cards, today).filter((i) => i.state.soon).slice(0, 3);
  const asking = cards.filter((c) => feeQuestion(c, today));
  const undated = cards.filter((c) => !c.info.opened);
  const year = Number(today.slice(0, 4));
  const total = net(shownTallies(cards.map((c) => yearTally(c, txs, cats, year, today))).reduce(addTally, NO_TALLY));
  return (
    <section className="card" aria-label="Cards">
      <div className="cardh">
        <h3>Cards</h3>
        <button type="button" className="linkbtn" onClick={() => go('cards')}>
          All cards
        </button>
      </div>
      {soon.length > 0 && <p className="small muted">Use these before they're gone:</p>}
      {soon.map((i) => (
        <PerkRow key={i.card.account.id + i.perk.id} item={i} />
      ))}
      {asking.map((c) => (
        <div className="trow" key={c.account.id}>
          <Plastic color={c.facts.color} />
          <span className="grow">
            <span className="tname">Keep {c.account.name}?</span>
            <span className="tsub">
              {whole(c.facts.fee_cents)} fee in {fmtMonth(feeQuestion(c, today)!.month)}
            </span>
          </span>
          <button type="button" className="btn sm plain" onClick={() => go('card', c.account.id)}>
            Decide
          </button>
        </div>
      ))}
      {undated.length > 0 && (
        <div className="trow">
          <Plastic color={undated[0].facts.color} />
          <span className="grow">
            <span className="tname">When did you open {undated.length === 1 ? undated[0].account.name : 'your cards'}?</span>
            <span className="tsub">Sets the fee and perk dates</span>
          </span>
          <button type="button" className="btn sm plain" onClick={() => go('cards')}>
            Tell me
          </button>
        </div>
      )}
      {soon.length === 0 && asking.length === 0 && undated.length === 0 && (
        <p className="small muted">
          <b className="num" style={{ color: 'var(--ink)' }}>{signed(total)}</b> after fees this year. No perk runs out soon.
        </p>
      )}
    </section>
  );
}

/* ---------- pieces of the Cards screen ---------- */
function Score({ cards }: { cards: Held[] }) {
  const { today } = useApp();
  const { cats, txs } = useCards();
  const year = Number(today.slice(0, 4));
  const sumOf = (y: number) => shownTallies(cards.map((c) => yearTally(c, txs, cats, y, today))).reduce(addTally, NO_TALLY);
  const t = sumOf(year);
  const last = sumOf(year - 1);
  // Cards that started counting partway through this year, one line for all of them when they share a month.
  const late = cards.flatMap((c) => {
    const d = countsFrom(c);
    return d && d > `${year}-01-01` ? [{ id: c.account.id, who: `${c.account.name} counts`, month: fmtMonth(d) }] : [];
  });
  const together = late.length === cards.length && late.every((l) => l.month === late[0].month);
  return (
    <section className="card" aria-label={`Your cards in ${year}`}>
      <div className="cardh">
        <span className="label">Your cards in {year}</span>
        <span className="label">after fees</span>
      </div>
      <div className="row">
        <Penny size={84} mood={net(t) > 0 ? 'happy' : 'calm'} />
        <div className="grow">
          <div className="gnum fit">{signed(net(t))}</div>
        </div>
      </div>
      <div className="stats">
        <div className="stat">
          <Money cents={t.rewards} whole />
          <span className="label">rewards</span>
        </div>
        <div className="stat">
          <Money cents={t.perks} whole />
          <span className="label">perks used</span>
        </div>
        <div className="stat">
          <Money cents={-t.fees} whole className={t.fees ? 'bad' : ''} />
          <span className="label">fees</span>
        </div>
      </div>
      {(together ? [{ ...late[0], who: 'Counting' }] : late).map((l) => (
        <p className="small muted center lastyear" key={l.id}>
          {l.who} from {l.month}. Earlier months are left out.
        </p>
      ))}
      {last.rewards + last.perks + last.fees !== 0 && (
        <p className="small muted center lastyear">
          {year - 1}: <span className="num">{signed(net(last))}</span>
        </p>
      )}
    </section>
  );
}

function Bonus({ card }: { card: Held }) {
  const { today } = useApp();
  const { cats, txs } = useCards();
  const state = bonusState(card, txs, cats, today);
  const bonus = card.info.bonus;
  if (!bonus || !state?.open) return null;
  return (
    <section className="card" aria-label={`${card.facts.name} welcome bonus`}>
      <div className="cardh">
        <h3>{whole(bonus.worth_cents)} welcome bonus</h3>
        <span className="label">by {fmtShort(bonus.by)}</span>
      </div>
      <Bar fraction={state.spent / bonus.spend_cents} color="var(--gold)" big />
      <p className="small muted" style={{ marginTop: 6 }}>
        <span className="num">{whole(Math.max(0, state.spent))}</span> of <span className="num">{whole(bonus.spend_cents)}</span> on {card.account.name}. Use it for things you'd buy anyway.
      </p>
    </section>
  );
}

/** "Still worth it?", asked from a month before the fee. */
function FeeAsk({ card, detail = false }: { card: Held; detail?: boolean }) {
  const { today, commit, go } = useApp();
  const { cats, txs } = useCards();
  const q = feeQuestion(card, today);
  if (!q) return null;
  const t = tally(card, txs, cats, q.from, today);
  const made = t.rewards + t.perks;
  const gap = made - card.facts.fee_cents;
  const since = countsFrom(card);
  const partial = since !== null && since > q.from;
  return (
    <section className="card stack">
      <h3>Keep {card.account.name} another year?</h3>
      <p>
        The {whole(card.facts.fee_cents)} {card.facts.fee_for ? `${card.facts.fee_for} ` : ''}fee is due in {fmtMonth(q.month)}. Since {partial ? fmtMonth(since) : `last ${fmtMonth(q.from)}`} it made you {whole(made)}
        {gap >= 0 ? ', so it paid for itself.' : partial ? ". I wasn't counting before that." : `, ${whole(-gap)} short of the fee.`}
      </p>
      {card.facts.unit === 'points' && <p className="small muted">Closing it? Use your points first. They only last while the account is open.</p>}
      <div className="row" style={{ gap: 8 }}>
        <button
          type="button"
          className="btn"
          onClick={() => commit({ put: { accounts: [{ ...card.account, card: { ...card.info, kept: monthKey(q.month) } }] } }, `Keeping ${card.account.name}`)}
        >
          Keep it
        </button>
        {!detail && (
          <button type="button" className="btn plain" onClick={() => go('card', card.account.id)}>
            Look closer
          </button>
        )}
      </div>
    </section>
  );
}

function feeLine(card: Held, today: ISODate) {
  const { facts, info } = card;
  if (!facts.fee_cents) return 'No yearly fee';
  if (facts.fee_for) return `${whole(facts.fee_cents)} a year for ${facts.fee_for}`;
  const year = cardYear(card, today);
  return info.kind === 'custom' || !year ? `${whole(facts.fee_cents)} a year` : `${whole(facts.fee_cents)} fee in ${fmtMonth(year.next)}`;
}

function CardList({ cards }: { cards: Held[] }) {
  const { today, go } = useApp();
  const { cats, txs } = useCards();
  const made = shownTallies(cards.map((c) => yearTally(c, txs, cats, Number(today.slice(0, 4)), today))).map(net);
  return (
    <section className="card" aria-label="Your cards">
      {cards.map((c, i) => (
        <button type="button" className="trow" key={c.account.id} onClick={() => go('card', c.account.id)}>
          <Plastic color={c.facts.color} />
          <span className="grow">
            <span className="tname">{c.facts.name}</span>
            <span className="tsub">{feeLine(c, today)}</span>
          </span>
          <span className={`num tamt${made[i] > 0 ? ' in' : ''}`}>{signed(made[i])}</span>
        </button>
      ))}
    </section>
  );
}

function Guide({ cards }: { cards: Held[] }) {
  const { today } = useApp();
  return (
    <section className="card">
      <h3>Which card?</h3>
      {cardGuide(cards, today).map((g) => (
        <div key={g.card.account.id}>
          <div className="whead">
            <Plastic color={g.card.facts.color} />
            <b>{g.card.facts.name}</b>
          </div>
          {g.rows.map((r) => (
            <div className="wline" key={r.label}>
              <Icon name={r.icon} size={18} />
              <span className="grow">
                {r.label}
                {r.note && <span className="small muted">{r.note}</span>}
              </span>
              <span className="num">{r.rate}</span>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function Chore({ on, title, sub, onTap }: { on: boolean; title: string; sub: string; onTap: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className="checkrow chore" onClick={onTap}>
      <span className="check">{on && <Icon name="check" size={18} />}</span>
      <span className="grow">
        <b>{title}</b>
        <span className="small muted">{sub}</span>
      </span>
    </button>
  );
}

function SetOnce({ cards }: { cards: Held[] }) {
  const { data, today, commit, open } = useApp();
  const once = data.settings.cards_once;
  const flip = (id: string) => commit({ settings: { cards_once: once.includes(id) ? once.filter((x) => x !== id) : [...once, id] } });
  const moves = billMoves(data.bills, cards, today);
  const names = moves.slice(0, 2).map((m) => `${m.bill.name} to ${m.to.account.name}`).join(', ');
  const apr = cards.find((c) => c.facts.apr)?.facts;
  return (
    <section className="card stack">
      <h3>Set once, earns all year</h3>
      <Chore
        on={once.includes('autopay')}
        title="Autopay the full balance"
        sub={apr ? `Interest starts at ${apr.apr}. Rewards are about 3%.` : 'Interest costs far more than rewards pay.'}
        onTap={() => flip('autopay')}
      />
      {data.bills.some((b) => !b.archived) && (
        <Chore
          on={moves.length === 0}
          title={moves.length === 0 ? 'Bills are on the best card' : `Move ${moves.length} bill${moves.length === 1 ? '' : 's'} to a better card`}
          sub={moves.length === 0 ? "I'll say if a new one isn't." : moves.length > 2 ? `${names} and ${moves.length - 2} more` : names}
          onTap={() => open({ kind: 'moves' })}
        />
      )}
      {cards.some((c) => c.info.kind === 'rhg') && (
        <Chore on={once.includes('rh-cash')} title="Cash out Robinhood to your brokerage" sub="1¢ a point. A statement credit pays less." onTap={() => flip('rh-cash')} />
      )}
    </section>
  );
}

/** When the rules were checked, with a warning once that is a while ago. */
function Checked({ card }: { card?: Held }) {
  const { today } = useApp();
  const old = diffDays(CARDS_CHECKED_ON, today) > STALE_DAYS;
  const where = card ? card.facts.site : 'the card sites';
  return (
    <p className="tiny muted center">
      Rules checked on{' '}
      {card ? (
        <a className="plainlink" href={card.facts.url} target="_blank" rel="noopener noreferrer">
          {where}
        </a>
      ) : (
        where
      )}
      , {longDate(CARDS_CHECKED_ON)}.{old && ' That was a while ago, so they may have changed.'}
    </p>
  );
}

function Header({ title, back, label, right }: { title: string; back: () => void; label: string; right?: ReactNode }) {
  return (
    <header className="hdr">
      <div className="left">
        <button type="button" className="iconbtn" aria-label={label} onClick={back}>
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
      </div>
      {right}
    </header>
  );
}

/* ---------- Cards ---------- */
export function Cards() {
  const { data, today, commit, go, from } = useApp();
  const { cards } = useCards();
  const back = () => go(from === 'settings' ? 'settings' : 'home');
  if (!cards.length) {
    return (
      <>
        <Header title="Cards" label="Back" back={back} />
        <div className="card empty">
          <Penny size={100} mood="smile" />
          <h2>Make your cards work</h2>
          <p className="muted">Tell me which ones you have. I'll pick the best card for each purchase, chase the perks, and check they beat their fees.</p>
          <button type="button" className="btn" onClick={() => go('addcards')}>
            Add your cards
          </button>
        </div>
      </>
    );
  }
  const left = perksLeft(cards, today);
  const hasPerks = cards.some((c) => perksOf(c, cards, today).length > 0);
  return (
    <>
      <Header
        title="Cards"
        label="Back"
        back={back}
        right={
          <button type="button" className="iconbtn" aria-label="Add a card" onClick={() => go('addcards')}>
            <Icon name="plus" />
          </button>
        }
      />
      <Score cards={cards} />
      <AskOpened cards={cards} />
      {cards.map((c) => (
        <Bonus key={c.account.id} card={c} />
      ))}
      {cards.map((c) => (
        <FeeAsk key={c.account.id} card={c} />
      ))}
      {hasPerks && (
        <section className="card">
          <h3>Use it or lose it</h3>
          {left.length ? left.map((i) => <PerkRow key={i.card.account.id + i.perk.id} item={i} />) : <p className="small muted">Every perk is used. I'll tell you when one comes back.</p>}
        </section>
      )}
      <CardList cards={cards} />
      <section className="card">
        <div className="srow" style={{ padding: 0 }}>
          <span>
            <b>Pick my card for me</b>
            <span className="small muted" style={{ display: 'block' }}>
              {data.settings.pick_card ? 'In Quick add. Tap another card any time.' : 'Off: I only suggest one.'}
            </span>
          </span>
          <Toggle on={data.settings.pick_card} onChange={(pick_card) => commit({ settings: { pick_card } })} label="Pick my card for me" />
        </div>
      </section>
      <Guide cards={cards} />
      <SetOnce cards={cards} />
      <p className="tiny muted center">Counts what you log here, with a point as 1¢. Not financial advice.</p>
      {cards.some((c) => c.info.kind !== 'custom') && <Checked />}
    </>
  );
}

/* ---------- one card ---------- */
export function CardScreen() {
  const { today, go, open, viewId } = useApp();
  const { cards, cats, txs } = useCards();
  const card = cards.find((c) => c.account.id === viewId);
  const back = () => go('cards');
  if (!card) return <Header title="Cards" label="Back to Cards" back={back} />;
  const { facts, info, account } = card;
  const year = cardYear(card, today);
  const from = year?.from ?? `${info.since}-01`;
  const t = tally(card, txs, cats, from, today);
  const byPerks = facts.perks.some((p) => p.value_cents > 0);
  const worth = (byPerks ? t.perks : t.rewards) - facts.fee_cents;
  const perks = perksOf(card, cards, today);
  const asking = feeQuestion(card, today) !== null;
  const since = countsFrom(card);
  const start = since && since > from ? since : from;
  return (
    <>
      <Header
        title={account.name}
        label="Back to Cards"
        back={back}
        right={
          <button type="button" className="iconbtn" aria-label={`Edit ${account.name}`} onClick={() => open({ kind: 'card', account_id: account.id })}>
            <Icon name="edit" size={20} />
          </button>
        }
      />
      <section className="card">
        <div className="row">
          <Plastic color={facts.color} big />
          <div className="grow">
            {facts.fee_cents ? (
              <>
                <span className="label">Is it worth {whole(facts.fee_cents)}?</span>
                <div className="verdict">{worth > 0 ? `Yes, by ${whole(worth)}` : worth === 0 ? 'It broke even' : `Not yet, ${whole(-worth)} to go`}</div>
                <p className="small muted">
                  {byPerks ? `Perks used, minus the fee. Points ${t.rewards > 0 ? `add ${small(t.rewards)}` : 'come'} on top.` : 'Rewards, minus the fee.'} Since {fmtMonth(start)}.
                </p>
              </>
            ) : (
              <>
                <span className="label">No yearly fee</span>
                <div className="verdict">{small(Math.max(0, t.rewards))} back</div>
                <p className="small muted">Since {fmtMonth(start)}.</p>
              </>
            )}
          </div>
        </div>
      </section>
      <AskOpened cards={[card]} />
      <Bonus card={card} />
      {perks.length > 0 && (
        <section className="card">
          <h3>Perks</h3>
          {perks.map((i) => (
            <PerkRow key={i.perk.id} item={i} detail />
          ))}
          {byPerks && (
            <p className="tiny muted" style={{ marginTop: 8 }}>
              Only mark what you would have bought anyway. A discount on something you didn't need isn't a win.
            </p>
          )}
        </section>
      )}
      {skipsDashPass(card, cards) && (
        <section className="card">
          <h3>Skip its free DashPass</h3>
          <p className="small muted">It lasts 6 months, then renews at $9.99 a month. Sapphire's is free through 2029.</p>
        </section>
      )}
      {asking ? (
        <FeeAsk card={card} detail />
      ) : (
        facts.fee_cents > 0 && year && (
          <section className="card">
            <h3>
              Before the {facts.fee_for ? `${facts.fee_for} ` : ''}fee in {fmtMonth(year.next)}
            </h3>
            <p className="small muted">
              {info.kept === monthKey(year.next) ? `You're keeping it for another year.` : `From ${fmtShort(addMonths(year.next, -1))} I'll add up the year and ask if it's still worth keeping.`}
            </p>
          </section>
        )
      )}
      {info.kind !== 'custom' && <Checked card={card} />}
    </>
  );
}
