import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GripVertical, PlaneLanding } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Header, StatusIcon, levelStyle } from '../components/ui';
import { runway } from '../lib/runway';
import { dayLabel, fromISO, monthEnd } from '../lib/dates';
import { parseAmount, rupees } from '../lib/money';
import { addGoal } from '../lib/actions';
import { buzz } from '../lib/fx';
import type { Level } from '../lib/alerts';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ROW = 46;
const VERDICT: Record<'fits' | 'tight' | 'no', Level> = { fits: 'good', tight: 'warning', no: 'critical' };

/** Drag a planned purchase onto a day and watch the rest of the month change. */
export default function Runway() {
  const { pr, now, month } = useData();
  const toast = useToast();
  const st = pr.status;
  const [params] = useSearchParams();
  const [raw, setRaw] = useState(params.get('amt') ?? '');
  const [what, setWhat] = useState(params.get('what') ?? '');
  const [k, setK] = useState(0);
  const [saved, setSaved] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const dragging = useRef(false);
  const amount = Math.max(0, parseAmount(raw) ?? 0);
  const r = useMemo(() => runway(st, pr, now, amount, k), [st, pr, now, amount, k]);
  const n = r.days.length;

  if (!st.locked) {
    return (
      <div className="screen grid content-start gap-4">
        <Header title="Plan a purchase" back="/" />
        <p className="panel text-small text-ink-2">Lock this month’s money on Home first. The runway is drawn from it.</p>
      </div>
    );
  }

  const pick = (i: number) => {
    const v = Math.max(0, Math.min(n - 1, i));
    if (v !== k) {
      buzz(6);
      setK(v);
    }
  };
  const fromPointer = (clientY: number) => {
    const box = list.current?.getBoundingClientRect();
    if (box) pick(Math.floor((clientY - box.top) / ROW));
  };

  const has = amount > 0;
  const level = VERDICT[r.verdict];
  const day = dayLabel(r.days[Math.min(k, n - 1)].date);
  const item = what.trim();
  // 'Shoes' reads as 'shoes' mid-sentence; 'iPhone' and 'PS5' stay as typed
  const it = item ? (/^[A-Z][a-z]/.test(item) ? item[0].toLowerCase() + item.slice(1) : item) : 'it';
  const end = dayLabel(monthEnd(month));
  const max = Math.max(1, r.base, ...r.days.map((d) => d.limit));
  const left = has ? r.projectedLeft : pr.projectedLeft;

  let title = 'How much is it?';
  let body = 'Type the price, then drag it onto the day you want to buy it.';
  if (has && r.verdict === 'no') {
    title = r.freeStart < amount ? 'Not this month' : `Not on ${day}`;
    body =
      r.freeStart < amount
        ? `Only ${rupees(Math.max(0, r.freeStart))} is free for the rest of the month. Save for ${it} in a goal jar instead.`
        : `If you spend your daily limit until then, only ${rupees(r.atBuy)} is left on ${day}. Buy it earlier, or save for it in a goal jar.`;
  } else if (has) {
    title = r.verdict === 'fits' ? `Buy ${it} on ${day}: it fits` : `${day} works only if you keep to your limits`;
    body = `From ${k === 0 ? 'today' : day} each day gets ${rupees(r.after)} instead of ${rupees(r.base)}.`;
    if (r.verdict === 'tight' && r.runOut) body += ` At your usual pace the money runs out on ${dayLabel(r.runOut)}.`;
  }

  return (
    <div className="screen grid content-start gap-4">
      <Header title="Plan a purchase" back="/" />

      <div className="panel grid grid-cols-[1fr_1.25fr] gap-2.5">
        <label className="field">
          <span>Price</span>
          <span className="flex h-12 items-center rounded-[14px] bg-paper px-3 focus-within:shadow-[inset_0_0_0_2px_var(--color-note)]">
            <span className="font-bold text-ink-2" aria-hidden>₹</span>
            <input className="num w-full min-w-0 bg-transparent px-1.5 text-lead font-bold outline-none" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="1,500" />
          </span>
        </label>
        <label className="field">
          <span>For</span>
          <input className="input" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Shoes" maxLength={40} />
        </label>
      </div>

      <section className="sticky top-2 z-10 grid gap-2.5 rounded-2xl p-3.5 shadow-[0_12px_24px_-20px_rgba(34,28,58,.7)]" style={{ background: has ? levelStyle(level).bg : 'var(--color-note-3)' }} aria-live="polite">
        <div className="flex gap-2.5">
          {has && <StatusIcon level={level} />}
          <div className="min-w-0">
            <p className="font-bold leading-snug">{title}</p>
            <p className="text-small text-ink-2">{body}</p>
          </div>
        </div>
        {has && (
          <dl className="grid grid-cols-2 gap-2 text-small">
            <div className={`rounded-xl bg-card/75 px-3 py-2 ${k === 0 && r.freeStart >= amount ? 'col-span-2' : ''}`}>
              <dt className="text-ink-2">Likely left on {end}</dt>
              <dd className={`num text-lead font-bold ${r.projectedLeft < 0 ? 'text-critical' : ''}`}>{r.projectedLeft < 0 ? `${rupees(-r.projectedLeft)} short` : rupees(r.projectedLeft)}</dd>
            </div>
            {r.freeStart >= amount ? (
              k > 0 && (
                <div className="rounded-xl bg-card/75 px-3 py-2">
                  <dt className="text-ink-2">Or keep every day level</dt>
                  <dd><span className="num text-lead font-bold">{rupees(r.spread)}</span> <span className="text-ink-2">a day</span></dd>
                </div>
              )
            ) : (
              <div className="grid">
                <button
                  className="rounded-xl bg-card px-3 py-2 text-left font-semibold text-note disabled:text-ink-2"
                  disabled={saved}
                  onClick={async () => {
                    const months = Math.max(1, Math.min(6, Math.ceil(amount / Math.max(500, st.amount * 0.1))));
                    const monthly = Math.ceil(amount / months / 50) * 50;
                    await addGoal({ name: item || 'Big buy', emoji: '🎯', target: Math.round(amount), monthly });
                    setSaved(true);
                    toast(`Goal jar “${item || 'Big buy'}” made: ${rupees(monthly)} a month`);
                  }}
                >
                  {saved ? 'Goal jar made' : 'Make a goal jar for it'}
                </button>
              </div>
            )}
          </dl>
        )}
      </section>

      <div className="runway rounded-[26px] px-2.5 pt-3 pb-2.5 text-white">
        <p className="mb-1 flex justify-between px-1.5 text-micro text-white/60">
          <span>Each day’s limit</span>
          {has && <span>Drag the price to a day</span>}
        </p>
        <div className="relative">
        <ol ref={list}>
          {r.days.map((d, i) => {
            const empty = d.kind === 'empty' || (d.kind === 'buy' && d.limit === 0);
            const wd = i === 0 ? 'Today' : WEEKDAY[fromISO(d.date).getDay()];
            const val = empty ? '₹0' : rupees(d.limit);
            return (
              <li key={d.date} className="flex items-center gap-2" style={{ height: ROW }}>
                <span className={`runway-light ${d.kind === 'empty' ? '' : 'on'}`} aria-hidden />
                <button
                  type="button"
                  className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left"
                  onClick={() => pick(i)}
                  aria-label={`${wd}, ${dayLabel(d.date)}: ${d.kind === 'empty' ? 'nothing left' : `${val} to spend`}${has && i === k ? `, buying ${it} here` : ''}. Buy on this day.`}
                  aria-pressed={has ? i === k : undefined}
                  disabled={!has}
                >
                  <span className="w-[54px] shrink-0 leading-tight">
                    <span className={`block text-micro ${i === 0 ? 'font-semibold text-gold' : 'text-white/55'}`}>{wd}</span>
                    <span className="num block text-small font-semibold">{dayLabel(d.date)}</span>
                  </span>
                  <span className="runway-lane">
                    {has && d.kind !== 'before' && <span className="runway-ghost" style={{ width: `${(r.base / max) * 100}%` }} />}
                    {d.kind === 'empty' ? (
                      <span className="runway-empty" />
                    ) : (
                      d.kind !== 'buy' && <span className={`runway-bar ${d.kind}`} style={{ width: `${Math.max(3, (d.limit / max) * 100)}%` }} />
                    )}
                  </span>
                  <span className={`num w-[54px] shrink-0 text-right text-small font-semibold ${empty ? 'text-white/40' : ''}`}>{val}</span>
                </button>
                <span className={`runway-light ${d.kind === 'empty' ? '' : 'on'}`} aria-hidden />
              </li>
            );
          })}
        </ol>
          {has && (
            <div
              className="runway-chip"
              style={{ top: k * ROW + ROW / 2 }}
              onPointerDown={(e) => {
                dragging.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => dragging.current && fromPointer(e.clientY)}
              onPointerUp={() => (dragging.current = false)}
              onPointerCancel={() => (dragging.current = false)}
              onKeyDown={(e) => {
                const step: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 7, PageUp: -7 };
                if (e.key in step) {
                  e.preventDefault();
                  pick(k + step[e.key]);
                } else if (e.key === 'Home' || e.key === 'End') {
                  e.preventDefault();
                  pick(e.key === 'Home' ? 0 : n - 1);
                }
              }}
              role="slider"
              tabIndex={0}
              aria-label={`Day to buy ${it}`}
              aria-valuemin={0}
              aria-valuemax={n - 1}
              aria-valuenow={k}
              aria-valuetext={day}
            >
              <GripVertical size={15} aria-hidden className="shrink-0 opacity-60" />
              <span className="num">{rupees(amount)}</span>
              {item && <span className="truncate font-semibold">{item}</span>}
            </div>
          )}
        </div>
        <p className="mt-1.5 flex items-center gap-2 rounded-xl bg-white/[.07] px-3 py-2.5 text-small">
          <PlaneLanding size={18} aria-hidden className="text-gold" />
          <span className="text-white/70">Lands on {end}</span>
          <span className={`ml-auto font-semibold ${left < 0 ? 'text-[#ff9aa9]' : ''}`}>{left < 0 ? `about ${rupees(-left)} short` : `about ${rupees(left)} left`}</span>
        </p>
      </div>
      <p className="px-1 text-micro text-ink-2">Days before the purchase keep today’s limit. The purchase day and every day after it share what’s left. “Likely left” uses how you usually spend.</p>
    </div>
  );
}
