import { useRef, type ReactNode } from 'react';
import { parseBackup } from '../logic/backup';
import { store } from '../storage/store';
import { useApp } from './App';

/** Picks a backup file and puts it in place of everything here. Asks first when there is something to lose. */
export function RestoreButton({ className, onError, children }: { className: string; onError: (message: string) => void; children: ReactNode }) {
  const { say, go } = useApp();
  const file = useRef<HTMLInputElement>(null);

  const restore = async (f: File) => {
    const parsed = parseBackup(await f.text());
    if (!parsed.ok) return onError(parsed.error);
    const n = parsed.data.transactions.length;
    if (store.data.settings.setup_done && !confirm(`Replace everything in Penny-Pig with this backup (${n} transactions)? This can't be undone.`)) return;
    store.replace({ ...parsed.data, settings: { ...parsed.data.settings, setup_done: true } });
    say('Backup restored');
    go('home');
  };

  return (
    <>
      <button type="button" className={className} onClick={() => file.current?.click()}>
        {children}
      </button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void restore(f);
        }}
      />
    </>
  );
}
