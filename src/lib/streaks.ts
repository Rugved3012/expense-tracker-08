// Day-by-day check: did you stay inside that day's safe-to-spend limit?
import { addDays, addMonths, daysInMonth, monthOf, today, type ISODate, type MonthKey } from './dates';
import { isFreeIn, isFreeOut, monthStatus } from './budget';
import type { Snapshot } from './types';

export interface DayRecord {
  date: ISODate;
  limit: number;
  spent: number;
  under: boolean;
  noSpend: boolean;
}

export function monthDays(s: Snapshot, month: MonthKey, now: ISODate = today()): DayRecord[] {
  if (!s.plans.some((p) => p.month === month)) return [];
  const st = monthStatus(s, month, now);
  const days = daysInMonth(month);
  const last = month === monthOf(now) ? st.dayNum : month < monthOf(now) ? days : 0;
  const out: DayRecord[] = [];
  let free = st.spendable;
  for (let d = 1; d <= last; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const ts = s.txns.filter((t) => t.date === date);
    const out$ = ts.filter(isFreeOut).reduce((a, t) => a + t.amount, 0);
    const in$ = ts.filter(isFreeIn).reduce((a, t) => a + t.amount, 0);
    const limit = Math.max(0, free / (days - d + 1));
    const spent = out$ - in$;
    out.push({ date, limit, spent, under: spent <= limit + 0.5, noSpend: out$ === 0 });
    free -= spent;
  }
  return out;
}

export interface Streaks {
  current: number;
  best: number;
  noSpendDays: number;
  days: DayRecord[];
}

export function streaks(s: Snapshot, now: ISODate = today()): Streaks {
  const month = monthOf(now);
  const all: DayRecord[] = [];
  for (let k = 5; k >= 0; k--) all.push(...monthDays(s, addMonths(month, -k), now));
  // A month without a lock breaks the chain.
  let best = 0;
  let run = 0;
  let prev: ISODate | null = null;
  for (const d of all) {
    const continuous = prev === null || addDays(prev, 1) === d.date;
    run = d.under ? (continuous ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = d.date;
  }
  const current = all.length && all[all.length - 1].date === now ? run : 0;
  const days = all.filter((d) => monthOf(d.date) === month);
  return { current, best, noSpendDays: days.filter((d) => d.noSpend).length, days };
}
