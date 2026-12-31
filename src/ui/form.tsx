import { useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from './bits';

export function MoneyInput({ value, onChange, autoFocus, placeholder = '0.00', big }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; placeholder?: string; big?: boolean }) {
  return (
    <input
      className={`input num${big ? ' big' : ''}`}
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      className="stack"
      style={{ gap: 14 }}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
      onKeyDown={(e) => {
        // Enter on a picker chip saves, like Enter in a text field, instead of re-clicking the chip.
        if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.matches('.chip, .pick, .swatch, .seg button')) {
          e.preventDefault();
          onSubmit();
        }
      }}
    >
      {children}
    </form>
  );
}

/** Asks once, then acts on the second tap. Avoids a browser dialog for small deletes that Undo can reverse. */
export function DeleteButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className={`btn ${armed ? 'danger' : 'plain'}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      <Icon name="trash" size={18} />
      {armed ? 'Tap again' : label}
    </button>
  );
}
