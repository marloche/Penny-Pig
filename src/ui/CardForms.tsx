// Adding and editing cards, plus the perk and "move bills" sheets.
import { useState } from 'react';
import { liveAccounts } from '../logic/accounts';
import { CARD_FACTS, type KnownCard } from '../logic/cardFacts';
import { billMoves, firstMonth, heldCards, perkState, type Held } from '../logic/cards';
import { MONTHS, addMonths, fmtShort, isISODate } from '../logic/dates';
import { makeAccount } from '../logic/defaults';
import { formatMoney, parseMoney, sum, toInput } from '../logic/money';
import { tidyName } from '../logic/quickAdd';
import { SOLO, type Account, type CardInfo, type Cents, type ISODate, type WelcomeBonus } from '../logic/types';
import { newId } from '../storage/store';
import { useApp } from './App';
import { CatIcon, Field, Icon, Sheet, Toggle } from './bits';
import { Plastic, useLogPerk } from './Cards';
import { DeleteButton, Form, MoneyInput } from './form';

const whole = (cents: Cents) => formatMoney(cents, { whole: true });

/* ---------- month opened ---------- */
interface Opened {
  month: string;
  year: string;
}
const EMPTY: Opened = { month: '', year: '' };
const toOpened = (key: string): Opened => ({ year: key.slice(0, 4), month: key.slice(5) });
/** 'YYYY-MM', or null while it's unfinished or in the future. */
const openedKey = ({ month, year }: Opened, today: ISODate) => (month && year && `${year}-${month}` <= today.slice(0, 7) ? `${year}-${month}` : null);
const OPENED_ERR = "Pick the month you opened it. It's in the card's app.";

function OpenedPick({ value, onChange, name, label = 'Opened' }: { value: Opened; onChange: (v: Opened) => void; name: string; label?: string }) {
  const { today } = useApp();
  const thisYear = Number(today.slice(0, 4));
  return (
    <div className="row opened">
      <span className="grow small muted">{label}</span>
      <select className="select day mon" aria-label={`Month you opened ${name}`} value={value.month} onChange={(e) => onChange({ ...value, month: e.target.value })}>
        <option value="">Month</option>
        {MONTHS.map((m, i) => (
          <option key={m} value={String(i + 1).padStart(2, '0')}>
            {m.slice(0, 3)}
          </option>
        ))}
      </select>
      <select className="select day mon" aria-label={`Year you opened ${name}`} value={value.year} onChange={(e) => onChange({ ...value, year: e.target.value })}>
        <option value="">Year</option>
        {Array.from({ length: 25 }, (_, i) => String(thisYear - i)).map((y) => (
          <option key={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}

/** Asks once for any card added without its month. The fee and the yearly perks can't be dated until then. */
export function AskOpened({ cards }: { cards: Held[] }) {
  const { today, commit } = useApp();
  const missing = cards.filter((c) => !c.info.opened);
  const [picks, setPicks] = useState<Record<string, Opened>>({});
  const [err, setErr] = useState<string | null>(null);
  if (!missing.length) return null;
  const pick = (c: Held) => picks[c.account.id] ?? EMPTY;

  const save = () => {
    const touched = missing.filter((c) => pick(c).month || pick(c).year);
    const accounts = touched.flatMap((c) => {
      const opened = openedKey(pick(c), today);
      return opened ? [{ ...c.account, card: { ...c.info, opened } }] : [];
    });
    if (!accounts.length || accounts.length < touched.length) return setErr("Pick a month and a year that isn't in the future.");
    setErr(null);
    commit({ put: { accounts } }, 'Saved');
  };

  return (
    <section className="card stack">
      <h3>When did you open {missing.length === 1 ? missing[0].account.name : 'them'}?</h3>
      <p className="small muted">The fee and yearly perks run from that month, so I can't count them yet. It's in the card's app.</p>
      {missing.map((c) => (
        <OpenedPick key={c.account.id} label={c.account.name} name={c.facts.name} value={pick(c)} onChange={(o) => (setPicks({ ...picks, [c.account.id]: o }), setErr(null))} />
      ))}
      {err && <em className="err" role="alert">{err}</em>}
      <button type="button" className="btn" onClick={save}>
        Save
      </button>
    </section>
  );
}

/* ---------- a card of your own ---------- */
interface Own {
  name: string;
  rate: string;
  fee: string;
}
/** Percent and fee as stored, or what's wrong. "1.5" reads as 150 hundredths, the same way money does. */
function readOwn(o: Own): { rate_bp: number; fee_cents: Cents } | string {
  if (!o.name.trim()) return 'Give the card a name.';
  const rate_bp = parseMoney(o.rate.replace('%', ''));
  if (rate_bp === null || rate_bp < 0 || rate_bp > 2_500) return 'Percent back should be a number like 1.5.';
  const fee_cents = o.fee.trim() ? parseMoney(o.fee) : 0;
  if (fee_cents === null || fee_cents < 0) return 'The yearly fee should be an amount, or empty.';
  return { rate_bp, fee_cents };
}

function OwnFields({ value, onChange }: { value: Own; onChange: (v: Own) => void }) {
  return (
    <>
      <Field label="Name">
        <input className="input" placeholder="Store card, debit card…" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} autoComplete="off" maxLength={24} />
      </Field>
      <div className="two">
        <Field label="% back">
          <MoneyInput value={value.rate} onChange={(rate) => onChange({ ...value, rate })} placeholder="1.5" />
        </Field>
        <Field label="Yearly fee">
          <MoneyInput value={value.fee} onChange={(fee) => onChange({ ...value, fee })} placeholder="0" />
        </Field>
      </div>
    </>
  );
}

/* ---------- welcome bonus ---------- */
interface BonusDraft {
  on: boolean;
  spend: string;
  by: string;
  worth: string;
}
const NO_BONUS: BonusDraft = { on: false, spend: '', by: '', worth: '' };
const toDraft = (b: WelcomeBonus | undefined): BonusDraft => (b ? { on: true, spend: toInput(b.spend_cents), by: b.by, worth: toInput(b.worth_cents) } : NO_BONUS);
/** Most offers give 3 months. Only the month is known, so count from its first day: too early is safe, too late isn't. */
const usualEnd = (opened: string | null) => (opened ? addMonths(`${opened}-01`, 3) : '');

function readBonus(b: BonusDraft, opened: string | null): WelcomeBonus | string | undefined {
  if (!b.on) return undefined;
  const spend_cents = parseMoney(b.spend);
  if (!spend_cents || spend_cents < 0) return 'How much do you have to spend for the bonus?';
  const worth_cents = parseMoney(b.worth);
  if (!worth_cents || worth_cents < 0) return 'What is the bonus worth? 10,000 points count as $100.';
  const by = b.by || usualEnd(opened);
  if (!isISODate(by)) return 'Pick the last day to spend it.';
  return { spend_cents, worth_cents, by };
}

function BonusFields({ value, onChange, opened }: { value: BonusDraft; onChange: (v: BonusDraft) => void; opened: string | null }) {
  return (
    <>
      <div className="srow" style={{ padding: 0 }}>
        <span>
          <b>New card with a welcome bonus?</b>
          <span className="small muted" style={{ display: 'block' }}>
            I'll count toward it as you spend.
          </span>
        </span>
        <Toggle on={value.on} onChange={(on) => onChange({ ...value, on })} label="Welcome bonus" />
      </div>
      {value.on && (
        <>
          <div className="two">
            <Field label="Spend">
              <MoneyInput value={value.spend} onChange={(spend) => onChange({ ...value, spend })} placeholder="5000" />
            </Field>
            <Field label="To get">
              <MoneyInput value={value.worth} onChange={(worth) => onChange({ ...value, worth })} placeholder="750" />
            </Field>
          </div>
          <Field label="By">
            <input className="input" type="date" value={value.by || usualEnd(opened)} onChange={(e) => onChange({ ...value, by: e.target.value })} />
          </Field>
          <p className="tiny muted">10,000 points count as $100. The exact last day is in the card's app.</p>
        </>
      )}
    </>
  );
}

/* ---------- add cards ---------- */
const NEW = '';
interface Pick extends Opened, Own {
  on: boolean;
  /** An account you already have for this card, or a new one. */
  link: string;
}
type PickId = KnownCard | 'custom';

export function AddCards() {
  const { data, today, commit, go, from } = useApp();
  const have = heldCards(data.accounts).map((c) => c.info.kind);
  const spare = liveAccounts(data.accounts).filter((a) => a.kind === 'credit' && !a.card);
  const ids: PickId[] = [...(Object.keys(CARD_FACTS) as KnownCard[]).filter((k) => !have.includes(k)), 'custom'];
  const [picks, setPicks] = useState<Record<PickId, Pick>>(() => {
    const blank = (find: string): Pick => ({ on: false, ...EMPTY, name: '', rate: '', fee: '', link: find ? spare.find((a) => a.name.toLowerCase().includes(find))?.id ?? NEW : NEW });
    return { csp: blank('sapphire'), rhg: blank('robinhood'), custom: blank('') };
  });
  const [bonus, setBonus] = useState(NO_BONUS);
  const [bonusFor, setBonusFor] = useState<PickId | null>(null);
  const [err, setErr] = useState<{ at: PickId | 'bonus' | 'all'; text: string } | null>(null);
  const on = ids.filter((k) => picks[k].on);
  const target = bonusFor && on.includes(bonusFor) ? bonusFor : on[0];
  const set = (k: PickId, patch: Partial<Pick>) => {
    setPicks((p) => ({ ...p, [k]: { ...p[k], ...patch } }));
    setErr(null);
  };
  const nameOf = (k: PickId) => (k === 'custom' ? picks.custom.name.trim() || 'Other card' : CARD_FACTS[k].short);
  const back = () => go(from === 'cards' ? 'cards' : from === 'settings' ? 'settings' : 'home');

  const save = () => {
    if (!on.length) return setErr({ at: 'all', text: 'Tick the cards you have.' });
    const accounts: Account[] = [];
    let order = data.accounts.reduce((m, a) => Math.max(m, a.order + 1), 0);
    for (const k of on) {
      const p = picks[k];
      const own = k === 'custom' ? readOwn(p) : {};
      if (typeof own === 'string') return setErr({ at: k, text: own });
      const opened = openedKey(p, today);
      if (!opened) return setErr({ at: k, text: OPENED_ERR });
      const card: CardInfo = { kind: k, opened, since: firstMonth(data.transactions, p.link, today), uses: [], ...own };
      const old = spare.find((a) => a.id === p.link);
      if (old && accounts.some((a) => a.id === old.id)) return setErr({ at: k, text: `${old.name} is already used for another card.` });
      accounts.push(old ? { ...old, card } : { ...makeAccount(SOLO, newId(), k === 'custom' ? tidyName(p.name) : CARD_FACTS[k].short, 'credit', 0, order++), card });
    }
    if (target) {
      const b = readBonus(bonus, openedKey(picks[target], today));
      if (typeof b === 'string') return setErr({ at: 'bonus', text: b });
      if (b) accounts[on.indexOf(target)].card!.bonus = b;
    }
    commit({ put: { accounts } }, accounts.length === 1 ? `${accounts[0].name} added` : `${accounts.length} cards added`);
    go('cards');
  };

  return (
    <main className="setup">
      <div className="shead">
        <button type="button" className="iconbtn" aria-label="Back" onClick={back}>
          <Icon name="back" />
        </button>
      </div>
      <h1>{have.length ? 'Add another card' : 'Which cards do you have?'}</h1>
      <p className="lead">{ids.length > 1 ? 'I know their rules, so I can do the rest.' : 'Tell me what it pays, and I can do the rest.'}</p>

      <section className="card pickcards">
        {ids.map((k) => {
          const p = picks[k];
          const facts = k === 'custom' ? null : CARD_FACTS[k];
          const title = facts?.name ?? 'Another card';
          return (
            <div className="pickcard" key={k}>
              <button type="button" role="checkbox" aria-checked={p.on} className="checkrow" onClick={() => set(k, { on: !p.on })}>
                <span className="check">{p.on && <Icon name="check" size={18} />}</span>
                <Plastic color={facts?.color ?? 'purple'} />
                <span className="grow">
                  <b>{title}</b>
                  <span className="small muted">{facts ? (facts.fee_for ? `${whole(facts.fee_cents)} a year for ${facts.fee_for}` : `${facts.issuer} · ${whole(facts.fee_cents)} a year`) : 'Name, % back and fee'}</span>
                </span>
              </button>
              {p.on && (
                <div className="stack more">
                  {k === 'custom' && <OwnFields value={p} onChange={(o) => set(k, o)} />}
                  <OpenedPick name={title} value={p} onChange={(o) => set(k, o)} />
                  {spare.length > 0 && (
                    <label className="row opened">
                      <span className="grow small muted">Account</span>
                      <select className="select day acct" value={p.link} onChange={(e) => set(k, { link: e.target.value })}>
                        <option value={NEW}>New account</option>
                        {spare.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {err?.at === k && <em className="err" role="alert">{err.text}</em>}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="card stack">
        <BonusFields value={bonus} onChange={(b) => (setBonus(b), setErr(null))} opened={target ? openedKey(picks[target], today) : null} />
        {bonus.on && on.length > 1 && (
          <div className="field">
            <span>On which card?</span>
            <div className="chips roomy">
              {on.map((k) => (
                <button type="button" key={k} className={`chip${k === target ? ' hl' : ''}`} aria-pressed={k === target} onClick={() => setBonusFor(k)}>
                  {nameOf(k)}
                </button>
              ))}
            </div>
          </div>
        )}
        {err?.at === 'bonus' && <em className="err" role="alert">{err.text}</em>}
      </section>

      <div className="spacer" />
      {err?.at === 'all' && <em className="err center" role="alert">{err.text}</em>}
      <p className="small muted center">I never ask for a card number.</p>
      <button type="button" className="btn big" onClick={save}>
        Done
      </button>
    </main>
  );
}

/* ---------- edit a card ---------- */
export function CardSheet({ id }: { id: string }) {
  const { data, today, commit, close, go } = useApp();
  const held = heldCards(data.accounts).find((c) => c.account.id === id);
  const info = held?.info;
  const custom = info?.kind === 'custom';
  const [own, setOwn] = useState<Own>({ name: held?.account.name ?? '', rate: toInput(info?.rate_bp ?? 0), fee: info?.fee_cents ? toInput(info.fee_cents) : '' });
  const [opened, setOpened] = useState<Opened>(info?.opened ? toOpened(info.opened) : EMPTY);
  const [bonus, setBonus] = useState(toDraft(info?.bonus));
  const [err, setErr] = useState<string | null>(null);
  if (!held || !info) return null;
  const { account } = held;

  const save = () => {
    const name = own.name.trim();
    if (!name) return setErr('Give the card a name.');
    const extra = custom ? readOwn(own) : {};
    if (typeof extra === 'string') return setErr(extra);
    const month = openedKey(opened, today);
    // Still unknown is fine if it was before: a new name shouldn't have to wait for it.
    if (!month && (info.opened || opened.month || opened.year)) return setErr(OPENED_ERR);
    const b = readBonus(bonus, month);
    if (typeof b === 'string') return setErr(b);
    const { bonus: _old, ...rest } = info;
    commit({ put: { accounts: [{ ...account, name, card: { ...rest, ...extra, opened: month, ...(b && { bonus: b }) } }] } }, 'Saved');
    close();
  };

  // The account stays if anything was logged on it: only the card part goes.
  const remove = () => {
    const used = data.transactions.some((t) => t.account_id === id) || data.bills.some((b) => b.account_id === id) || data.settings.default_account_id === id;
    const { card: _card, ...plain } = account;
    commit(used ? { put: { accounts: [plain] } } : { del: { accounts: [id] } }, `${account.name} is off your cards`);
    close();
    go('cards');
  };

  return (
    <Sheet title={`Edit ${account.name}`} onClose={close}>
      <Form onSubmit={save}>
        {custom ? (
          <OwnFields value={own} onChange={setOwn} />
        ) : (
          <Field label="Name">
            <input className="input" value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} autoComplete="off" maxLength={24} />
          </Field>
        )}
        <OpenedPick name={account.name} value={opened} onChange={setOpened} />
        <BonusFields value={bonus} onChange={setBonus} opened={openedKey(opened, today)} />
        {err && <em className="err" role="alert">{err}</em>}
        <div className="actions">
          <DeleteButton label="Remove" onConfirm={remove} />
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}

/* ---------- one perk ---------- */
export function PerkSheet({ account_id, perk: perkId }: { account_id: string; perk: string }) {
  const { data, today, commit, close, open } = useApp();
  const log = useLogPerk();
  const card = heldCards(data.accounts).find((c) => c.account.id === account_id);
  const perk = card?.facts.perks.find((p) => p.id === perkId);
  const state = card && perk ? perkState(card, perk, today) : null;
  const [amount, setAmount] = useState(toInput(state?.left ?? 0));
  const [err, setErr] = useState<string | null>(null);
  if (!card || !perk || !state) return null;
  const mine = card.info.uses.filter((u) => u.perk === perk.id);
  const last = mine[mine.length - 1];
  const asks = perk.kind === 'credit' && !perk.fixed;

  const save = () => {
    const cents = perk.kind === 'switch' ? 0 : asks ? parseMoney(amount) : state.left;
    if (cents === null || (asks && cents <= 0)) return setErr('Enter the amount you got back.');
    if (cents > state.left) return setErr(`It pays up to ${whole(state.left)}.`);
    log({ card, perk, state }, cents);
    close();
  };
  const undo = () => {
    commit({ put: { accounts: [{ ...card.account, card: { ...card.info, uses: card.info.uses.filter((u) => u !== last) } }] } }, `${perk.name}: taken back`);
    close();
  };

  return (
    <Sheet title={perk.name} onClose={close}>
      <Form onSubmit={save}>
        <p>{perk.how}</p>
        {last && (
          <p className="small muted">
            {perk.kind === 'switch' ? 'Turned on' : 'Last used'} {fmtShort(last.date)}, {last.date.slice(0, 4)}
            {last.amount_cents > 0 && ` for ${whole(last.amount_cents)}`}.
          </p>
        )}
        {state.status === 'open' && asks && (
          <Field label="How much came back?" error={err}>
            <MoneyInput value={amount} onChange={setAmount} big />
          </Field>
        )}
        {state.status === 'open' && (
          <button type="submit" className="btn big">
            {perk.kind === 'switch' ? "It's on" : 'Used it'}
          </button>
        )}
        {state.status === 'locked' && (
          <button type="button" className="btn big" onClick={() => open({ kind: 'perk', account_id, perk: perk.needs! })}>
            Turn on DashPass first
          </button>
        )}
        {last && (
          <button type="button" className="btn plain" onClick={undo}>
            {perk.kind === 'switch' ? "It isn't on" : 'Take back the last one'}
          </button>
        )}
        <a className="srclink" style={{ margin: 0 }} href={card.facts.url} target="_blank" rel="noopener noreferrer">
          Card rules on {card.facts.site}
          <span aria-hidden="true"> ›</span>
        </a>
      </Form>
    </Sheet>
  );
}

/* ---------- bills on a better card ---------- */
export function MovesSheet() {
  const { data, today, commit, close } = useApp();
  // Kept as it was when the sheet opened, so a switched bill stays in the list and can be switched back.
  const [moves] = useState(() => billMoves(data.bills, heldCards(data.accounts), today));
  const accountName = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? 'No account';
  return (
    <Sheet title="Bills on the best card" onClose={close}>
      {moves.length === 0 ? (
        <p className="muted">Every bill that can earn is already on its best card.</p>
      ) : (
        <>
          <p>Change the card on the company's own site first, then tick it here. Skip any that add a fee for cards.</p>
          <div className="stack">
            {moves.map(({ bill, to, gain }) => {
              const now = data.bills.find((b) => b.id === bill.id);
              if (!now) return null;
              const on = now.account_id === to.account.id;
              return (
                <button
                  type="button"
                  key={bill.id}
                  role="checkbox"
                  aria-checked={on}
                  className="checkrow chore"
                  onClick={() => commit({ put: { bills: [{ ...now, account_id: on ? bill.account_id : to.account.id }] } })}
                >
                  <span className="check">{on && <Icon name="check" size={18} />}</span>
                  <CatIcon icon={bill.icon} color={bill.color} />
                  <span className="grow">
                    <b>{bill.name}</b>
                    <span className="small muted">
                      {accountName(bill.account_id)} → {to.account.name}
                    </span>
                  </span>
                  <span className="num good">+{whole(gain)}</span>
                </button>
              );
            })}
          </div>
          <p className="small muted">
            All of them together: about <span className="num">{whole(sum(moves.map((m) => m.gain)))}</span> a year.
          </p>
          <button type="button" className="btn big" onClick={close}>
            Done
          </button>
        </>
      )}
    </Sheet>
  );
}
