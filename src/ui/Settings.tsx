import { useEffect, useState } from 'react';
import { accountBalance, liveAccounts } from '../logic/accounts';
import { backupFileName, makeBackup } from '../logic/backup';
import { heldCards } from '../logic/cards';
import { buildDemo, keptPrefs } from '../logic/demo';
import { TAX_TIPS } from '../logic/taxTips';
import { emptyData, type Settings as S } from '../logic/types';
import { newId, store } from '../storage/store';
import { useApp } from './App';
import { Icon, Money, Seg, Toggle } from './bits';
import { RestoreButton } from './Restore';

export function Settings() {
  const { data, today, commit, say, go, open } = useApp();
  const s = data.settings;
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setKept, () => setKept(false));
  }, []);
  const set = (patch: Partial<S>) => commit({ settings: patch });

  const exportBackup = async () => {
    const text = JSON.stringify(makeBackup(data, new Date()), null, 1);
    const name = backupFileName(today);
    const blob = new Blob([text], { type: 'application/json' });
    const f = new File([blob], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: name });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      commit({ settings: { last_backup_at: Date.now() } });
      say('Backup saved');
    } catch {
      say('Backup cancelled');
    }
  };

  const loadDemo = () => {
    if (data.transactions.length && !confirm('Demo data replaces everything you have entered. Continue?')) return;
    const demo = buildDemo(today, newId, Date.now());
    store.replace({ ...demo, settings: { ...demo.settings, ...keptPrefs(s) } });
    go('home');
  };

  const clearDemo = () => {
    store.replace({ ...emptyData(), settings: { ...emptyData().settings, ...keptPrefs(s) } });
  };

  const eraseAll = () => {
    if (!confirm('Erase every account, transaction, bill and jar? This cannot be undone.')) return;
    if (!confirm('Last check: erase everything?')) return;
    store.replace(emptyData());
  };

  const lastBackup = s.last_backup_at ? Math.floor((Date.now() - s.last_backup_at) / 86_400_000) : null;

  return (
    <>
      <header className="hdr">
        <div className="left">
          <button type="button" className="iconbtn" aria-label="Back" onClick={() => go('home')}>
            <Icon name="back" />
          </button>
          <h1>Settings</h1>
        </div>
      </header>

      <section className="card">
        <label className="srow">
          <span>Your name</span>
          <input
            className="input namebox"
            placeholder="Name"
            autoComplete="given-name"
            enterKeyHint="done"
            maxLength={24}
            value={s.name}
            onChange={(e) => set({ name: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>
        <button type="button" className="srow" onClick={() => go('how')}>
          <span>How Penny works</span>
          <span className="muted" aria-hidden="true">
            ›
          </span>
        </button>
      </section>

      <section className="card">
        <div className="srow col">
          <span className="label">Look</span>
          <Seg label="Light or dark" value={s.mode} onChange={(mode) => set({ mode })} options={[['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} />
        </div>
        <div className="srow col">
          <span className="label">Motion</span>
          <Seg
            label="Motion"
            value={s.reduce_motion === null ? 'auto' : s.reduce_motion ? 'calm' : 'full'}
            onChange={(v) => set({ reduce_motion: v === 'auto' ? null : v === 'calm' })}
            options={[['auto', 'Auto'], ['full', 'Bouncy'], ['calm', 'Still']]}
          />
        </div>
        <div className="srow">
          <span>Sounds</span>
          <Toggle on={s.sounds} onChange={(sounds) => set({ sounds })} label="Sounds" />
        </div>
      </section>

      <section className="card">
        <h3>Credit cards</h3>
        <button type="button" className="srow" onClick={() => go('cards')}>
          <span>{heldCards(data.accounts).length ? 'Your cards and perks' : 'Add your cards'}</span>
          <span className="muted" aria-hidden="true">
            ›
          </span>
        </button>
        <div className="srow">
          <span>Cards on Home</span>
          <Toggle on={s.show_cards} onChange={(show_cards) => set({ show_cards })} label="Cards on Home" />
        </div>
      </section>

      <section className="card">
        <h3>Tax tips</h3>
        <button type="button" className="srow" onClick={() => go('tips')}>
          <span>Read all {TAX_TIPS.length} tips</span>
          <span className="muted" aria-hidden="true">
            ›
          </span>
        </button>
        <div className="srow">
          <span>Tip of the day on Home</span>
          <Toggle on={s.show_tip} onChange={(show_tip) => set({ show_tip })} label="Tip of the day on Home" />
        </div>
      </section>

      <section className="card">
        <div className="cardh">
          <h3>Accounts</h3>
          <button type="button" className="btn sm ghost" onClick={() => open({ kind: 'account' })}>
            <Icon name="plus" size={16} /> Add
          </button>
        </div>
        {liveAccounts(data.accounts).map((a) => (
          <button type="button" className="srow" key={a.id} onClick={() => open({ kind: 'account', id: a.id })}>
            <span>
              {a.name}
              {a.id === s.default_account_id && <span className="tiny muted"> · default</span>}
            </span>
            <Money cents={accountBalance(a, data.transactions)} />
          </button>
        ))}
        {liveAccounts(data.accounts).length === 0 && <p className="muted small">No accounts yet.</p>}
      </section>

      <section className="card">
        <h3>Backup</h3>
        <p className="small muted" style={{ margin: '4px 0 10px' }}>
          Everything lives on this phone only. {lastBackup === null ? 'No backup yet.' : lastBackup === 0 ? 'Last backup: today.' : `Last backup: ${lastBackup} day${lastBackup === 1 ? '' : 's'} ago.`}
        </p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={exportBackup}>
            <Icon name="download" size={18} /> Export backup
          </button>
          <RestoreButton className="btn ghost" onError={say}>
            <Icon name="upload" size={18} /> Restore
          </RestoreButton>
        </div>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          {store.error ?? (kept ? 'Storage: kept safe by the browser.' : 'Storage: the browser may clear it if space runs low. Add Penny-Pig to your Home Screen and keep backups.')}
        </p>
      </section>

      <section className="card">
        <h3>Data</h3>
        {s.demo ? (
          <div className="srow">
            <span className="small">Demo data is loaded.</span>
            <button type="button" className="btn sm plain" onClick={clearDemo}>
              Clear and start fresh
            </button>
          </div>
        ) : (
          <div className="srow">
            <span className="small">See Penny-Pig with sample data.</span>
            <button type="button" className="btn sm plain" onClick={loadDemo}>
              Load demo
            </button>
          </div>
        )}
        <div className="srow">
          <span className="small">Erase everything on this phone.</span>
          <button type="button" className="btn sm danger" onClick={eraseAll}>
            Erase all
          </button>
        </div>
      </section>

      <p className="tiny muted center">
        Penny-Pig · build {__BUILD__} · Fredoka font under the SIL Open Font License
      </p>
    </>
  );
}
