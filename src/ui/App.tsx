import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { startingCards } from '../logic/cards';
import { todayISO } from '../logic/dates';
import type { Data, ISODate } from '../logic/types';
import { askToKeepStorage, newId, store, useData, type Change } from '../storage/store';
import { Icon } from './bits';
import { chime, clink, confetti } from './effects';
import { Activity } from './Activity';
import { Bills } from './Bills';
import { Budgets } from './Budgets';
import { AddCards } from './CardForms';
import { Cards, CardScreen } from './Cards';
import { Home } from './Home';
import { HowScreen } from './How';
import { Jars } from './Jars';
import { Settings } from './Settings';
import { Ready, Setup } from './Setup';
import { Sheets, type SheetState } from './Sheets';
import { Tips } from './Tips';

export type Tab = 'home' | 'activity' | 'budgets' | 'jars' | 'bills';
/** Tabs, plus screens without one. */
export type View = Tab | 'settings' | 'tips' | 'how' | 'cards' | 'card' | 'addcards';

interface Toast {
  id: number;
  text: string;
  undo?: Change;
}

export interface Ctx {
  data: Data;
  today: ISODate;
  /** Applies a change. With a message, shows a toast whose Undo reverses exactly this change. */
  commit: (change: Change, message?: string) => void;
  say: (message: string) => void;
  open: (sheet: SheetState) => void;
  close: () => void;
  /** `id` says which record, for views that show one. */
  go: (view: View, id?: string) => void;
  viewId: string | undefined;
  /** The view shown before this one, for Back buttons. */
  from: View;
  /** Confetti (still when reduce motion is on) plus a sound if sounds are on. */
  celebrate: (kind?: 'coin' | 'big') => void;
  reduceMotion: boolean;
}

const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);

const TABS: [Tab, string, string][] = [
  ['home', 'home', 'Home'],
  ['activity', 'list', 'Activity'],
  ['budgets', 'bars', 'Budgets'],
  ['jars', 'jar', 'Jars'],
  ['bills', 'bill', 'Bills'],
];

function useToday() {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const check = () => setToday(todayISO());
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function App() {
  const data = useData();
  const today = useToday();
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const systemReduce = useMedia('(prefers-reduced-motion: reduce)');
  const [nav, setNav] = useState<{ view: View; from: View; id?: string }>({ view: 'home', from: 'home' });
  const view = nav.view;
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const asked = useRef(false);
  /** Setup just finished: its last screen shows before Home. */
  const [ready, setReady] = useState(false);
  const inSetup = ready || !data.settings.setup_done;

  const mode = data.settings.mode === 'system' ? (systemDark ? 'dark' : 'light') : data.settings.mode;
  const reduceMotion = data.settings.reduce_motion ?? systemReduce;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = mode;
    root.classList.toggle('reduce', reduceMotion);
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', mode === 'dark' ? '#221a3a' : '#bdeedd');
  }, [mode, reduceMotion]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const commit = useCallback((change: Change, message?: string) => {
    const undo = store.apply(change);
    if (message) setToast({ id: Date.now(), text: message, undo });
    // An older Undo still on screen would put back its own copy of a setting and wipe this newer change to it, so drop it.
    else setToast((t) => (Object.keys(change.settings ?? {}).some((k) => k in (t?.undo?.settings ?? {})) ? null : t));
    if (!asked.current) {
      asked.current = true;
      void askToKeepStorage();
    }
  }, []);
  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  const celebrate = useCallback(
    (kind: 'coin' | 'big' = 'coin') => {
      confetti({ still: reduceMotion });
      if (store.data.settings.sounds) (kind === 'big' ? chime : clink)();
    },
    [reduceMotion],
  );
  const go = useCallback((v: View, id?: string) => {
    setNav((n) => ({ view: v, from: n.view, id }));
    window.scrollTo(0, 0);
  }, []);

  const ctx = useMemo<Ctx>(
    () => ({ data, today, commit, say, open: setSheet, close: () => setSheet(null), go, from: nav.from, viewId: nav.id, celebrate, reduceMotion }),
    [data, today, commit, say, go, nav.from, nav.id, celebrate, reduceMotion],
  );

  // Adds the starting cards the first time there is a budget to add them to. The setting is saved apart from the
  // accounts, so Undo takes the cards away without this adding them again.
  const addCards = !inSetup && !data.settings.demo && !data.settings.cards_added;
  useEffect(() => {
    const { accounts, transactions, settings } = store.data;
    if (!addCards || settings.cards_added) return;
    store.apply({ settings: { cards_added: true } });
    const added = startingCards(accounts, transactions, todayISO(), newId);
    if (added.length) commit({ put: { accounts: added } }, `${added.map((a) => a.name).join(' and ')} added`);
  }, [addCards, commit]);

  // Ctrl/Cmd+K anywhere, or "n" when not typing, opens Quick add.
  useEffect(() => {
    if (inSetup) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSheet({ kind: 'quick' });
      } else if (e.key === 'n' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !sheet) {
        e.preventDefault();
        setSheet({ kind: 'quick' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, inSetup]);

  if (inSetup) {
    return (
      <AppCtx.Provider value={ctx}>
        {data.settings.setup_done ? (
          <Ready
            onDone={(then) => {
              setReady(false);
              go(then === 'budgets' ? 'budgets' : 'home');
              if (then === 'quick') setSheet({ kind: 'quick' });
            }}
          />
        ) : (
          <Setup onReady={() => setReady(true)} />
        )}
      </AppCtx.Provider>
    );
  }

  const Screen = { home: Home, activity: Activity, budgets: Budgets, jars: Jars, bills: Bills, settings: Settings, tips: Tips, how: HowScreen, cards: Cards, card: CardScreen, addcards: AddCards }[view];
  // Adding cards is a short flow of its own, without the tabs.
  const full = view === 'addcards';
  const tab = view === 'cards' || view === 'card' ? 'home' : view;
  return (
    <AppCtx.Provider value={ctx}>
      {full ? (
        <Screen />
      ) : (
        <main className="main">
          <Screen />
        </main>
      )}
      {TABS.some(([t]) => t === view) && (
        <button type="button" className="fab" aria-label="Quick add (Ctrl+K)" onClick={() => setSheet({ kind: 'quick' })}>
          <Icon name="plus" size={30} />
        </button>
      )}
      {!full && (
        <nav className="tabs" aria-label="Sections">
          {TABS.map(([t, icon, label]) => (
            <button type="button" key={t} className="tab" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
              <span className="ti">
                <Icon name={icon} size={22} />
              </span>
              {label}
            </button>
          ))}
        </nav>
      )}
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span className="t">{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              className="undo"
              onClick={() => {
                store.apply(toast.undo!);
                setToast({ id: Date.now(), text: 'Undone' });
              }}
            >
              Undo
            </button>
          )}
          <span className="timer" />
        </div>
      )}
      <Sheets sheet={sheet} />
      {store.error && view !== 'settings' && <div className="sr" role="alert">{store.error}</div>}
    </AppCtx.Provider>
  );
}
