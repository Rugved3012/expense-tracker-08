import { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { lockMonth } from '../lib/actions';
import { monthEnd, dayLabel, monthLabel, daysInMonth, dayOf } from '../lib/dates';
import { parseAmount, rupees } from '../lib/money';
import { useData } from '../state/data';
import { reservedForMonth } from '../lib/mandates';
import { buzz, queueFx } from '../lib/fx';

/** Set the month's amount, then press and hold to lock it for good. */
export function LockMonth({ onDone }: { onDone?: () => void }) {
  const { snap, month, now } = useData();
  const [raw, setRaw] = useState('');
  const [pct, setPct] = useState(10);
  const [err, setErr] = useState('');
  const [sealed, setSealed] = useState(false);
  const amount = parseAmount(raw) ?? 0;
  const emergency = Math.round((amount * pct) / 100);
  const goals = snap.goals.filter((g) => !g.doneAt).reduce((a, g) => a + g.monthly, 0);
  const autopay = reservedForMonth(snap.mandates, snap.txns, month).total;
  const spendable = amount - emergency - goals - autopay;
  const daysLeft = daysInMonth(month) - dayOf(now) + 1;

  async function doLock() {
    setErr('');
    try {
      if (spendable <= 0) throw new Error('After the emergency fund, goals and autopay nothing is left to spend. Lock a bigger amount or lower the emergency share.');
      await lockMonth(month, amount, pct);
      buzz([30, 60, 90]);
      queueFx('rain');
      setSealed(true);
      setTimeout(() => onDone?.(), 900);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  if (sealed) {
    return (
      <div className="panel grid justify-items-center gap-3 py-10 text-center">
        <div className="seal-in grid h-24 w-24 place-items-center rounded-full border-4 border-note text-note">
          <Lock size={40} strokeWidth={2.4} />
        </div>
        <p className="text-h3 font-bold">{rupees(amount)} locked</p>
        <p className="text-small text-ink-2">Till {dayLabel(monthEnd(month))}. This amount can’t be changed now.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <label className="field">
        <span>Money for {monthLabel(month)}</span>
        <div className="flex items-center rounded-2xl bg-card px-4 shadow-[inset_0_0_0_1.5px_var(--color-line)] focus-within:shadow-[inset_0_0_0_2px_var(--color-note)]">
          <span className="text-h2 font-bold text-ink-2">₹</span>
          <input
            className="num h-16 w-full bg-transparent px-2 text-h1 font-bold outline-none"
            inputMode="decimal"
            placeholder="12,000"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            aria-describedby="lock-help"
          />
        </div>
      </label>

      <label className="field">
        <span>Emergency and medical fund: {pct}% ({rupees(emergency)})</span>
        <input type="range" min={0} max={30} step={5} value={pct} onChange={(e) => setPct(+e.target.value)} className="accent-[var(--color-note)]" />
      </label>

      <div className="panel grid gap-2 text-small">
        <Row k="Locked for the month" v={rupees(amount)} strong />
        <Row k="Emergency fund" v={`− ${rupees(emergency)}`} />
        <Row k="Goal jars (auto-save)" v={`− ${rupees(goals)}`} />
        <Row k="Autopay this month" v={`− ${rupees(autopay)}`} />
        <div className="rule" />
        <Row k="Spending money" v={rupees(Math.max(0, spendable))} strong />
        <Row k={`About per day (${daysLeft} days)`} v={rupees(Math.max(0, spendable) / daysLeft)} />
      </div>

      <p id="lock-help" className="flex gap-2 text-small text-ink-2">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-note" />
        Once locked, this month’s amount and emergency share can’t be changed or deleted, even by you. The emergency fund opens any time for medical needs or emergencies.
      </p>

      {err && <p role="alert" className="rounded-xl bg-critical-bg p-3 text-small font-semibold text-critical">{err}</p>}
      <HoldButton disabled={amount <= 0} onHeld={doLock} label={`Hold to lock ${amount > 0 ? rupees(amount) : ''}`} />
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-bold' : 'text-ink-2'}`}>
      <span>{k}</span>
      <span className="num">{v}</span>
    </div>
  );
}

/** Press and hold for 1.2 seconds. A deliberate action for something that can't be undone. */
export function HoldButton({ onHeld, label, disabled }: { onHeld: () => void; label: string; disabled?: boolean }) {
  const [p, setP] = useState(0);
  const raf = useRef<number | null>(null);
  const start = useRef(0);
  const done = useRef(false);
  const HOLD = 1200;

  const stop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (!done.current) setP(0);
  };
  const begin = () => {
    if (disabled || raf.current) return;
    done.current = false;
    start.current = performance.now();
    const tick = (t: number) => {
      const v = Math.min(1, (t - start.current) / HOLD);
      setP(v);
      if (v >= 1) {
        done.current = true;
        raf.current = null;
        onHeld();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => stop, []);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), begin())}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && stop()}
      onContextMenu={(e) => e.preventDefault()}
      className="btn relative h-14 w-full touch-none overflow-hidden text-lead select-none"
      aria-label={`${label}. Press and hold.`}
      data-testid="hold-lock"
    >
      <span className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${p * 100}%` }} aria-hidden />
      <Lock size={20} className="relative" />
      <span className="relative">{p > 0 && p < 1 ? 'Keep holding…' : label}</span>
    </button>
  );
}
