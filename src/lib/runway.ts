// What-if runway: the rest of the month as a strip of days. Put a planned purchase on a
// day and see what each day's limit becomes, and whether the month still lands.
import { addDays, monthEnd, type ISODate } from './dates';
import type { MonthStatus } from './budget';
import type { Prediction } from './predict';

export interface RunwayDay {
  date: ISODate;
  /** the day's safe-to-spend if you keep to your limits */
  limit: number;
  kind: 'before' | 'buy' | 'after' | 'empty';
}

export interface RunwayResult {
  days: RunwayDay[];
  /** today's limit without the purchase */
  base: number;
  /** free on the morning of the purchase day, if every day before it uses its full limit */
  atBuy: number;
  /** free at the start of today */
  freeStart: number;
  /** each day's limit from the purchase day on */
  after: number;
  /** if you start saving for it today instead: every day's limit */
  spread: number;
  /** how much less a day that is */
  cutPerDay: number;
  /** likely left on the last day at your usual pace, after buying */
  projectedLeft: number;
  /** at your usual pace, the day the money runs out (null: it lasts) */
  runOut: ISODate | null;
  verdict: 'fits' | 'tight' | 'no';
}

const floor = (v: number) => Math.floor(v);

/**
 * buyIndex: 0 is today. Days before the purchase keep today's limit; the purchase and
 * the days after share what is left.
 */
export function runway(st: MonthStatus, pr: Prediction, now: ISODate, amount: number, buyIndex: number): RunwayResult {
  const n = Math.max(1, st.daysLeft);
  const k = Math.max(0, Math.min(n - 1, buyIndex));
  const freeStart = st.free + st.spentToday; // free at the start of today
  const base = freeStart / n;
  const atBuy = freeStart - base * k; // what's left on the morning of the purchase day
  const after = (atBuy - amount) / (n - k);
  const spread = (freeStart - amount) / n;

  const days: RunwayDay[] = Array.from({ length: n }, (_, i) => {
    const date = addDays(now, i);
    if (i < k) return { date, limit: floor(base), kind: 'before' };
    if (after < 0) return { date, limit: 0, kind: i === k ? 'buy' : 'empty' };
    return { date, limit: floor(after), kind: i === k ? 'buy' : 'after' };
  });

  const projectedLeft = pr.projectedLeft - amount;
  // at the usual pace, when does the money run out?
  let runOut: ISODate | null = null;
  const pace = st.pace;
  if (st.free - amount <= 0) runOut = addDays(now, k);
  else if (pace > 0) {
    const d = addDays(now, Math.ceil((st.free - amount) / pace));
    if (d < monthEnd(st.month)) runOut = d;
  }
  const verdict: RunwayResult['verdict'] = after < 0 ? 'no' : projectedLeft < 0 ? 'tight' : 'fits';
  return {
    days,
    base: floor(base),
    atBuy: floor(atBuy),
    freeStart: floor(freeStart),
    after: floor(Math.max(0, after)),
    spread: floor(Math.max(0, spread)),
    cutPerDay: Math.ceil(amount / n),
    projectedLeft,
    runOut: verdict === 'fits' ? null : runOut,
    verdict,
  };
}
