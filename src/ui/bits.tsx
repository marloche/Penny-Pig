import { useEffect, useId, useRef, type ReactNode } from 'react';
import { formatMoney, type FormatOptions } from '../logic/money';
import type { Cents, ColorName, IconName } from '../logic/types';

/* ---------- icons ---------- */
const PATHS: Record<string, string> = {
  home: '<path d="M4 11 12 4l8 7v9h-6v-6h-4v6H4z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
  bars: '<path d="M5 20v-8M12 20V5M19 20v-5"/>',
  jar: '<path d="M8 3h8v3M7 6h10c2 1.5 3 3.5 3 6v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6c0-2.5 1-4.5 3-6z"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cup: '<path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2 2 0 0 1 0 4H16"/>',
  basket: '<path d="M3.5 9h17l-2 11h-13z"/><path d="M8 9l3-5M16 9l-3-5"/>',
  star: '<path d="M12 3.5l2.6 5.6 6 .6-4.5 4 1.3 6L12 16.6 6.6 19.7l1.3-6-4.5-4 6-.6z"/>',
  car: '<path d="M3.5 15v-3.5L6 6h12l2.5 5.5V15z"/><path d="M6.5 15v3M17.5 15v3M3.5 11.5h17"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  income: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
  phone: '<rect x="7.5" y="3" width="9" height="18" rx="1.5"/><path d="M11 18h2"/>',
  gym: '<path d="M3 10v4M6.5 7.5v9M17.5 7.5v9M21 10v4M6.5 12h11"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8.5 21h7"/>',
  shield: '<path d="M12 3l8 3v6c0 4.4-3.4 7.7-8 9-4.6-1.3-8-4.6-8-9V6z"/>',
  bolt: '<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>',
  wifi: '<path d="M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0M12 20h.01"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S12 9 12 9zM12 9c2-4 6-4 6-1.5S12 9 12 9z"/>',
  book: '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9"/>',
  game: '<rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4M15.5 12h.01M17.5 14h.01"/>',
  paw: '<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M8 17c0-3 2-5 4.5-5S17 14 17 17c0 2-2 2.5-4.5 2.5S8 19 8 17z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  plane: '<path d="M21 4 3 11l7 3 3 7z"/><path d="M10 14l5-5"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  mark: '<path d="M6 3.5h12v17l-6-4.5-6 4.5z"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>',
};

export function Icon({ name, size = 22 }: { name: IconName | keyof typeof PATHS; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS[name] ?? PATHS.tag }}
    />
  );
}

export const COLOR_VAR: Record<ColorName, string> = {
  pink: 'var(--accent)',
  mint: 'var(--good)',
  gold: 'var(--gold)',
  blue: 'var(--blue)',
  purple: 'var(--purple)',
  orange: 'var(--warn)',
  red: 'var(--bad)',
};

export function CatIcon({ icon, color, size = 18 }: { icon: IconName; color: ColorName; size?: number }) {
  return (
    <span className="ci" style={{ ['--cc' as string]: COLOR_VAR[color] }}>
      <Icon name={icon} size={size} />
    </span>
  );
}

export function Money({ cents, className = '', ...opts }: { cents: Cents; className?: string } & FormatOptions) {
  return <span className={`num ${className}`}>{formatMoney(cents, opts)}</span>;
}

/* ---------- Penny ---------- */
export type Mood = 'happy' | 'smile' | 'worried' | 'calm';

export function Penny({ size = 90, mood = 'smile' }: { size?: number; mood?: Mood }) {
  const L = 'var(--pig-line)';
  const sw = 3.6;
  const eyes =
    mood === 'happy' ? (
      <g style={{ fill: 'none', stroke: L, strokeWidth: sw, strokeLinecap: 'round' }}>
        <path d="M37 52q6-8 12 0" />
        <path d="M71 52q6-8 12 0" />
      </g>
    ) : (
      <>
        <circle cx="43" cy="50" r="4.6" style={{ fill: L }} />
        <circle cx="77" cy="50" r="4.6" style={{ fill: L }} />
        <circle cx="44.6" cy="48.4" r="1.6" fill="#fff" />
        <circle cx="78.6" cy="48.4" r="1.6" fill="#fff" />
      </>
    );
  const mouth = {
    happy: <path d="M50 80q10 12 20 0z" style={{ fill: L, stroke: L, strokeWidth: 2.4, strokeLinejoin: 'round' }} />,
    smile: <path d="M53 82q7 5 14 0" style={{ fill: 'none', stroke: L, strokeWidth: sw * 0.8, strokeLinecap: 'round' }} />,
    worried: <path d="M53 86q7-5 14 0" style={{ fill: 'none', stroke: L, strokeWidth: sw * 0.8, strokeLinecap: 'round' }} />,
    calm: <path d="M55 82q5 3 10 0" style={{ fill: 'none', stroke: L, strokeWidth: sw * 0.8, strokeLinecap: 'round' }} />,
  }[mood];
  return (
    <svg className="pig" viewBox="0 -8 124 112" width={size} height={(size * 112) / 124} style={{ overflow: 'visible' }} aria-hidden="true">
      <g style={{ stroke: L, strokeWidth: sw, strokeLinejoin: 'round', strokeLinecap: 'round' }}>
        <rect x="30" y="80" width="13" height="16" rx="4" style={{ fill: 'var(--pig-dark)' }} />
        <rect x="77" y="80" width="13" height="16" rx="4" style={{ fill: 'var(--pig-dark)' }} />
        <path d="M104 58c9-2 10-10 4-12-5-1-6 6 0 7" style={{ fill: 'none' }} />
        <path d="M30 34 24 9l24 13z" style={{ fill: 'var(--pig)' }} />
        <path d="M90 34l6-25-24 13z" style={{ fill: 'var(--pig)' }} />
        <ellipse cx="60" cy="56" rx="46" ry="37" style={{ fill: 'var(--pig)' }} />
        <circle cx="60" cy="6" r="7" style={{ fill: 'var(--gold)' }} />
        <ellipse cx="60" cy="67" rx="15" ry="10.5" style={{ fill: 'var(--pig-dark)' }} />
      </g>
      <rect x="50" y="20" width="20" height="5" rx="2.5" style={{ fill: L }} />
      <ellipse cx="54.5" cy="67" rx="2.6" ry="3.6" style={{ fill: L }} />
      <ellipse cx="65.5" cy="67" rx="2.6" ry="3.6" style={{ fill: L }} />
      {eyes}
      <ellipse cx="31" cy="63" rx="7" ry="4.2" style={{ fill: 'var(--blush)', opacity: 0.7 }} />
      <ellipse cx="89" cy="63" rx="7" ry="4.2" style={{ fill: 'var(--blush)', opacity: 0.7 }} />
      {mouth}
      {mood === 'worried' && (
        <>
          <path d="M36 40l11 4M84 40l-11 4" style={{ stroke: L, strokeWidth: 3, strokeLinecap: 'round' }} />
          <path d="M100 26q5 8 0 11q-5-3 0-11z" style={{ fill: 'var(--blue)', stroke: L, strokeWidth: 2 }} />
        </>
      )}
      {mood === 'happy' && (
        <g style={{ stroke: 'var(--gold)', strokeWidth: 3.2, strokeLinecap: 'round' }}>
          <path d="M8 22v10M3 27h10" />
          <path d="M113 14v8M109 18h8" />
        </g>
      )}
    </svg>
  );
}

/* ---------- jar ---------- */
export function JarArt({ fraction, size = 90 }: { fraction: number; size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const p = Math.max(0, Math.min(1, fraction));
  const top = 24 + 100 * (1 - p);
  const h = 124 - top;
  const coin = (cx: number, cy: number) => <ellipse cx={cx} cy={cy} rx="10" ry="4" style={{ fill: 'var(--gold)', stroke: 'var(--pig-line)', strokeWidth: 1.5 }} />;
  return (
    <svg viewBox="-4 2 108 128" width={size} height={(size * 128) / 108} aria-hidden="true">
      <defs>
        <clipPath id={`c${id}`}>
          <rect x="12" y="24" width="76" height="100" rx="20" />
        </clipPath>
      </defs>
      <rect x="12" y="24" width="76" height="100" rx="20" style={{ fill: 'var(--surface-2)' }} />
      <g clipPath={`url(#c${id})`}>
        <rect x="12" y={top} width="76" height={h} style={{ fill: 'var(--gold)', transition: 'y .6s ease, height .6s ease' }} />
        {p > 0.04 && (
          <>
            {coin(30, top + 1)}
            {coin(52, top - 2)}
            {coin(71, top + 1)}
          </>
        )}
        {[0.25, 0.5, 0.75].map((m) => (
          <line key={m} x1="76" x2="88" y1={24 + 100 * (1 - m)} y2={24 + 100 * (1 - m)} style={{ stroke: 'var(--pig-line)', strokeWidth: 2.5, opacity: 0.45 }} />
        ))}
        <rect x="20" y="32" width="7" height="72" rx="3.5" fill="#fff" opacity="0.4" />
      </g>
      <rect x="12" y="24" width="76" height="100" rx="20" style={{ fill: 'none', stroke: 'var(--line)', strokeWidth: 3.5 }} />
      <rect x="22" y="8" width="56" height="16" rx="6" style={{ fill: 'var(--accent)', stroke: 'var(--line)', strokeWidth: 3.5 }} />
    </svg>
  );
}

/* ---------- gauge ---------- */
/** The arc behind Penny. The tick marks even pace; leave `pace` out to hide it. */
export function Gauge({ left, pace }: { left: number; pace?: number }) {
  const R = 100, cx = 120, cy = 122, W = 18;
  const pt = (fr: number, r = R) => {
    const a = Math.PI * (1 - fr);
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const f = Math.max(0.001, Math.min(1, left));
  const [ex, ey] = pt(f);
  const full = `M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}`;
  const part = `M${cx - R} ${cy} A${R} ${R} 0 0 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  const [ax, ay] = pt(pace ?? 0, R - 15);
  const [bx, by] = pt(pace ?? 0, R + 15);
  // Near either end the label would sit on the tick, so it stops a little short.
  const [lx, ly] = pt(Math.max(0.07, Math.min(0.93, pace ?? 0)), R + 26);
  return (
    <svg className="arc" viewBox="0 -16 240 150" width="268" height="167" aria-hidden="true">
      <path d={full} style={{ fill: 'none', stroke: 'var(--line)', strokeWidth: W + 6, strokeLinecap: 'round' }} />
      <path d={full} style={{ fill: 'none', stroke: 'var(--track)', strokeWidth: W, strokeLinecap: 'round' }} />
      {left > 0 && <path d={part} style={{ fill: 'none', stroke: 'var(--good)', strokeWidth: W, strokeLinecap: 'round' }} />}
      {pace !== undefined && (
        <>
          <line x1={ax} y1={ay} x2={bx} y2={by} style={{ stroke: 'var(--ink)', strokeWidth: 4, strokeLinecap: 'round' }} />
          <text x={lx} y={ly + 2} textAnchor="middle" style={{ fontWeight: 700, fontSize: 10, letterSpacing: '.06em', fill: 'var(--muted)' }}>
            PACE
          </text>
        </>
      )}
    </svg>
  );
}

/* ---------- small controls ---------- */
export function Bar({ fraction, color = 'var(--good)', over = false, pace, big = false }: { fraction: number; color?: string; over?: boolean; pace?: number; big?: boolean }) {
  return (
    <div className={`bar${over ? ' over' : ''}${big ? ' big' : ''}`} style={{ ['--cc' as string]: color }}>
      <i style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }} />
      {pace !== undefined && <span className="pace" style={{ left: `calc(${pace * 100}% - 1.5px)` }} />}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, error }: { label: string; children: ReactNode; error?: string | null }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <em className="err">{error}</em>}
    </label>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    document.body.classList.add('locked');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('locked');
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return (
    <>
      <div className="scrim" onClick={() => close.current()} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="handle" />
        <div className="hdr">
          <h2>{title}</h2>
          <button type="button" className="iconbtn" onClick={() => close.current()} aria-label="Close">
            <Icon name="x" size={20} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
