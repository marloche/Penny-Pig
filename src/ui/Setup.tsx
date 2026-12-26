import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { upcomingBills } from '../logic/bills';
import { budgetSpan, liveFlex, safeToSpend } from '../logic/budget';
import { addMonths, daysInMonth, fmtShort, relDays, startOfMonth } from '../logic/dates';
import { buildDemo, keptPrefs } from '../logic/demo';
import { formatMoney, parseMoney, roughMoney, sum, toInput } from '../logic/money';
import {
  BILL_IDEAS, FLEX, JAR_IDEAS, QUESTIONS, STEPS, billsTotal, checkAnswer, clearAnswer, currentDraft, finishSetup, leftToSpend,
  shouldInstallFirst, splitBudget, splitTotal, type BillDraft, type Question, type SetupDraft,
} from '../logic/setup';
import { TIP_GROUPS } from '../logic/taxTips';
import type { Cents, StarterKey } from '../logic/types';
import { newId, store } from '../storage/store';
import { useApp } from './App';
import { CatIcon, Field, Gauge, Icon, JarArt, Penny, Sheet } from './bits';
import { How } from './How';
import { RestoreButton } from './Restore';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** First-run setup. Every answer is saved as it is typed, so leaving halfway loses nothing. */
export function Setup({ onReady }: { onReady: () => void }) {
  const { data, today, go, celebrate } = useApp();
  const d = currentDraft(data.settings);
  const [installFirst, setInstallFirst] = useState(false);
  const [helping, setHelping] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = (draft: SetupDraft) => {
    setErr(null);
    store.apply({ settings: { setup_draft: draft } });
  };
  const edit = (patch: Partial<SetupDraft>) => save({ ...d, ...patch });

  const demo = () => {
    const sample = buildDemo(today, newId, Date.now());
    go('home');
    store.replace({ ...sample, settings: { ...sample.settings, ...keptPrefs(store.data.settings) } });
  };
  const finish = (draft: SetupDraft) => {
    onReady();
    go('home');
    store.replace(finishSetup(draft, store.data.settings, today, newId, Date.now()));
    celebrate('big');
  };
  const leave = (draft: SetupDraft, q: Question) => (q === 'jar' ? finish(draft) : save({ ...draft, step: STEPS[STEPS.indexOf(q) + 1] }));
  const next = (q: Question) => {
    const problem = checkAnswer(d, q);
    if (problem) setErr(problem);
    else leave(d, q);
  };

  if (d.step === 'hi' && installFirst) return <InstallFirst onStay={() => edit({ step: 'how' })} />;

  if (d.step === 'hi')
    return (
      <main className="setup">
        <div className="spacer" />
        <div className="center">
          <Penny size={170} mood="happy" />
        </div>
        <Title center>Hi, I'm Penny!</Title>
        <p className="lead center">I tell you what's safe to spend today, so you never have to do the math.</p>
        <div className="spacer" />
        {err && <Problem text={err} />}
        <button type="button" className="btn big" onClick={() => (shouldInstallFirst(navigator as Navigator & { standalone?: boolean }) ? setInstallFirst(true) : edit({ step: 'how' }))}>
          Let's go
        </button>
        <button type="button" className="btn big ghost" onClick={demo}>
          Look around with demo data
        </button>
        <div className="center">
          <RestoreButton className="linkbtn tall" onError={setErr}>
            I have a backup
          </RestoreButton>
        </div>
      </main>
    );

  if (d.step === 'how')
    return (
      <main className="setup" key="how">
        <div className="shead">
          <BackButton onClick={() => edit({ step: 'hi' })} />
        </div>
        <Title>Here's how I work</Title>
        <How />
        <div className="spacer" />
        <button type="button" className="btn big" onClick={() => edit({ step: 'you' })}>
          Got it, set me up
        </button>
      </main>
    );

  const q = d.step;
  const at = QUESTIONS.indexOf(q) + 1;
  const body: Record<Question, () => ReactNode> = {
    you: () => (
      <>
        <Title>What should I call you?</Title>
        <input
          className="input big"
          aria-label="Your name"
          placeholder="Your name"
          autoComplete="given-name"
          enterKeyHint="next"
          maxLength={24}
          value={d.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
        <div className="stack" style={{ marginTop: 8 }}>
          <h2>What fits you?</h2>
          <p className="lead sm">Pick any. This chooses your tax tips.</p>
          <div className="chips roomy">
            {TIP_GROUPS.map((g) => {
              const on = d.tip_for.includes(g.id);
              return (
                <Chip key={g.id} on={on} onClick={() => edit({ tip_for: TIP_GROUPS.map((x) => x.id).filter((id) => (id === g.id ? !on : d.tip_for.includes(id))) })}>
                  {g.name}
                </Chip>
              );
            })}
          </div>
        </div>
        <div className="spacer" />
        <p className="small muted center">No sign-up and no password. Everything stays on this phone.</p>
      </>
    ),
    money: () => <MoneyStep d={d} edit={edit} />,
    bills: () => <BillsStep d={d} edit={edit} />,
    budget: () => <BudgetStep d={d} edit={edit} days={daysInMonth(today)} onHelp={() => setHelping(true)} />,
    jar: () => <JarStep d={d} edit={edit} />,
  };

  return (
    <>
      <main key={q}>
        <form
          className="setup"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            next(q);
          }}
        >
          <div className="shead">
            <BackButton onClick={() => edit({ step: STEPS[STEPS.indexOf(q) - 1] })} />
            <div className="steps" role="img" aria-label={`Question ${at} of ${QUESTIONS.length}`}>
              {QUESTIONS.map((x, i) => (
                <i key={x} className={i < at ? 'on' : ''} />
              ))}
            </div>
            <button type="button" className="linkbtn tall" onClick={() => leave(clearAnswer(d, q, data.settings), q)}>
              Skip
            </button>
          </div>
          {body[q]()}
          {err && <Problem text={err} />}
          <button type="submit" className="btn big">
            {q === 'jar' ? 'Finish' : 'Next'}
          </button>
        </form>
      </main>
      {helping && (
        <HelpSheet
          bills={d.bills}
          onClose={() => setHelping(false)}
          onUse={(cents) => {
            edit(budgetFrom(toInput(cents)));
            setHelping(false);
          }}
        />
      )}
    </>
  );
}

/* ---------- pieces ---------- */
/** Takes focus as each screen opens, so VoiceOver starts at the top and an open keyboard closes. */
function Title({ center, children }: { center?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className={center ? 'center' : undefined}>
      {children}
    </h1>
  );
}

const Problem = ({ text }: { text: string }) => (
  <em className="err" role="alert">
    {text}
  </em>
);

const BackButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="iconbtn" aria-label="Back" onClick={onClick}>
    <Icon name="back" />
  </button>
);

const Chip = ({ on, icon, onClick, children }: { on?: boolean; icon?: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={`chip${on ? ' hl' : ''}`} aria-pressed={on} onClick={onClick}>
    {icon && <Icon name={icon} size={16} />}
    {children}
  </button>
);

/** An amount box with the dollar sign drawn in, so nobody has to type it. */
function Dollars({ value, onChange, label, className = '', placeholder = '0.00' }: { value: string; onChange: (v: string) => void; label: string; className?: string; placeholder?: string }) {
  return (
    <span className={`amt ${className}`}>
      <b aria-hidden="true">$</b>
      <input className="input num" inputMode="decimal" autoComplete="off" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}

function InstallFirst({ onStay }: { onStay: () => void }) {
  return (
    <main className="setup" key="install">
      <div className="spacer" />
      <div className="center">
        <Penny size={120} mood="smile" />
      </div>
      <Title center>Put me on your Home Screen first</Title>
      <ol className="card stack howto">
        <li className="row">
          <span className="nb">1</span>
          <span className="grow">
            Tap <b>Share</b> in Safari's menu
          </span>
          <Icon name="share" size={22} />
        </li>
        <li className="row">
          <span className="nb">2</span>
          <span className="grow">
            Pick <b>Add to Home Screen</b>
          </span>
          <Icon name="plus" size={22} />
        </li>
        <li className="row">
          <span className="nb">3</span>
          <span className="grow">Open me there to set up</span>
          <Icon name="home" size={22} />
        </li>
      </ol>
      <p className="small muted center">Safari and your Home Screen keep separate data. Anything you enter here would not move over.</p>
      <div className="spacer" />
      <button type="button" className="btn big plain" onClick={onStay}>
        Stay in Safari anyway
      </button>
    </main>
  );
}

interface StepProps {
  d: SetupDraft;
  edit: (patch: Partial<SetupDraft>) => void;
}

function MoneyStep({ d, edit }: StepProps) {
  const set = (i: number, patch: Partial<SetupDraft['accounts'][number]>) => edit({ accounts: d.accounts.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  return (
    <>
      <Title>What do you pay with?</Title>
      <p className="lead">Balances are optional. They don't change your daily number.</p>
      <section className="card stack">
        {d.accounts.map((a, i) => (
          <div className="row acct" key={a.name}>
            <button type="button" className="checkrow" role="checkbox" aria-checked={a.on} onClick={() => set(i, { on: !a.on })}>
              <span className="check">{a.on && <Icon name="check" size={18} />}</span>
              <span>
                <b>{a.name}</b>
                {a.on && a.kind === 'credit' && <span className="small muted owed">what you owe</span>}
              </span>
            </button>
            {a.on && <Dollars label={a.kind === 'credit' ? `What you owe on ${a.name}` : `${a.name} balance`} value={a.opening} onChange={(opening) => set(i, { opening })} />}
          </div>
        ))}
      </section>
      <p className="small muted">Purchases use the first one unless you pick another.</p>
      <div className="spacer" />
    </>
  );
}

function BillsStep({ d, edit }: StepProps) {
  const set = (id: string, patch: Partial<BillDraft>) => edit({ bills: d.bills.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const remove = (id: string) => edit({ bills: d.bills.filter((b) => b.id !== id) });
  const add = (b: Pick<BillDraft, 'idea' | 'name' | 'icon' | 'color'>) => edit({ bills: [...d.bills, { ...b, id: newId(), amount: '', day: 1 }] });
  return (
    <>
      <Title>Which bills do you pay?</Title>
      <p className="lead">Tap the ones you have. They show up on Home before they're due.</p>
      <div className="chips roomy">
        {BILL_IDEAS.map((b) => {
          const mine = d.bills.find((x) => x.idea === b.idea);
          return (
            <Chip key={b.idea} icon={b.icon} on={!!mine} onClick={() => (mine ? remove(mine.id) : add(b))}>
              {b.name}
            </Chip>
          );
        })}
        <button type="button" className="chip" onClick={() => add({ idea: 'other', name: '', icon: 'tag', color: 'blue' })}>
          <Icon name="plus" size={16} />
          Other
        </button>
      </div>
      {d.bills.length > 0 && (
        <section className="card billset">
          {d.bills.map((b) => {
            const name = b.name.trim() || 'This bill';
            const cost = (
              <>
                <Dollars className="m" label={`${name} amount`} value={b.amount} onChange={(amount) => set(b.id, { amount })} />
                <select className="select day" aria-label={`${name} is due on the`} value={b.day} onChange={(e) => set(b.id, { day: Number(e.target.value) })}>
                  {DAYS.map((n) => (
                    <option key={n} value={n}>
                      {ordinal(n)}
                    </option>
                  ))}
                </select>
              </>
            );
            return b.idea === 'other' ? (
              <div className="stack" key={b.id}>
                <div className="row">
                  <CatIcon icon={b.icon} color={b.color} />
                  <input className="input grow billname" aria-label="Bill name" placeholder="Bill name" autoComplete="off" autoFocus={!b.name && !b.amount} value={b.name} onChange={(e) => set(b.id, { name: e.target.value })} />
                  <button type="button" className="iconbtn" aria-label={`Remove ${name}`} onClick={() => remove(b.id)}>
                    <Icon name="x" size={18} />
                  </button>
                </div>
                <div className="row">
                  <span className="grow" />
                  {cost}
                </div>
              </div>
            ) : (
              <div className="row" key={b.id}>
                <CatIcon icon={b.icon} color={b.color} />
                <b className="grow ell">{b.name}</b>
                {cost}
              </div>
            );
          })}
          <div className="cardh sum">
            <span className="label">Every month</span>
            <span className="num">{formatMoney(billsTotal(d.bills))}</span>
          </div>
        </section>
      )}
      {d.bills.length > 0 && <p className="small muted">Not sure of a day? Leave it on the 1st and change it later on the Bills tab.</p>}
      <div className="spacer" />
    </>
  );
}

/** A new monthly number, shared out again. Clearing it clears the split. */
const budgetFrom = (text: string): Pick<SetupDraft, 'budget' | 'split'> => {
  const cents = parseMoney(text);
  return { budget: text, split: cents !== null && cents > 0 ? splitBudget(cents) : {} };
};

function BudgetStep({ d, edit, days, onHelp }: StepProps & { days: number; onHelp: () => void }) {
  const total = splitTotal(d.split);
  const setPart = (key: StarterKey, text: string) => {
    const split = { ...d.split, [key]: text };
    edit({ split, budget: toInput(splitTotal(split)) });
  };
  const nudge = (key: StarterKey, by: Cents) => setPart(key, toInput(Math.max(0, (parseMoney(d.split[key] ?? '') ?? 0) + by)));
  return (
    <>
      <Title>How much can you spend in a month?</Title>
      <p className="lead">Food, fun, getting around. Not bills or savings.</p>
      <div className="row">
        <Dollars className="bigamt" label="Monthly spending" placeholder="600" value={d.budget} onChange={(text) => edit(budgetFrom(text))} />
        <button type="button" className="btn ghost" onClick={onHelp}>
          Help me
        </button>
      </div>
      {Object.keys(d.split).length > 0 && (
        <>
          <section className="card billset">
            <p className="label">I split it up. Change anything.</p>
            {FLEX.map((t) => (
              <div className="row" key={t.starter}>
                <CatIcon icon={t.icon} color={t.color} />
                <b className="grow">{t.name}</b>
                <button type="button" className="pm" aria-label={`$5 less for ${t.name}`} onClick={() => nudge(t.starter, -500)}>
                  −
                </button>
                <span className="amtn num">
                  <span aria-hidden="true">$</span>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label={`${t.name} a month`}
                    style={{ width: `calc(${Math.max(1, (d.split[t.starter] ?? '').length)}ch + 2px)` }}
                    value={d.split[t.starter] ?? ''}
                    onChange={(e) => setPart(t.starter, e.target.value)}
                  />
                </span>
                <button type="button" className="pm" aria-label={`$5 more for ${t.name}`} onClick={() => nudge(t.starter, 500)}>
                  +
                </button>
              </div>
            ))}
          </section>
          <div className="row perday">
            <Penny size={58} mood="happy" />
            <p className="grow">
              That's about <b className="num">{roughMoney(Math.floor(total / days))}</b> a day.
            </p>
          </div>
        </>
      )}
      <div className="spacer" />
    </>
  );
}

function HelpSheet({ bills, onClose, onUse }: { bills: BillDraft[]; onClose: () => void; onUse: (cents: Cents) => void }) {
  const [income, setIncome] = useState('');
  const [saving, setSaving] = useState('');
  const owed = billsTotal(bills);
  const money_in = parseMoney(income);
  const put_away = saving.trim() ? parseMoney(saving) : 0;
  const sums = money_in !== null && money_in > 0 && put_away !== null && put_away >= 0 ? leftToSpend(money_in, owed, put_away) : null;
  return (
    <Sheet title="Let's work it out" onClose={onClose}>
      <div className="row calc">
        <span className="grow">
          <b>Money in</b>
          <span className="small muted">a usual month, after tax</span>
        </span>
        <Dollars className="m" label="Money in, a usual month after tax" placeholder="1400" value={income} onChange={setIncome} />
      </div>
      <div className="row calc">
        <span className="grow">
          <b>− Bills</b>
          <span className="small muted">{bills.length === 0 ? 'none added yet' : bills.length === 1 ? 'the one you just added' : `the ${bills.length} you just added`}</span>
        </span>
        <span className="num">{formatMoney(owed)}</span>
      </div>
      <div className="row calc">
        <span className="grow">
          <b>− Saving</b>
          <span className="small muted">what you want to put away</span>
        </span>
        <Dollars className="m" label="What you want to put away" placeholder="0" value={saving} onChange={setSaving} />
      </div>
      <div className="row calc out" role="status">
        <b className="grow">= Left to spend</b>
        <span className={`num${sums && sums.left < 0 ? ' bad' : ''}`}>{sums ? formatMoney(sums.left) : '–'}</span>
      </div>
      <p className="small muted">
        {sums && sums.use === 0
          ? 'Bills and saving take all of it. Try saving less, or check the bill amounts.'
          : "Pay changes a lot? Use a low month. I only use this to work out the number and don't keep it."}
      </p>
      <button type="button" className="btn big" disabled={!sums || sums.use === 0} onClick={() => sums && onUse(sums.use)}>
        {sums && sums.use > 0 ? `Use ${formatMoney(sums.use, { whole: true })}` : 'Use this'}
      </button>
    </Sheet>
  );
}

function JarStep({ d, edit }: StepProps) {
  const jar = d.jar;
  const pick = (idea: string, name: string) => edit({ jar: jar?.idea === idea ? null : { idea, name, goal: jar?.goal ?? '' } });
  return (
    <>
      <Title>Saving up for something?</Title>
      <p className="lead">Start a jar. I cheer at 25, 50, 75 and 100%.</p>
      <div className="chips roomy">
        {JAR_IDEAS.map((j) => (
          <Chip key={j.idea} icon={j.icon} on={jar?.idea === j.idea} onClick={() => pick(j.idea, j.name)}>
            {j.name}
          </Chip>
        ))}
        <Chip icon="plus" on={jar?.idea === 'other'} onClick={() => pick('other', '')}>
          Something else
        </Chip>
      </div>
      {jar && (
        <section className="card feat">
          <JarArt fraction={0} size={112} />
          <div className="grow stack">
            <Field label="Name">
              <input className="input" placeholder="New amp" autoComplete="off" value={jar.name} onChange={(e) => edit({ jar: { ...jar, name: e.target.value } })} />
            </Field>
            <Field label="Goal">
              <Dollars label="Goal" placeholder="400" value={jar.goal} onChange={(goal) => edit({ jar: { ...jar, goal } })} />
            </Field>
          </div>
        </section>
      )}
      <div className="spacer" />
    </>
  );
}

/* ---------- the last screen: real numbers from the answers ---------- */
export function Ready({ onDone }: { onDone: (then: 'home' | 'quick' | 'budgets') => void }) {
  const { data, today } = useApp();
  const { name, started_on } = data.settings;
  const s = safeToSpend(data.categories, data.transactions, today, started_on);
  const span = budgetSpan(today, started_on);
  const full = sum(liveFlex(data.categories).map((c) => c.budget_cents));
  const hasBudget = s.status !== 'setup';
  const bill = upcomingBills(data.bills)[0];
  const jar = data.jars[0];
  const days = `${span.days} day${span.days === 1 ? '' : 's'}`;
  return (
    <main className="setup">
      <Title center>{name ? `You're all set, ${name}!` : "You're all set!"}</Title>
      <section className="card">
        {hasBudget ? (
          <>
            <div className="cardh">
              <span className="label">Safe to spend today</span>
              <span className="label">{s.days_left === 1 ? 'last day' : `${s.days_left} days left`}</span>
            </div>
            <div className="gauge">
              <Gauge left={s.left_fraction} />
              <div className="gpig">
                <Penny size={104} mood="happy" />
              </div>
            </div>
            <div className="gnum">{formatMoney(s.daily_safe)}</div>
            <p className="gcap muted small">a day</p>
          </>
        ) : (
          <div className="empty">
            <Penny size={110} mood="smile" />
            <p className="muted">Give me a monthly budget whenever you like, and I'll tell you what's safe to spend each day.</p>
          </div>
        )}
      </section>
      {(hasBudget || bill || jar) && (
        <section className="card tl">
          {hasBudget && (
            <Line icon={<CatIcon icon="star" color="gold" />} title={span.part ? 'A fair start' : 'A full month'}>
              {roughMoney(s.flex_budget)} for {days}.{span.part && ` Full ${formatMoney(full, { whole: true })} from ${fmtShort(addMonths(startOfMonth(today), 1))}.`}
            </Line>
          )}
          {bill && (
            <Line icon={<CatIcon icon={bill.icon} color={bill.color} />} title={`${bill.name} is next`}>
              {formatMoney(bill.amount_cents, { whole: true })} {relDays(today, bill.next_due)}
            </Line>
          )}
          {jar && (
            <Line icon={<CatIcon icon="jar" color="pink" />} title={`Your ${jar.name} jar is open`}>
              $0 of {formatMoney(jar.goal_cents, { whole: true })}
            </Line>
          )}
        </section>
      )}
      <div className="spacer" />
      <button type="button" className="btn big" onClick={() => onDone(hasBudget ? 'quick' : 'budgets')}>
        {hasBudget ? 'Log my first purchase' : 'Set a budget'}
      </button>
      <button type="button" className="btn big ghost" onClick={() => onDone('home')}>
        Go to Home
      </button>
    </main>
  );
}

const Line = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <div className="trow">
    {icon}
    <div className="grow">
      <div className="tname">{title}</div>
      <div className="tsub">{children}</div>
    </div>
  </div>
);
