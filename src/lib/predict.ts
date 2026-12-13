// Predicts this month's spending from the last 3 months (weights 50/30/20),
// then blends in how fast you are actually spending as the month goes on.
import { CATEGORIES, type CategoryId } from './categories';
import { addMonths, monthOf, today, type ISODate, type MonthKey } from './dates';
import { emptyByCategory, inMonth, monthStatus, type MonthStatus } from './budget';
import type { Snapshot, Txn } from './types';

export const WEIGHTS = [0.5, 0.3, 0.2];

/** Counted for prediction: everyday spending from free money, not one-time spends, not autopay. */
const counts = (t: Txn) => t.kind === 'spend' && t.source === 'free' && !t.oneTime;

export function monthHasData(s: Snapshot, m: MonthKey) {
  return s.plans.some((p) => p.month === m) || s.txns.some((t) => monthOf(t.date) === m);
}

export function categoryTotals(s: Snapshot, m: MonthKey, filter: (t: Txn) => boolean = counts) {
  const out = emptyByCategory();
  for (const t of s.txns) if (monthOf(t.date) === m && filter(t)) out[t.category] += t.amount;
  return out;
}

export interface CatPrediction {
  id: CategoryId;
  /** last 3 months, newest first (null = no data that month) */
  history: (number | null)[];
  /** weighted 3-month estimate for a full month */
  usual: number;
  spent: number;
  projected: number;
}

export interface Prediction {
  monthsUsed: number;
  cats: CatPrediction[];
  usualTotal: number;
  spentTotal: number;
  projectedTotal: number;
  /** spending still expected after today */
  futureSpend: number;
  /** free money expected to be left at month end */
  projectedLeft: number;
  status: MonthStatus;
}

export function predict(s: Snapshot, month: MonthKey, now: ISODate = today()): Prediction {
  const status = monthStatus(s, month, now);
  const past = [1, 2, 3].map((k) => addMonths(month, -k));
  const has = past.map((m) => monthHasData(s, m));
  const totals = past.map((m) => categoryTotals(s, m));
  const wsum = WEIGHTS.reduce((a, w, i) => a + (has[i] ? w : 0), 0);
  const monthsUsed = has.filter(Boolean).length;

  const current = s.txns.filter(inMonth(month));
  const spentAll = emptyByCategory();
  const spentRegular = emptyByCategory();
  for (const t of current) {
    if (t.kind !== 'spend' || t.source !== 'free') continue;
    spentAll[t.category] += t.amount;
    if (!t.oneTime) spentRegular[t.category] += t.amount;
  }

  const f = status.daysIn ? status.dayNum / status.daysIn : 0;
  const remainingDays = Math.max(0, status.daysIn - status.dayNum);

  const cats = CATEGORIES.map((c): CatPrediction => {
    const usual = wsum > 0 ? past.reduce((a, _m, i) => a + (has[i] ? (WEIGHTS[i] / wsum) * totals[i][c.id] : 0), 0) : 0;
    const histDaily = usual / status.daysIn;
    const paceDaily = status.dayNum > 0 ? spentRegular[c.id] / status.dayNum : 0;
    const daily = wsum === 0 ? paceDaily : status.dayNum === 0 ? histDaily : histDaily * (1 - f) + paceDaily * f;
    return {
      id: c.id,
      history: past.map((_m, i) => (has[i] ? totals[i][c.id] : null)),
      usual,
      spent: spentAll[c.id],
      projected: spentAll[c.id] + daily * remainingDays,
    };
  });

  const usualTotal = cats.reduce((a, c) => a + c.usual, 0);
  const spentTotal = cats.reduce((a, c) => a + c.spent, 0);
  const projectedTotal = cats.reduce((a, c) => a + c.projected, 0);
  const futureSpend = projectedTotal - spentTotal;
  return {
    monthsUsed,
    cats,
    usualTotal,
    spentTotal,
    projectedTotal,
    futureSpend,
    projectedLeft: status.free - futureSpend,
    status,
  };
}
