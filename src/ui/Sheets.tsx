import { useState } from 'react';
import { liveAccounts } from '../logic/accounts';
import { isFirstBudget, liveFlex } from '../logic/budget';
import { bestCard, buyKind, catMap, heldCards } from '../logic/cards';
import { addDays, fmtDay, isISODate } from '../logic/dates';
import { COLORS, ICONS } from '../logic/defaults';
import { crossedMilestones, jarSaved } from '../logic/jars';
import { learnRule, suggestCategory } from '../logic/merchants';
import { formatMoney, parseMoney, toInput } from '../logic/money';
import { parseQuickAdd, tidyName } from '../logic/quickAdd';
import { SOLO, type Account, type Bill, type Category, type ColorName, type Freq, type IconName, type Jar, type Tx } from '../logic/types';
import { newId } from '../storage/store';
import { useApp } from './App';
import { CatIcon, COLOR_VAR, Field, Icon, Seg, Sheet, Toggle } from './bits';
import { CardSheet, MovesSheet, PerkSheet } from './CardForms';
import { WhyCard } from './Cards';
import { DeleteButton, Form, MoneyInput } from './form';

export type SheetState =
  | null
  | { kind: 'quick' }
  | { kind: 'tx'; id: string }
  | { kind: 'category'; id?: string }
  | { kind: 'bill'; id?: string }
  | { kind: 'jar'; id?: string }
  | { kind: 'contribute'; jar_id: string; out?: boolean }
  | { kind: 'account'; id?: string }
  | { kind: 'card'; account_id: string }
  | { kind: 'perk'; account_id: string; perk: string }
  | { kind: 'moves' };

export function Sheets({ sheet }: { sheet: SheetState }) {
  if (!sheet) return null;
  const key = JSON.stringify(sheet);
  switch (sheet.kind) {
    case 'quick':
      return <QuickAdd key={key} />;
    case 'tx':
      return <TxSheet key={key} id={sheet.id} />;
    case 'category':
      return <CategorySheet key={key} id={sheet.id} />;
    case 'bill':
      return <BillSheet key={key} id={sheet.id} />;
    case 'jar':
      return <JarSheet key={key} id={sheet.id} />;
    case 'contribute':
      return <ContributeSheet key={key} jar_id={sheet.jar_id} out={sheet.out} />;
    case 'account':
      return <AccountSheet key={key} id={sheet.id} />;
    case 'card':
      return <CardSheet key={key} id={sheet.account_id} />;
    case 'perk':
      return <PerkSheet key={key} account_id={sheet.account_id} perk={sheet.perk} />;
    case 'moves':
      return <MovesSheet key={key} />;
  }
}

/* ---------- shared pieces ---------- */
const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;
const nextOrder = (rows: { order: number }[]) => rows.reduce((m, r) => Math.max(m, r.order + 1), 0);

function AccountChips({ value, onChange, label = 'From account', best }: { value: string | null; onChange: (id: string) => void; label?: string; best?: string }) {
  const { data } = useApp();
  const live = liveAccounts(data.accounts);
  // Paying: cards first, since one of them is usually the answer.
  const accounts = best === undefined ? live : [...live.filter((a) => a.card), ...live.filter((a) => !a.card)];
  if (accounts.length < 2) return null;
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips">
        {accounts.map((a) => (
          <button type="button" key={a.id} className={`chip${a.id === value ? ' hl' : ''}`} aria-pressed={a.id === value} onClick={() => onChange(a.id)}>
            {a.name}
            {a.id === best && <span className="k">best</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function IconPicker({ value, onChange, color }: { value: IconName; onChange: (v: IconName) => void; color: ColorName }) {
  return (
    <div className="field">
      <span>Icon</span>
      <div className="pickgrid">
        {ICONS.map((i) => (
          <button type="button" key={i} className="pick" aria-label={i} aria-pressed={i === value} onClick={() => onChange(i)} style={i === value ? { background: COLOR_VAR[color] } : undefined}>
            <Icon name={i} size={20} />
          </button>
        ))}
      </div>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: ColorName; onChange: (v: ColorName) => void }) {
  return (
    <div className="field">
      <span>Colour</span>
      <div className="pickgrid">
        {COLORS.map((c) => (
          <button type="button" key={c} className="swatch" aria-label={c} aria-pressed={c === value} style={{ background: COLOR_VAR[c] }} onClick={() => onChange(c)} />
        ))}
      </div>
    </div>
  );
}

/* ---------- Quick add ---------- */
function QuickAdd() {
  const { data, today, commit, close } = useApp();
  const accounts = liveAccounts(data.accounts);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [day, setDay] = useState(today);
  const [paidWith, setPaidWith] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const parsed = parseQuickAdd(text);
  const cats = liveFlex(data.categories).sort(byOrder);
  const incomeCat = data.categories.find((c) => c.kind === 'income' && !c.archived) ?? null;
  const sug = parsed && !parsed.income ? suggestCategory(parsed.merchant, data.rules, data.categories) : { category_id: null, source: null };
  const category = parsed?.income ? incomeCat?.id ?? null : picked ?? sug.category_id;
  const cat = data.categories.find((c) => c.id === category) ?? null;
  const catName = cat?.name;

  // Which card pays most, once it's clear what this is. A tap on another account always wins.
  const cards = heldCards(data.accounts);
  const advice =
    parsed && !parsed.income && (cat || !cats.length) && cards.length ? bestCard(cards, buyKind(parsed.merchant, cat), data.transactions, catMap(data.categories), today) : null;
  const usual = accounts.find((a) => a.id === data.settings.default_account_id)?.id ?? accounts[0]?.id ?? null;
  const account = paidWith ?? (data.settings.pick_card ? advice?.card.account.id : undefined) ?? usual;

  const submit = () => {
    setTried(true);
    if (!parsed) return;
    // Uncategorized spending would never reach a budget, so safe-to-spend would overstate.
    if (!parsed.income && !category && cats.length) return;
    const now = Date.now();
    const merchant = parsed.merchant || catName || (parsed.income ? 'Income' : 'Spending');
    const tx: Tx = {
      id: newId(),
      workspace_id: SOLO,
      date: day,
      amount_cents: parsed.income ? parsed.amount_cents : -parsed.amount_cents,
      merchant,
      category_id: category,
      account_id: account,
      kind: parsed.income ? 'income' : 'spend',
      created_at: now,
    };
    const rule = !parsed.income ? learnRule(SOLO, parsed.merchant, category, now) : null;
    commit({ put: { transactions: [tx], rules: rule ? [rule] : [] } }, `${merchant} ${formatMoney(tx.amount_cents, { sign: parsed.income ? 'always' : 'never' })} added`);
    close();
  };

  return (
    <Sheet title="Quick add" onClose={close}>
      <Form onSubmit={submit}>
        <label className="field">
          <span className="sr">What and how much</span>
          <input
            className="input big"
            autoFocus
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="done"
            placeholder="coffee 5.50"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {tried && !parsed ? (
            <em className="err">Add an amount, like "tacos 12" or "+612.40 paycheck".</em>
          ) : (
            <span className="small muted" style={{ fontWeight: 500 }}>
              {parsed ? (
                <>
                  <b className="num" style={{ color: parsed.income ? 'var(--good-text)' : 'var(--ink)' }}>
                    {formatMoney(parsed.income ? parsed.amount_cents : -parsed.amount_cents, { sign: parsed.income ? 'always' : 'auto' })}
                  </b>{' '}
                  {parsed.merchant || (parsed.income ? 'income' : 'spending')}
                  {catName ? ` · ${catName}` : ''}
                </>
              ) : (
                'Name and amount in any order. Start with + for income.'
              )}
            </span>
          )}
        </label>

        {!parsed?.income && (
          <div className="field">
            <span>Category</span>
            {tried && parsed && !category && <em className="err">Pick a category so it counts against a budget.</em>}
            <div className="chips tilt">
              {cats.map((c) => {
                const on = c.id === category;
                const tag = !picked && on && sug.source ? sug.source : null;
                return (
                  <button type="button" key={c.id} className={`chip${on ? ' hl' : ''}`} aria-pressed={on} onClick={() => setPicked(c.id)}>
                    <Icon name={c.icon} size={16} />
                    {c.name}
                    {tag && <span className={`k${tag === 'guess' ? ' guess' : ''}`}>{tag === 'learned' ? 'usual' : 'guess'}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <AccountChips value={account} onChange={setPaidWith} label={parsed?.income ? 'Into account' : 'Pay with'} best={advice?.card.account.id ?? (cards.length && !parsed?.income ? '' : undefined)} />
          {advice && parsed && <WhyCard advice={advice} cents={parsed.amount_cents} cards={cards} account_id={account} />}
        </div>

        <div className="field">
          <span>When</span>
          <div className="chips">
            {[today, addDays(today, -1)].map((d, i) => (
              <button type="button" key={d} className={`chip${d === day ? ' hl' : ''}`} aria-pressed={d === day} onClick={() => setDay(d)}>
                {i === 0 ? 'Today' : 'Yesterday'}
              </button>
            ))}
            {(() => {
              const other = day !== today && day !== addDays(today, -1);
              return (
                <label className={`chip${other ? ' hl' : ''}`} style={{ position: 'relative' }}>
                  {other ? fmtDay(day) : 'Other day…'}
                  <input
                    type="date"
                    aria-label="Pick a date"
                    max={today}
                    value={day}
                    onChange={(e) => isISODate(e.target.value) && setDay(e.target.value)}
                    style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', cursor: 'pointer' }}
                  />
                </label>
              );
            })()}
          </div>
        </div>

        <button type="submit" className="btn big">
          {parsed?.income ? 'Add income' : 'Add'}
          <span className="kbd" aria-hidden="true">Enter</span>
        </button>
      </Form>
    </Sheet>
  );
}

/* ---------- edit a transaction ---------- */
type Flow = 'out' | 'refund' | 'in';

function TxSheet({ id }: { id: string }) {
  const { data, today, commit, close } = useApp();
  const t = data.transactions.find((x) => x.id === id);
  const [amount, setAmount] = useState(t ? toInput(t.amount_cents) : '');
  const [merchant, setMerchant] = useState(t?.merchant ?? '');
  const [flow, setFlow] = useState<Flow>(!t ? 'out' : t.kind === 'income' ? 'in' : t.amount_cents > 0 ? 'refund' : 'out');
  const [category, setCategory] = useState(t?.category_id ?? null);
  const [account, setAccount] = useState(t?.account_id ?? null);
  const [date, setDate] = useState(t?.date ?? today);
  const [err, setErr] = useState<string | null>(null);
  if (!t) return null;
  const plain = t.kind === 'spend' || t.kind === 'income';
  const cats = data.categories.filter((c) => !c.archived && (flow === 'in' ? c.kind === 'income' : c.kind === 'flex')).sort(byOrder);
  const bill = data.bills.find((b) => b.id === t.bill_id);
  const jar = data.jars.find((j) => j.id === t.jar_id);

  const save = () => {
    const cents = parseMoney(amount);
    if (cents === null || cents <= 0) return setErr('Enter an amount above zero.');
    if (!isISODate(date)) return setErr('Pick a date.');
    const sign = plain ? (flow === 'out' ? -1 : 1) : Math.sign(t.amount_cents) || -1;
    const name = plain ? tidyName(merchant.trim()) || t.merchant : t.merchant;
    const next: Tx = {
      ...t,
      amount_cents: sign * cents,
      merchant: name,
      kind: plain ? (flow === 'in' ? 'income' : 'spend') : t.kind,
      category_id: plain ? (cats.some((c) => c.id === category) ? category : null) : t.category_id,
      account_id: account,
      date,
    };
    const learn = plain && flow !== 'in' && (name !== t.merchant || next.category_id !== t.category_id);
    const rule = learn ? learnRule(SOLO, name, next.category_id, Date.now()) : null;
    commit({ put: { transactions: [next], rules: rule ? [rule] : [] } }, 'Saved');
    close();
  };

  return (
    <Sheet title={plain ? 'Edit' : bill ? `${bill.name} payment` : jar ? `${jar.name} jar` : 'Edit'} onClose={close}>
      <Form onSubmit={save}>
        {plain && <Seg label="Type" value={flow} onChange={setFlow} options={[['out', 'Spent'], ['refund', 'Refund'], ['in', 'Income']]} />}
        <div className="two">
          <Field label="Amount" error={err}>
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Date">
            <input className="input" type="date" value={date} max={addDays(today, 366)} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {plain && (
          <Field label="Name">
            <input className="input" value={merchant} onChange={(e) => setMerchant(e.target.value)} autoComplete="off" />
          </Field>
        )}
        {plain && (
          <div className="field">
            <span>Category</span>
            <div className="chips">
              {cats.map((c) => (
                <button type="button" key={c.id} className={`chip${c.id === category ? ' hl' : ''}`} aria-pressed={c.id === category} onClick={() => setCategory(c.id)}>
                  <Icon name={c.icon} size={16} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <AccountChips value={account} onChange={setAccount} />
        {t.kind === 'bill' && <p className="tiny muted">Deleting this payment does not move the bill's due date back. Change it on the Bills tab if needed.</p>}
        <div className="actions">
          <DeleteButton
            label="Delete"
            onConfirm={() => {
              commit({ del: { transactions: [t.id] } }, `${t.merchant} deleted`);
              close();
            }}
          />
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}

/* ---------- category ---------- */
function CategorySheet({ id }: { id?: string }) {
  const { data, today, commit, close } = useApp();
  const c = data.categories.find((x) => x.id === id);
  const [name, setName] = useState(c?.name ?? '');
  const [budget, setBudget] = useState(c && c.budget_cents ? toInput(c.budget_cents) : '');
  const [icon, setIcon] = useState<IconName>(c?.icon ?? 'tag');
  const [color, setColor] = useState<ColorName>(c?.color ?? 'purple');
  const [err, setErr] = useState<string | null>(null);
  const income = c?.kind === 'income';

  const save = () => {
    if (!name.trim()) return setErr('Give it a name.');
    const cents = budget.trim() ? parseMoney(budget) : 0;
    if (cents === null || cents < 0) return setErr('Budget must be an amount, like 150.');
    const next: Category = c
      ? { ...c, name: name.trim(), budget_cents: income ? 0 : cents, icon, color }
      : { id: newId(), workspace_id: SOLO, name: name.trim(), kind: 'flex', icon, color, budget_cents: cents, order: nextOrder(liveFlex(data.categories)) };
    const starts = data.settings.started_on === null && isFirstBudget(data.categories, next);
    commit({ put: { categories: [next] }, settings: starts ? { started_on: today } : undefined }, c ? 'Saved' : `${next.name} added`);
    close();
  };

  const remove = () => {
    if (!c) return;
    const used = data.transactions.some((t) => t.category_id === c.id);
    commit(used ? { put: { categories: [{ ...c, archived: true }] } } : { del: { categories: [c.id] } }, `${c.name} removed`);
    close();
  };

  return (
    <Sheet title={c ? 'Edit category' : 'New category'} onClose={close}>
      <Form onSubmit={save}>
        <div className="row">
          <CatIcon icon={icon} color={color} size={20} />
          <label className="field grow">
            <span className="sr">Name</span>
            <input className="input" placeholder="Category name" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!c} autoComplete="off" />
          </label>
        </div>
        {!income && (
          <Field label="Monthly budget" error={err}>
            <MoneyInput value={budget} onChange={setBudget} placeholder="150" />
          </Field>
        )}
        {income && err && <em className="err">{err}</em>}
        <IconPicker value={icon} onChange={setIcon} color={color} />
        <ColorPicker value={color} onChange={setColor} />
        <div className="actions">
          {c && <DeleteButton label="Remove" onConfirm={remove} />}
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}

/* ---------- bill ---------- */
function BillSheet({ id }: { id?: string }) {
  const { data, today, commit, close } = useApp();
  const b = data.bills.find((x) => x.id === id);
  const accounts = liveAccounts(data.accounts);
  const [name, setName] = useState(b?.name ?? '');
  const [amount, setAmount] = useState(b ? toInput(b.amount_cents) : '');
  const [due, setDue] = useState(b?.next_due ?? addDays(today, 7));
  const [freq, setFreq] = useState<Freq>(b?.freq ?? 'monthly');
  const [account, setAccount] = useState<string | null>(b?.account_id ?? data.settings.default_account_id ?? accounts[0]?.id ?? null);
  const [icon, setIcon] = useState<IconName>(b?.icon ?? 'bolt');
  const [color, setColor] = useState<ColorName>(b?.color ?? 'blue');
  const [err, setErr] = useState<string | null>(null);

  const save = () => {
    if (!name.trim()) return setErr('Give it a name.');
    const cents = parseMoney(amount);
    if (cents === null || cents <= 0) return setErr('Enter an amount above zero.');
    if (!isISODate(due)) return setErr('Pick the next due date.');
    const base = { name: tidyName(name.trim()), amount_cents: cents, next_due: due, due_day: Number(due.slice(8)), freq, account_id: account, icon, color };
    const next: Bill = b ? { ...b, ...base } : { id: newId(), workspace_id: SOLO, order: nextOrder(data.bills), ...base };
    commit({ put: { bills: [next] } }, b ? 'Saved' : `${next.name} added`);
    close();
  };

  return (
    <Sheet title={b ? 'Edit bill' : 'New bill'} onClose={close}>
      <Form onSubmit={save}>
        <div className="row">
          <CatIcon icon={icon} color={color} size={20} />
          <label className="field grow">
            <span className="sr">Name</span>
            <input className="input" placeholder="Rent, phone, Netflix…" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!b} autoComplete="off" />
          </label>
        </div>
        <div className="two">
          <Field label="Amount" error={err}>
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Next due">
            <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <Seg label="Repeats" value={freq} onChange={setFreq} options={[['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']]} />
        <AccountChips value={account} onChange={setAccount} />
        <IconPicker value={icon} onChange={setIcon} color={color} />
        <ColorPicker value={color} onChange={setColor} />
        <div className="actions">
          {b && (
            <DeleteButton
              label="Remove"
              onConfirm={() => {
                commit({ put: { bills: [{ ...b, archived: true }] } }, `${b.name} removed`);
                close();
              }}
            />
          )}
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}

/* ---------- jar ---------- */
function JarSheet({ id }: { id?: string }) {
  const { data, commit, close } = useApp();
  const j = data.jars.find((x) => x.id === id);
  const [name, setName] = useState(j?.name ?? '');
  const [goal, setGoal] = useState(j ? toInput(j.goal_cents) : '');
  const [color, setColor] = useState<ColorName>(j?.color ?? 'gold');
  const live = data.jars.filter((x) => !x.archived);
  const [featured, setFeatured] = useState(j ? data.settings.featured_jar_id === j.id : !live.some((x) => x.id === data.settings.featured_jar_id));
  const [err, setErr] = useState<string | null>(null);
  const saved = j ? jarSaved(j.id, data.transactions) : 0;

  const save = () => {
    if (!name.trim()) return setErr('Give it a name.');
    const cents = parseMoney(goal);
    if (cents === null || cents <= 0) return setErr('Enter a goal above zero.');
    const next: Jar = j ? { ...j, name: tidyName(name.trim()), goal_cents: cents, color } : { id: newId(), workspace_id: SOLO, name: tidyName(name.trim()), goal_cents: cents, color, order: nextOrder(data.jars), created_at: Date.now() };
    const wasFeatured = data.settings.featured_jar_id === next.id;
    const settings = featured && !wasFeatured ? { featured_jar_id: next.id } : !featured && wasFeatured ? { featured_jar_id: null } : undefined;
    commit({ put: { jars: [next] }, settings }, j ? 'Saved' : `${next.name} jar started`);
    close();
  };

  return (
    <Sheet title={j ? 'Edit jar' : 'New jar'} onClose={close}>
      <Form onSubmit={save}>
        <Field label="Saving for">
          <input className="input" placeholder="Japan trip, new amp…" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!j} autoComplete="off" />
        </Field>
        <Field label="Goal" error={err}>
          <MoneyInput value={goal} onChange={setGoal} placeholder="500" />
        </Field>
        <ColorPicker value={color} onChange={setColor} />
        <div className="srow">
          <span>Show big on the Jars tab</span>
          <Toggle on={featured} onChange={setFeatured} label="Feature this jar" />
        </div>
        {j && saved > 0 && <p className="tiny muted">Removing keeps its {formatMoney(saved)} of moves in Activity. Take the money out first if you want it back in an account.</p>}
        <div className="actions">
          {j && (
            <DeleteButton
              label="Remove"
              onConfirm={() => {
                commit({ put: { jars: [{ ...j, archived: true }] }, settings: data.settings.featured_jar_id === j.id ? { featured_jar_id: null } : undefined }, `${j.name} removed`);
                close();
              }}
            />
          )}
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}

/* ---------- add to / take from a jar ---------- */
function ContributeSheet({ jar_id, out = false }: { jar_id: string; out?: boolean }) {
  const { data, today, commit, close, celebrate } = useApp();
  const jar = data.jars.find((j) => j.id === jar_id);
  const accounts = liveAccounts(data.accounts);
  const [dir, setDir] = useState<'add' | 'out'>(out ? 'out' : 'add');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState<string | null>(accounts.find((a) => a.id === data.settings.default_account_id)?.id ?? accounts[0]?.id ?? null);
  const [err, setErr] = useState<string | null>(null);
  if (!jar) return null;
  const saved = jarSaved(jar.id, data.transactions);

  const save = () => {
    const cents = parseMoney(amount);
    if (cents === null || cents <= 0) return setErr('Enter an amount above zero.');
    if (dir === 'out' && cents > saved) return setErr(`Only ${formatMoney(saved)} is in this jar.`);
    const tx: Tx = {
      id: newId(),
      workspace_id: SOLO,
      date: today,
      amount_cents: dir === 'add' ? -cents : cents,
      merchant: dir === 'add' ? `To ${jar.name}` : `From ${jar.name}`,
      category_id: null,
      account_id: account,
      kind: 'jar',
      jar_id: jar.id,
      created_at: Date.now(),
    };
    const hit = dir === 'add' ? crossedMilestones(saved, saved + cents, jar.goal_cents) : [];
    const top = hit[hit.length - 1];
    commit(
      { put: { transactions: [tx] } },
      top === 100 ? `${jar.name} is full! Goal reached.` : top ? `${jar.name} hit ${top}%!` : dir === 'add' ? `${formatMoney(cents)} into ${jar.name}` : `${formatMoney(cents)} out of ${jar.name}`,
    );
    if (dir === 'add') celebrate(top ? 'big' : 'coin');
    close();
  };

  const left = Math.max(0, jar.goal_cents - saved);
  return (
    <Sheet title={jar.name} onClose={close}>
      <Form onSubmit={save}>
        <p className="muted">
          <b className="num" style={{ color: 'var(--ink)' }}>{formatMoney(saved)}</b> saved of {formatMoney(jar.goal_cents, { whole: true })}
          {left > 0 ? ` · ${formatMoney(left)} to go` : ' · goal reached'}
        </p>
        <Seg label="Direction" value={dir} onChange={setDir} options={[['add', 'Add money'], ['out', 'Take out']]} />
        <Field label="Amount" error={err}>
          <MoneyInput value={amount} onChange={setAmount} autoFocus big placeholder="25" />
        </Field>
        {dir === 'add' && left > 0 && (
          <div className="chips">
            {[500, 2000, 5000].filter((c) => c < left).map((c) => (
              <button type="button" key={c} className="chip" onClick={() => setAmount(toInput(c))}>
                {formatMoney(c, { whole: true })}
              </button>
            ))}
            <button type="button" className="chip" onClick={() => setAmount(toInput(left))}>
              Fill it ({formatMoney(left)})
            </button>
          </div>
        )}
        <AccountChips value={account} onChange={setAccount} />
        <button type="submit" className="btn big">
          {dir === 'add' ? 'Drop it in' : 'Take it out'}
        </button>
      </Form>
    </Sheet>
  );
}

/* ---------- account ---------- */
const KIND_NAMES: [Account['kind'], string][] = [
  ['checking', 'Checking'],
  ['savings', 'Savings'],
  ['cash', 'Cash'],
  ['credit', 'Credit'],
];

function AccountSheet({ id }: { id?: string }) {
  const { data, commit, close } = useApp();
  const a = data.accounts.find((x) => x.id === id);
  const [name, setName] = useState(a?.name ?? '');
  const [kind, setKind] = useState<Account['kind']>(a?.kind ?? 'checking');
  const [opening, setOpening] = useState(a ? (a.opening_cents < 0 ? '-' : '') + toInput(a.opening_cents) : '');
  const [isDefault, setIsDefault] = useState(a ? data.settings.default_account_id === a.id : !data.settings.default_account_id);
  const [err, setErr] = useState<string | null>(null);

  const save = () => {
    if (!name.trim()) return setErr('Give it a name.');
    const cents = opening.trim() ? parseMoney(opening) : 0;
    if (cents === null) return setErr('Starting balance must be an amount, like 1200 or -300.');
    const next: Account = a ? { ...a, name: name.trim(), kind, opening_cents: cents } : { id: newId(), workspace_id: SOLO, name: name.trim(), kind, opening_cents: cents, order: nextOrder(data.accounts) };
    const was = data.settings.default_account_id === next.id;
    commit({ put: { accounts: [next] }, settings: isDefault && !was ? { default_account_id: next.id } : undefined }, a ? 'Saved' : `${next.name} added`);
    close();
  };

  const remove = () => {
    if (!a) return;
    const used = data.transactions.some((t) => t.account_id === a.id) || data.bills.some((b) => !b.archived && b.account_id === a.id);
    const other = liveAccounts(data.accounts).find((x) => x.id !== a.id)?.id ?? null;
    commit(
      { ...(used ? { put: { accounts: [{ ...a, archived: true }] } } : { del: { accounts: [a.id] } }), settings: data.settings.default_account_id === a.id ? { default_account_id: other } : undefined },
      `${a.name} removed`,
    );
    close();
  };

  return (
    <Sheet title={a ? 'Edit account' : 'New account'} onClose={close}>
      <Form onSubmit={save}>
        <Field label="Name">
          <input className="input" placeholder="Checking" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!a} autoComplete="off" />
        </Field>
        <Seg label="Kind" value={kind} onChange={setKind} options={KIND_NAMES} />
        <Field label="Starting balance" error={err}>
          <MoneyInput value={opening} onChange={setOpening} placeholder="0.00" />
        </Field>
        <p className="tiny muted" style={{ marginTop: -8 }}>Put a minus in front for money owed, like a card balance: -289.65</p>
        <div className="srow">
          <span>Use for new spending</span>
          <Toggle on={isDefault} onChange={setIsDefault} label="Default account" />
        </div>
        <div className="actions">
          {a && <DeleteButton label="Remove" onConfirm={remove} />}
          <button type="submit" className="btn">
            Save
          </button>
        </div>
      </Form>
    </Sheet>
  );
}
