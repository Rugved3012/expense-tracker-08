// Everything that changes data goes through here.
import { CAT, type CategoryId } from './categories';
import { classify, merchantKey, train, type Model } from './classifier';
import { db, getKV, readSnapshot, setKV, type AppDB } from './db';
import { addMonths, monthOf, today, type ISODate, type MonthKey } from './dates';
import { autopayRef, duePosts } from './mandates';
import { emergencyBalance, goalBalance, monthStatus } from './budget';
import type { Parsed } from './parsed';
import { makeSeal, verifySeal } from './seal';
import { equalShares } from './splits';
import type { Frequency, Goal, Mandate, MonthPlan, Origin, SplitBill, Txn, Who } from './types';

const now = () => Date.now();

async function deviceSalt(d: AppDB) {
  let salt = await getKV<string | null>('salt', null, d);
  if (!salt) {
    salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await setKV('salt', salt, d);
  }
  return salt;
}

/** Locks the month. After this the amount and emergency share can never change. */
export async function lockMonth(month: MonthKey, amount: number, emergencyPct: number, d: AppDB = db, date: ISODate = today()) {
  if (!(amount > 0)) throw new Error('Enter the amount you want to lock.');
  if (await d.plans.get(month)) throw new Error('This month is already locked.');
  const emergencyAmount = Math.round((amount * emergencyPct) / 100);
  const base = { month, amount, emergencyPct, emergencyAmount, lockedAt: now() };
  const plan: MonthPlan = { ...base, seal: await makeSeal(base, await deviceSalt(d)) };
  const goals = await d.goals.toArray();
  await d.transaction('rw', [d.plans, d.emergency, d.goalEntries], async () => {
    await d.plans.add(plan);
    if (emergencyAmount > 0) {
      await d.emergency.add({ date, month, amount: emergencyAmount, kind: 'deposit', reason: 'Monthly share', createdAt: now() });
    }
    for (const g of goals) {
      if (g.doneAt || !(g.monthly > 0)) continue;
      await d.goalEntries.add({ goalId: g.id!, date, month, amount: g.monthly, kind: 'auto', createdAt: now() });
    }
  });
  return plan;
}

export async function checkSeals(d: AppDB = db) {
  const salt = await deviceSalt(d);
  const plans = await d.plans.toArray();
  const bad: string[] = [];
  for (const p of plans) if (!(await verifySeal(p, salt))) bad.push(p.month);
  return bad;
}

export async function getModel(d: AppDB = db): Promise<Model> {
  const [txns, rules] = await Promise.all([d.txns.toArray(), d.rules.toArray()]);
  return train(txns, rules);
}

export async function addTxn(t: Omit<Txn, 'createdAt'>, d: AppDB = db) {
  return d.txns.add({ ...t, createdAt: now() });
}

/** Changing a category teaches the app: every future payment to this merchant gets the same category. */
export async function setCategory(id: number, category: CategoryId, d: AppDB = db) {
  const t = await d.txns.get(id);
  if (!t) return;
  await d.txns.update(id, { category });
  await learn(t.merchant, category, d);
}

export async function learn(merchant: string, category: CategoryId, d: AppDB = db) {
  const key = merchantKey(merchant);
  if (!key) return;
  const old = await d.rules.get(key);
  await d.rules.put({ key, name: merchant.trim() || old?.name, category, count: (old?.count ?? 0) + 1, updatedAt: now() });
}

export async function updateTxn(id: number, patch: Partial<Txn>, d: AppDB = db) {
  await d.txns.update(id, patch);
  if (patch.category && patch.merchant !== undefined) await learn(patch.merchant, patch.category, d);
}

export const deleteTxn = (id: number, d: AppDB = db) => d.txns.delete(id);

export interface ImportRow extends Parsed {
  include: boolean;
  category: CategoryId;
  duplicate: boolean;
  saveAsAutopay?: boolean;
}

/** Adds a guessed category and flags rows that are already saved. */
export async function prepareImport(rows: Parsed[], d: AppDB = db): Promise<ImportRow[]> {
  const model = await getModel(d);
  const txns = await d.txns.toArray();
  return rows.map((r) => {
    const duplicate = txns.some(
      (t) =>
        (r.ref && t.ref === r.ref) ||
        (t.date === r.date && Math.abs(t.amount - r.amount) < 0.01 && merchantKey(t.merchant) === merchantKey(r.merchant)),
    );
    return { ...r, category: classify(model, r.merchant).category, include: !duplicate, duplicate };
  });
}

export async function commitImport(rows: ImportRow[], origin: Origin, d: AppDB = db) {
  const model = await getModel(d);
  const mandates = await d.mandates.toArray();
  let added = 0;
  let learned = 0;
  for (const r of rows) {
    if (!r.include) continue;
    const guess = classify(model, r.merchant).category;
    if (guess !== r.category) {
      await learn(r.merchant, r.category, d);
      learned++;
    }
    let mandateId: number | undefined;
    if (r.direction === 'debit' && (r.mandate || r.saveAsAutopay)) {
      const key = merchantKey(r.merchant);
      const found = mandates.find((m) => merchantKey(m.name) === key && Math.abs(m.amount - r.amount) <= Math.max(5, m.amount * 0.1));
      if (found) mandateId = found.id;
      else if (r.saveAsAutopay) {
        mandateId = await d.mandates.add({ name: r.merchant, amount: r.amount, frequency: 'monthly', startDate: r.date, category: r.category, active: true, createdAt: now() });
      }
    }
    await d.txns.add({
      date: r.date,
      time: r.time,
      amount: r.amount,
      kind: r.direction === 'credit' ? 'income' : 'spend',
      category: r.direction === 'credit' ? 'other' : r.category,
      merchant: r.merchant,
      source: mandateId ? 'mandate' : 'free',
      origin,
      ref: r.ref,
      mandateId,
      note: r.direction === 'credit' ? 'Money received' : undefined,
      createdAt: now(),
    });
    added++;
  }
  return { added, learned };
}

/* ---------- Emergency fund ---------- */

export async function emergencyWithdraw(amount: number, reason: string, category: CategoryId, d: AppDB = db, date: ISODate = today()) {
  const bal = emergencyBalance(await readSnapshot(d));
  if (!(amount > 0)) throw new Error('Enter an amount.');
  if (amount > bal) throw new Error(`The fund has ${bal.toFixed(0)} rupees. You can take up to that.`);
  if (!reason.trim()) throw new Error('Say what it’s for. It stays in your history.');
  await d.transaction('rw', [d.emergency, d.txns], async () => {
    await d.emergency.add({ date, month: monthOf(date), amount, kind: 'withdraw', reason: reason.trim(), createdAt: now() });
    await d.txns.add({ date, amount, kind: 'spend', category, merchant: reason.trim(), source: 'emergency', origin: 'emergency', note: 'From emergency fund', createdAt: now() });
  });
}

export async function emergencyTopUp(amount: number, d: AppDB = db, date: ISODate = today()) {
  if (!(amount > 0)) throw new Error('Enter an amount.');
  const st = monthStatus(await readSnapshot(d), monthOf(date), date);
  if (!st.locked) throw new Error('Lock this month first.');
  if (amount > st.free) throw new Error('That’s more than the free money left this month.');
  await d.emergency.add({ date, month: monthOf(date), amount, kind: 'deposit', reason: 'Top-up', createdAt: now() });
}

/* ---------- Goal jars ---------- */

export const addGoal = (g: Omit<Goal, 'id' | 'createdAt'>, d: AppDB = db) => d.goals.add({ ...g, createdAt: now() });
export const updateGoal = (id: number, patch: Partial<Goal>, d: AppDB = db) => d.goals.update(id, patch);

export async function goalTopUp(goalId: number, amount: number, d: AppDB = db, date: ISODate = today()) {
  const st = monthStatus(await readSnapshot(d), monthOf(date), date);
  if (!st.locked) throw new Error('Lock this month first.');
  if (!(amount > 0)) throw new Error('Enter an amount.');
  if (amount > st.free) throw new Error('That’s more than the free money left this month.');
  await d.goalEntries.add({ goalId, date, month: monthOf(date), amount, kind: 'manual', createdAt: now() });
}

/** Spend the jar on what it was for. */
export async function spendGoal(goalId: number, d: AppDB = db, date: ISODate = today()) {
  const s = await readSnapshot(d);
  const g = s.goals.find((x) => x.id === goalId);
  if (!g) return;
  const bal = goalBalance(s, goalId);
  await d.transaction('rw', [d.goalEntries, d.txns, d.goals], async () => {
    if (bal > 0) {
      await d.goalEntries.add({ goalId, date, month: monthOf(date), amount: bal, kind: 'spend', createdAt: now() });
      const model = train(s.txns, s.rules);
      await d.txns.add({ date, amount: bal, kind: 'spend', category: classify(model, g.name).category, merchant: g.name, source: 'goal', origin: 'goal', goalId, note: 'Paid from goal jar', createdAt: now() });
    }
    await d.goals.update(goalId, { doneAt: now() });
  });
}

/** Moves last month's leftover into a jar or the emergency fund. */
export async function sweepLeftover(target: { goalId: number } | 'emergency', d: AppDB = db, date: ISODate = today()) {
  const prev = addMonths(monthOf(date), -1);
  const st = monthStatus(await readSnapshot(d), prev, date);
  const left = Math.floor(st.free);
  if (!st.locked || left <= 0) return 0;
  const lastDay = `${prev}-${String(st.daysIn).padStart(2, '0')}`;
  if (target === 'emergency') await d.emergency.add({ date: lastDay, month: prev, amount: left, kind: 'deposit', reason: `Leftover from ${prev}`, createdAt: now() });
  else await d.goalEntries.add({ goalId: target.goalId, date: lastDay, month: prev, amount: left, kind: 'sweep', createdAt: now() });
  return left;
}

/* ---------- Autopay ---------- */

export async function addMandate(m: { name: string; amount: number; frequency: Frequency; startDate: ISODate; trackFrom?: ISODate; category: CategoryId; app?: string }, d: AppDB = db) {
  return d.mandates.add({ ...m, active: true, createdAt: now() });
}
export const updateMandate = (id: number, patch: Partial<Mandate>, d: AppDB = db) => d.mandates.update(id, patch);

/** Records every autopay debit that is due and not yet saved. Safe to run on every app start. */
export async function runAutopay(d: AppDB = db, date: ISODate = today()) {
  const [mandates, txns] = await Promise.all([d.mandates.toArray(), d.txns.toArray()]);
  const due = duePosts(mandates, txns, date);
  for (const { mandate: m, date: when } of due) {
    await d.txns.add({
      date: when,
      amount: m.amount,
      kind: 'spend',
      category: m.category,
      merchant: m.name,
      source: 'mandate',
      origin: 'autopay',
      ref: autopayRef(m.id!, when),
      mandateId: m.id,
      note: 'Autopay',
      createdAt: now(),
    });
  }
  return due.length;
}

/* ---------- Split bills ---------- */

export async function addPerson(name: string, upi?: string, d: AppDB = db) {
  const clean = name.trim();
  const existing = (await d.people.toArray()).find((p) => p.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing.id!;
  return d.people.add({ name: clean, upi: upi?.trim() || undefined });
}

export async function addSplit(
  bill: { title: string; date: ISODate; total: number; paidBy: Who; who: Who[]; category: CategoryId; shares?: { who: Who; amount: number }[] },
  d: AppDB = db,
) {
  const shares = bill.shares
    ? bill.shares.map((s) => ({ ...s, settled: s.who === bill.paidBy }))
    : equalShares(bill.total, bill.who).map((s) => ({ ...s, settled: s.who === bill.paidBy }));
  const total = Math.round(shares.reduce((a, s) => a + s.amount, 0) * 100) / 100;
  const record: SplitBill = { title: bill.title, date: bill.date, total, paidBy: bill.paidBy, shares, category: bill.category, createdAt: now() };
  return d.transaction('rw', [d.splits, d.txns], async () => {
    const id = await d.splits.add(record);
    if (bill.paidBy === 'me') {
      const mine = shares.find((s) => s.who === 'me')?.amount ?? 0;
      if (mine > 0) await d.txns.add({ date: bill.date, amount: mine, kind: 'spend', category: bill.category, merchant: bill.title, source: 'free', origin: 'split', splitId: id, note: 'Your share', createdAt: now() });
      const lent = Math.round((total - mine) * 100) / 100;
      if (lent > 0) await d.txns.add({ date: bill.date, amount: lent, kind: 'lend', category: bill.category, merchant: `${bill.title} (friends’ share)`, source: 'free', origin: 'split', splitId: id, note: 'Comes back when friends pay', createdAt: now() });
    }
    return id;
  });
}

/** Marks a share as paid. When a friend pays you, it goes back into free money; when you pay, it counts as your spend. */
export async function settleShare(splitId: number, who: Who, d: AppDB = db, date: ISODate = today()) {
  const b = await d.splits.get(splitId);
  if (!b) return;
  const share = b.shares.find((s) => s.who === who);
  if (!share || share.settled) return;
  const shares = b.shares.map((s) => (s.who === who ? { ...s, settled: true } : s));
  await d.transaction('rw', [d.splits, d.txns], async () => {
    await d.splits.update(splitId, { shares });
    if (b.paidBy === 'me' && who !== 'me') {
      await d.txns.add({ date, amount: share.amount, kind: 'settle', category: b.category, merchant: `${b.title} (paid back)`, source: 'free', origin: 'split', splitId, createdAt: now() });
    } else if (b.paidBy !== 'me' && who === 'me') {
      await d.txns.add({ date, amount: share.amount, kind: 'spend', category: b.category, merchant: b.title, source: 'free', origin: 'split', splitId, note: 'Your share', createdAt: now() });
    }
  });
}

/** Settles everything between you and one person. */
export async function settlePerson(personId: number, d: AppDB = db, date: ISODate = today()) {
  for (const b of await d.splits.toArray()) {
    if (b.paidBy === 'me') await settleShare(b.id!, personId, d, date);
    else if (b.paidBy === personId) await settleShare(b.id!, 'me', d, date);
  }
}

/* ---------- Data ---------- */

export async function exportAll(d: AppDB = db) {
  const snap = await readSnapshot(d);
  const kv = await d.kv.toArray();
  return JSON.stringify({ app: 'project08', version: 1, exportedAt: new Date().toISOString(), ...snap, kv }, null, 2);
}

export async function wipeAll(d: AppDB = db) {
  await d.delete();
  await d.open();
}

export async function importAll(json: string, d: AppDB = db) {
  const data = JSON.parse(json);
  if (data.app !== 'project08') throw new Error('This file isn’t a backup from this app.');
  await wipeAll(d);
  await d.transaction('rw', d.tables, async () => {
    for (const t of ['txns', 'plans', 'emergency', 'goals', 'goalEntries', 'mandates', 'people', 'splits', 'rules', 'kv'] as const) {
      if (Array.isArray(data[t])) await (d[t] as unknown as { bulkAdd: (x: unknown[]) => Promise<unknown> }).bulkAdd(data[t]);
    }
  });
}

export const categoryName = (c: CategoryId) => CAT[c].name;
