import { useState } from 'react';
import { addDays, isISODate } from '../logic/dates';
import { ACCOUNT_TEMPLATES, CATEGORY_TEMPLATES, makeAccount, makeCategories } from '../logic/defaults';
import { buildDemo } from '../logic/demo';
import { formatMoney, parseMoney } from '../logic/money';
import { tidyName } from '../logic/quickAdd';
import { DEFAULT_SETTINGS, SOLO, type Bill, type StarterKey } from '../logic/types';
import { newId, store } from '../storage/store';
import { useApp } from './App';
import { CatIcon, Field, Icon, Penny } from './bits';

type Step = 'hi' | 'accounts' | 'budgets' | 'bills';
const STEPS: Step[] = ['hi', 'accounts', 'budgets', 'bills'];

interface BillDraft {
  name: string;
  amount_cents: number;
  next_due: string;
}

export function Setup() {
  const { today } = useApp();
  const [step, setStep] = useState<Step>('hi');
  const [accounts, setAccounts] = useState(() => ACCOUNT_TEMPLATES.map((t, i) => ({ ...t, on: i === 0, opening: '' })));
  const [budgets, setBudgets] = useState<Partial<Record<StarterKey, string>>>({});
  const [bills, setBills] = useState<BillDraft[]>([]);
  const [draft, setDraft] = useState({ name: '', amount: '', due: addDays(today, 7) });
  const [err, setErr] = useState<string | null>(null);
  const at = STEPS.indexOf(step);

  const next = () => {
    setErr(null);
    if (step === 'accounts') {
      const bad = accounts.find((a) => a.on && a.opening.trim() && parseMoney(a.opening) === null);
      if (bad) return setErr(`${bad.name}: starting balance must be an amount.`);
    }
    if (step === 'budgets') {
      const bad = Object.entries(budgets).find(([, v]) => v?.trim() && (parseMoney(v) ?? -1) < 0);
      if (bad) return setErr('Budgets must be amounts, like 150.');
    }
    if (step === 'bills') return finish();
    setStep(STEPS[at + 1]);
  };

  const addBill = () => {
    const cents = parseMoney(draft.amount);
    if (!draft.name.trim()) return setErr('Name the bill.');
    if (cents === null || cents <= 0) return setErr('Enter the bill amount.');
    if (!isISODate(draft.due)) return setErr('Pick the next due date.');
    setErr(null);
    setBills([...bills, { name: tidyName(draft.name.trim()), amount_cents: cents, next_due: draft.due }]);
    setDraft({ name: '', amount: '', due: addDays(today, 7) });
  };

  const finish = () => {
    const accts = accounts.filter((a) => a.on).map((a, i) => makeAccount(SOLO, newId(), a.name, a.kind, parseMoney(a.opening) ?? 0, i));
    const cents: Partial<Record<StarterKey, number>> = {};
    for (const [k, v] of Object.entries(budgets)) if (v?.trim()) cents[k as StarterKey] = parseMoney(v) ?? 0;
    const firstAccount = accts[0]?.id ?? null;
    // A bill typed in but not yet added still counts.
    const pending = parseMoney(draft.amount);
    const all = draft.name.trim() && pending && pending > 0 && isISODate(draft.due) ? [...bills, { name: tidyName(draft.name.trim()), amount_cents: pending, next_due: draft.due }] : bills;
    const billRows: Bill[] = all.map((b, i) => ({
      id: newId(),
      workspace_id: SOLO,
      name: b.name,
      amount_cents: b.amount_cents,
      icon: 'bolt',
      color: (['blue', 'purple', 'pink', 'mint', 'gold'] as const)[i % 5],
      next_due: b.next_due,
      due_day: Number(b.next_due.slice(8)),
      freq: 'monthly',
      account_id: firstAccount,
      order: i,
    }));
    store.replace({
      accounts: accts,
      categories: makeCategories(SOLO, newId, cents),
      transactions: [],
      bills: billRows,
      jars: [],
      rules: [],
      settings: { ...store.data.settings, setup_done: true, default_account_id: firstAccount },
    });
  };

  const demo = () => {
    const d = buildDemo(today, newId, Date.now());
    store.replace({ ...d, settings: { ...d.settings, mode: store.data.settings.mode ?? DEFAULT_SETTINGS.mode } });
  };

  return (
    <main className="setup">
      {step !== 'hi' && (
        <div className="steps" aria-label={`Step ${at} of 3`}>
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= at ? 'on' : ''} />
          ))}
        </div>
      )}

      {step === 'hi' && (
        <>
          <div className="spacer" />
          <div className="center">
            <Penny size={170} mood="happy" />
          </div>
          <h1 className="center">Hi, I'm Penny!</h1>
          <p className="lead center">I'll tell you what's safe to spend each day, keep an eye on bills, and cheer when your jars fill up. Everything stays on this phone.</p>
          <div className="spacer" />
          <button type="button" className="btn big" onClick={() => setStep('accounts')}>
            Set me up (1 minute)
          </button>
          <button type="button" className="btn big ghost" onClick={demo}>
            Try with demo data
          </button>
        </>
      )}

      {step === 'accounts' && (
        <>
          <h1>Where does your money live?</h1>
          <p className="lead">Tick what you use. Starting balances are optional.</p>
          <section className="card stack">
            {accounts.map((a, i) => (
              <div className="row" key={a.name}>
                <button
                  type="button"
                  className="check"
                  role="checkbox"
                  aria-checked={a.on}
                  aria-label={a.name}
                  onClick={() => setAccounts(accounts.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
                >
                  {a.on && <Icon name="check" size={18} />}
                </button>
                <span className="grow" style={{ fontWeight: 600 }}>{a.name}</span>
                {a.on && (
                  <input
                    className="input num"
                    style={{ width: 130, minHeight: 42, padding: '6px 10px', fontSize: 16 }}
                    inputMode="decimal"
                    placeholder={a.kind === 'credit' ? '-0.00 owed' : '0.00'}
                    aria-label={`${a.name} starting balance`}
                    value={a.opening}
                    onChange={(e) => setAccounts(accounts.map((x, j) => (j === i ? { ...x, opening: e.target.value } : x)))}
                  />
                )}
              </div>
            ))}
          </section>
        </>
      )}

      {step === 'budgets' && (
        <>
          <h1>Monthly budgets</h1>
          <p className="lead">How much can go to each, per month? Leave any blank. Rent and bills go on the next step.</p>
          <section className="card stack">
            {CATEGORY_TEMPLATES.filter((t) => t.kind === 'flex').map((t) => (
              <div className="row" key={t.starter}>
                <CatIcon icon={t.icon} color={t.color} />
                <span className="grow" style={{ fontWeight: 600 }}>{t.name}</span>
                <input
                  className="input num"
                  style={{ width: 120, minHeight: 42, padding: '6px 10px', fontSize: 16 }}
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={`${t.name} budget`}
                  value={budgets[t.starter] ?? ''}
                  onChange={(e) => setBudgets({ ...budgets, [t.starter]: e.target.value })}
                />
              </div>
            ))}
          </section>
          <p className="small muted">
            Total:{' '}
            <b className="num" style={{ color: 'var(--ink)' }}>
              {formatMoney(Object.values(budgets).reduce((s, v) => s + Math.max(0, (v && parseMoney(v)) || 0), 0))}
            </b>{' '}
            a month
          </p>
        </>
      )}

      {step === 'bills' && (
        <>
          <h1>Regular bills</h1>
          <p className="lead">Rent, phone, subscriptions. Penny reminds you and logs them when paid.</p>
          <section className="card stack">
            {bills.map((b, i) => (
              <div className="row" key={i}>
                <span className="grow" style={{ fontWeight: 600 }}>{b.name}</span>
                <span className="num">{formatMoney(b.amount_cents)}</span>
                <button type="button" className="iconbtn" style={{ width: 34, height: 34 }} aria-label={`Remove ${b.name}`} onClick={() => setBills(bills.filter((_, j) => j !== i))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
            <Field label="Bill">
              <input className="input" placeholder="Rent" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoComplete="off" />
            </Field>
            <div className="two">
              <Field label="Amount">
                <input className="input num" inputMode="decimal" placeholder="0.00" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
              </Field>
              <Field label="Next due">
                <input className="input" type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} />
              </Field>
            </div>
            <button type="button" className="btn ghost" onClick={addBill}>
              <Icon name="plus" size={18} /> Add bill
            </button>
          </section>
        </>
      )}

      {err && <em className="err">{err}</em>}

      {step !== 'hi' && (
        <>
          <div className="spacer" />
          <div className="row">
            <button type="button" className="btn plain" onClick={() => setStep(STEPS[at - 1])}>
              Back
            </button>
            <button type="button" className="btn grow" onClick={next}>
              {step === 'bills' ? 'Finish' : 'Next'}
            </button>
          </div>
          <button type="button" className="linkbtn" onClick={step === 'bills' ? finish : () => setStep(STEPS[at + 1])}>
            {step === 'bills' ? 'Skip and finish' : 'Skip this step'}
          </button>
        </>
      )}
    </main>
  );
}
