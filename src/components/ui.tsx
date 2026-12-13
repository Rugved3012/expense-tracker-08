import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, CircleAlert, CircleCheck, Info, OctagonAlert, TriangleAlert, X } from 'lucide-react';
import { CATEGORIES, CAT, type CategoryId } from '../lib/categories';
import type { Level } from '../lib/alerts';

export function Header({ title, back, right }: { title: string; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="mb-4 flex min-h-11 items-center gap-2">
      {back && (
        <button
          className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-note-3"
          aria-label="Back"
          onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}
        >
          <ChevronLeft size={24} />
        </button>
      )}
      <h1 className="flex-1 text-h2 font-bold">{title}</h1>
      {right}
    </header>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none bg-transparent p-0 backdrop:bg-ink/40 sm:mx-auto sm:max-w-[460px]"
    >
      {open && (
        <div className="sheet-up mx-auto max-w-[460px] rounded-t-[26px] bg-paper px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))]">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-h3 font-bold">{title}</h2>
            <button className="grid h-10 w-10 place-items-center rounded-full bg-card" aria-label="Close" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 rounded-2xl bg-card p-1 shadow-[inset_0_0_0_1.5px_var(--color-line)]">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-10 flex-1 rounded-xl text-small font-semibold transition-colors ${o.value === value ? 'bg-ink text-white' : 'text-ink-2'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2">
      <span className="flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-small text-ink-2">{hint}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 rounded-full bg-line transition-colors peer-checked:bg-note peer-focus-visible:outline-2 peer-focus-visible:outline-note after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}

export function CatDot({ id, size = 10 }: { id: CategoryId; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: CAT[id].color }} />;
}

export function CatBadge({ id }: { id: CategoryId }) {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] text-[19px]" style={{ background: `${CAT[id].color}22` }} aria-hidden>
      {CAT[id].emoji}
    </span>
  );
}

export function CategoryPicker({ value, onChange, guess }: { value: CategoryId; onChange: (c: CategoryId) => void; guess?: CategoryId }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          aria-pressed={value === c.id}
          onClick={() => onChange(c.id)}
          className="chip"
        >
          <CatDot id={c.id} />
          {c.short}
          {guess === c.id && value !== c.id && <span className="text-micro text-ink-3">suggested</span>}
        </button>
      ))}
    </div>
  );
}

const LEVEL: Record<Level, { Icon: typeof Info; fg: string; bg: string; word: string }> = {
  good: { Icon: CircleCheck, fg: 'var(--color-good)', bg: 'var(--color-good-bg)', word: 'Good news' },
  info: { Icon: Info, fg: 'var(--color-note)', bg: 'var(--color-note-3)', word: 'Heads up' },
  warning: { Icon: TriangleAlert, fg: 'var(--color-warning)', bg: 'var(--color-warning-bg)', word: 'Watch out' },
  serious: { Icon: CircleAlert, fg: 'var(--color-serious)', bg: 'var(--color-serious-bg)', word: 'Slow down' },
  critical: { Icon: OctagonAlert, fg: 'var(--color-critical)', bg: 'var(--color-critical-bg)', word: 'Action needed' },
};

export function StatusIcon({ level, size = 20 }: { level: Level; size?: number }) {
  const { Icon, fg, word } = LEVEL[level];
  return <Icon size={size} color={fg} aria-label={word} className="shrink-0" />;
}
export const levelStyle = (l: Level) => LEVEL[l];

export function ProgressRing({ value, size = 64, stroke = 7, color = 'var(--color-note)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(v * 100)}% done`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-note-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** A meter whose fill colour carries how much is used. */
export function Meter({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(1, value));
  const fill = value >= 1 ? 'var(--color-critical)' : value >= 0.8 ? 'var(--color-warning)' : 'var(--color-note)';
  return (
    <div role="meter" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-note-3">
      <div className="h-full rounded-full" style={{ width: `${v * 100}%`, background: fill }} />
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="panel grid justify-items-start gap-2 py-6">
      <p className="font-bold">{title}</p>
      <p className="text-small text-ink-2">{body}</p>
      {action}
    </div>
  );
}
