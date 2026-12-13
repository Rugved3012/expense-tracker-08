import Dexie, { type Table } from 'dexie';
import type { EmergencyEntry, Goal, GoalEntry, KV, LearnRule, Mandate, MonthPlan, Person, Snapshot, SplitBill, Txn } from './types';

export class AppDB extends Dexie {
  txns!: Table<Txn, number>;
  plans!: Table<MonthPlan, string>;
  emergency!: Table<EmergencyEntry, number>;
  goals!: Table<Goal, number>;
  goalEntries!: Table<GoalEntry, number>;
  mandates!: Table<Mandate, number>;
  people!: Table<Person, number>;
  splits!: Table<SplitBill, number>;
  rules!: Table<LearnRule, string>;
  kv!: Table<KV, string>;

  constructor(name = 'project08') {
    super(name);
    this.version(1).stores({
      txns: '++id, date, category, kind, source, ref, mandateId, splitId',
      plans: 'month',
      emergency: '++id, month, date',
      goals: '++id',
      goalEntries: '++id, goalId, month',
      mandates: '++id',
      people: '++id, name',
      splits: '++id, date',
      rules: 'key',
      kv: 'key',
    });
    // A locked month can never be edited or removed, only read.
    this.plans.hook('updating', () => {
      throw new Error('This month is locked. Its amount can’t be changed.');
    });
    this.plans.hook('deleting', () => {
      throw new Error('This month is locked. It can’t be deleted.');
    });
  }
}

export const db = new AppDB();

export async function readSnapshot(d: AppDB = db): Promise<Snapshot> {
  const [txns, plans, emergency, goals, goalEntries, mandates, people, splits, rules] = await Promise.all([
    d.txns.toArray(),
    d.plans.toArray(),
    d.emergency.toArray(),
    d.goals.toArray(),
    d.goalEntries.toArray(),
    d.mandates.toArray(),
    d.people.toArray(),
    d.splits.toArray(),
    d.rules.toArray(),
  ]);
  return { txns, plans, emergency, goals, goalEntries, mandates, people, splits, rules };
}

export async function getKV<T>(key: string, fallback: T, d: AppDB = db): Promise<T> {
  const row = await d.kv.get(key);
  return row ? (row.value as T) : fallback;
}
export const setKV = (key: string, value: unknown, d: AppDB = db) => d.kv.put({ key, value });
