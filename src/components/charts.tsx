// Charts follow one set of rules: thin marks, rounded data ends, a hairline
// baseline, labels in text colours, and a tap tooltip on every mark.
import { useState } from 'react';
import { CAT, type CategoryId } from '../lib/categories';
import { compact, rupees } from '../lib/money';

/** One row per category: spent so far, plus a lighter extension for what's still expected. */
export function CategoryBars({ rows }: { rows: { id: CategoryId; spent: number; projected?: number; usual?: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.spent, r.projected ?? 0, r.usual ?? 0)));
  return (
    <ul className="grid gap-3">
      {rows.map((r) => {
        const c = CAT[r.id];
        const extra = Math.max(0, (r.projected ?? r.spent) - r.spent);
        return (
          <li key={r.id} className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-small">
              <span className="flex items-center gap-2 font-semibold">
                <span aria-hidden>{c.emoji}</span>
                {c.name}
              </span>
              <span className="num text-ink-2">
                <span className="font-semibold text-ink">{rupees(r.spent)}</span>
                {r.projected !== undefined && extra >= 1 && <> of about {rupees(r.projected)}</>}
              </span>
            </div>
            <div className="relative h-3" role="img" aria-label={`${c.name}: ${rupees(r.spent)} spent${r.projected !== undefined ? `, about ${rupees(r.projected)} expected` : ''}`}>
              <div className="absolute inset-y-0 left-0 flex w-full">
                <div className="h-full rounded-l-[3px]" style={{ width: `${(r.spent / max) * 100}%`, background: c.color, borderRadius: extra >= 1 ? '3px 0 0 3px' : '3px 4px 4px 3px' }} />
                {extra >= 1 && (
                  <div className="ml-[2px] h-full rounded-r-[4px]" style={{ width: `${(extra / max) * 100}%`, background: `${c.color}38` }} />
                )}
              </div>
              {r.usual !== undefined && r.usual > 0 && (
                <div className="absolute -top-0.5 -bottom-0.5 w-[2px] rounded bg-ink-2" style={{ left: `${(r.usual / max) * 100}%` }} title={`Usual ${rupees(r.usual)}`} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Daily spending columns with a dashed line for the average daily limit. */
export function DailyColumns({ days, limit, label }: { days: { date: string; spent: number; limit: number }[]; limit: number; label: string }) {
  const [tip, setTip] = useState<number | null>(null);
  const W = 340;
  const H = 150;
  const pad = { l: 34, r: 6, t: 14, b: 20 };
  const n = Math.max(days.length, 1);
  const max = Math.max(limit * 1.15, ...days.map((d) => d.spent), 1);
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / top);
  const slot = (W - pad.l - pad.r) / n;
  const bw = Math.min(24, Math.max(3, slot - 3));
  const ticks = [0, step, 2 * step, 3 * step].filter((t) => t <= top);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--color-ink-2)" className="num">{compact(t)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = pad.l + i * slot + (slot - bw) / 2;
          const h = Math.max(0, y(0) - y(d.spent));
          const over = d.spent > d.limit + 0.5;
          return (
            <g key={d.date} onClick={() => setTip(tip === i ? null : i)} style={{ cursor: 'pointer' }}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {h > 0 && <path d={roundTop(x, y(0) - h, bw, h, Math.min(4, bw / 2))} fill={over ? 'var(--color-serious)' : 'var(--color-note)'} opacity={tip === null || tip === i ? 1 : 0.45} />}
              {(i === 0 || (i + 1) % 5 === 0) && (
                <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--color-ink-2)">{Number(d.date.slice(8))}</text>
              )}
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={y(limit)} y2={y(limit)} stroke="var(--color-ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
        <text x={W - pad.r} y={y(limit) - 4} textAnchor="end" fontSize="10" fill="var(--color-ink-2)">Daily limit {rupees(limit)}</text>
      </svg>
      {tip !== null && days[tip] && (
        <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-micro text-white shadow">
          <b>{Number(days[tip].date.slice(8))}:</b> spent {rupees(days[tip].spent)}, limit that day {rupees(days[tip].limit)}
        </div>
      )}
      <p className="mt-1 flex items-center gap-4 text-micro text-ink-2">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-note" />Inside that day’s limit</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-serious" />Over the limit</span>
      </p>
    </div>
  );
}

/** Month totals, newest on the right, value on each cap. */
export function MonthColumns({ months, label }: { months: { label: string; value: number; current?: boolean }[]; label: string }) {
  const W = 340;
  const H = 140;
  const pad = { l: 6, r: 6, t: 22, b: 20 };
  const max = Math.max(1, ...months.map((m) => m.value));
  const slot = (W - pad.l - pad.r) / Math.max(1, months.length);
  const bw = Math.min(24, slot - 10);
  const base = H - pad.b;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
      <line x1={pad.l} x2={W - pad.r} y1={base} y2={base} stroke="var(--color-line)" />
      {months.map((m, i) => {
        const h = ((base - pad.t) * m.value) / max;
        const x = pad.l + i * slot + (slot - bw) / 2;
        return (
          <g key={m.label}>
            {h > 0 && <path d={roundTop(x, base - h, bw, h, 4)} fill={m.current ? 'var(--color-note)' : 'var(--color-note-2)'} />}
            <text x={x + bw / 2} y={base - h - 6} textAnchor="middle" fontSize="10.5" fontWeight={600} fill="var(--color-ink)" className="num">{m.value ? compact(m.value) : ''}</text>
            <text x={x + bw / 2} y={H - 5} textAnchor="middle" fontSize="10.5" fill="var(--color-ink-2)">{m.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

function roundTop(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h, w / 2);
  return `M${x} ${y + h}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + w - rr}Q${x + w} ${y} ${x + w} ${y + rr}V${y + h}Z`;
}

function niceStep(max: number) {
  const raw = max / 3;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
