import type { CategoryId } from './categories';
import type { ISODate, MonthKey } from './dates';

/** Where the money for a debit came from. */
export type Source = 'free' | 'emergency' | 'mandate' | 'goal';
/** spend = real expense; lend = you paid for friends (comes back); settle = a friend paid you back; income = extra money, outside the lock */
export type Kind = 'spend' | 'lend' | 'settle' | 'income';
export type Origin = 'manual' | 'sms' | 'screenshot' | 'receipt' | 'autopay' | 'split' | 'demo' | 'emergency' | 'goal';

export interface Txn {
  id?: number;
  date: ISODate;
  time?: string;
  amount: number;
  kind: Kind;
  category: CategoryId;
  merchant: string;
  note?: string;
  source: Source;
  oneTime?: boolean;
  origin: Origin;
  ref?: string;
  mandateId?: number;
  splitId?: number;
  goalId?: number;
  createdAt: number;
}

export interface MonthPlan {
  month: MonthKey;
  amount: number;
  emergencyPct: number;
  emergencyAmount: number;
  lockedAt: number;
  seal: string;
}

export interface EmergencyEntry {
  id?: number;
  date: ISODate;
  month: MonthKey;
  amount: number;
  kind: 'deposit' | 'withdraw';
  reason: string;
  createdAt: number;
}

export interface Goal {
  id?: number;
  name: string;
  emoji: string;
  target: number;
  monthly: number;
  createdAt: number;
  doneAt?: number;
}

export interface GoalEntry {
  id?: number;
  goalId: number;
  date: ISODate;
  month: MonthKey;
  amount: number;
  /** auto = monthly auto-save at lock time; manual = top-up from free money; sweep = last month's leftover; spend = money used from the jar */
  kind: 'auto' | 'manual' | 'sweep' | 'spend';
  createdAt: number;
}

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Mandate {
  id?: number;
  name: string;
  amount: number;
  frequency: Frequency;
  startDate: ISODate;
  /** debits before this date are not tracked (they happened before you added the mandate) */
  trackFrom?: ISODate;
  category: CategoryId;
  app?: string;
  active: boolean;
  createdAt: number;
}

export interface Person {
  id?: number;
  name: string;
  upi?: string;
}

export type Who = 'me' | number;

export interface Share {
  who: Who;
  amount: number;
  settled: boolean;
}

export interface SplitBill {
  id?: number;
  title: string;
  date: ISODate;
  total: number;
  paidBy: Who;
  shares: Share[];
  category: CategoryId;
  createdAt: number;
}

/** A merchant the app has learned: normalised key -> category. */
export interface LearnRule {
  key: string;
  /** How the merchant was written when the app learned it, for display. */
  name?: string;
  category: CategoryId;
  count: number;
  updatedAt: number;
}

export interface KV {
  key: string;
  value: unknown;
}

/** Everything the money engine needs, read once from the database. */
export interface Snapshot {
  txns: Txn[];
  plans: MonthPlan[];
  emergency: EmergencyEntry[];
  goals: Goal[];
  goalEntries: GoalEntry[];
  mandates: Mandate[];
  people: Person[];
  splits: SplitBill[];
  rules: LearnRule[];
}

export const emptySnapshot = (): Snapshot => ({
  txns: [], plans: [], emergency: [], goals: [], goalEntries: [], mandates: [], people: [], splits: [], rules: [],
});
