// The money engine: what is locked, what is reserved and what is safe to spend.
import { CATEGORIES, type CategoryId } from './categories';
import { addDays, daysInMonth, dayOf, monthOf, today, type ISODate, type MonthKey } from './dates';
import { reservedForMonth } from './mandates';
import type { Snapshot, Txn } from './types';

export const inMonth = (m: MonthKey) => (t: { date: ISODate }) => monthOf(t.date) === m;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Debits paid from this month's free money (spending and money lent to friends). */
export const isFreeOut = (t: Txn) => t.source === 'free' && (t.kind === 'spend' || t.kind === 'lend');
/** Friends paying you back adds to free money. */
export const isFreeIn = (t: Txn) => t.kind === 'settle';
export const isSpend = (t: Txn) => t.kind === 'spend';

export function emergencyBalance(s: Snapshot) {
  return sum(s.emergency.map((e) => (e.kind === 'deposit' ? e.amount : -e.amount)));
}

export function goalBalance(s: Snapshot, goalId: number) {
  return sum(
    s.goalEntries.filter((g) => g.goalId === goalId).map((g) => (g.kind === 'spend' ? -g.amount : g.amount)),
  );
}

export function emptyByCategory(): Record<CategoryId, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<CategoryId, number>;
}

export function spendByCategory(txns: Txn[], filter: (t: Txn) => boolean = () => true) {
  const out = emptyByCategory();
  for (const t of txns) if (isSpend(t) && filter(t)) out[t.category] += t.amount;
  return out;
}

export interface MonthStatus {
  month: MonthKey;
  locked: boolean;
  amount: number;
  emergencyIn: number;
  goalsOut: number;
  autopay: { paid: number; upcoming: number; total: number };
  /** amount minus emergency, goals and autopay */
  spendable: number;
  spentFree: number;
  settledBack: number;
  /** what is still free to spend this month (can go negative) */
  free: number;
  extraIncome: number;
  daysIn: number;
  /** today's day number in this month (daysIn for past months) */
  dayNum: number;
  daysLeft: number;
  spentToday: number;
  allowanceToday: number;
  leftToday: number;
  /** average free spending per day so far, one-time spends left out */
  pace: number;
  runOutDate: ISODate | null;
  byCategory: Record<CategoryId, number>;
}

export function monthStatus(s: Snapshot, month: MonthKey, now: ISODate = today()): MonthStatus {
  const plan = s.plans.find((p) => p.month === month);
  const txns = s.txns.filter(inMonth(month));
  const amount = plan?.amount ?? 0;
  const emergencyIn = sum(s.emergency.filter((e) => e.month === month && e.kind === 'deposit').map((e) => e.amount));
  const goalsOut = sum(s.goalEntries.filter((g) => g.month === month && g.kind !== 'spend').map((g) => g.amount));
  const autopay = reservedForMonth(s.mandates, s.txns, month);
  const spendable = amount - emergencyIn - goalsOut - autopay.total;

  const spentFree = sum(txns.filter(isFreeOut).map((t) => t.amount));
  const settledBack = sum(txns.filter(isFreeIn).map((t) => t.amount));
  const free = spendable - spentFree + settledBack;
  const extraIncome = sum(txns.filter((t) => t.kind === 'income').map((t) => t.amount));

  const daysIn = daysInMonth(month);
  const nowMonth = monthOf(now);
  const dayNum = month < nowMonth ? daysIn : month > nowMonth ? 0 : dayOf(now);
  const daysLeft = month === nowMonth ? daysIn - dayNum + 1 : month > nowMonth ? daysIn : 0;

  const todays = txns.filter((t) => t.date === now);
  const spentToday = sum(todays.filter(isFreeOut).map((t) => t.amount)) - sum(todays.filter(isFreeIn).map((t) => t.amount));
  const freeAtStartOfToday = free + spentToday;
  // whole rupees, rounded down, so the app never calls more money safe than there is
  const allowanceToday = daysLeft > 0 ? Math.max(0, Math.floor(freeAtStartOfToday / daysLeft)) : 0;
  const leftToday = allowanceToday - spentToday;

  const regular = sum(txns.filter((t) => isFreeOut(t) && !t.oneTime).map((t) => t.amount));
  const pace = dayNum > 0 ? regular / dayNum : 0;
  let runOutDate: ISODate | null = null;
  if (month === nowMonth && plan) {
    if (free <= 0) runOutDate = now;
    else if (pace > 0) {
      const d = addDays(now, Math.ceil(free / pace));
      if (monthOf(d) === month && dayOf(d) < daysIn) runOutDate = d;
    }
  }

  return {
    month,
    locked: !!plan,
    amount,
    emergencyIn,
    goalsOut,
    autopay,
    spendable,
    spentFree,
    settledBack,
    free,
    extraIncome,
    daysIn,
    dayNum,
    daysLeft,
    spentToday,
    allowanceToday,
    leftToday,
    pace,
    runOutDate,
    byCategory: spendByCategory(txns),
  };
}
