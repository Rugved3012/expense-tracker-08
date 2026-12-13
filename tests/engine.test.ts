import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDB, readSnapshot } from '../src/lib/db';
import {
  addMandate, addSplit, addTxn, checkSeals, commitImport, emergencyWithdraw, goalTopUp, lockMonth, prepareImport,
  runAutopay, setCategory, settlePerson, addPerson, addGoal, getModel,
} from '../src/lib/actions';
import { monthStatus, emergencyBalance } from '../src/lib/budget';
import { predict } from '../src/lib/predict';
import { occurrences } from '../src/lib/mandates';
import { balances, equalShares } from '../src/lib/splits';
import { classify } from '../src/lib/classifier';
import { streaks } from '../src/lib/streaks';
import { ask } from '../src/lib/chat';
import { loadDemo } from '../src/lib/demo';
import { buildAlerts } from '../src/lib/alerts';

let d: AppDB;
let n = 0;
beforeEach(async () => {
  d = new AppDB(`t${n++}`);
  await d.open();
});

const spend = (date: string, amount: number, merchant = 'Swiggy', extra = {}) =>
  addTxn({ date, amount, kind: 'spend', category: 'food', merchant, source: 'free', origin: 'manual', ...extra }, d);

describe('monthly lock', () => {
  it('locks once and refuses any change', async () => {
    await lockMonth('2026-12', 10000, 10, d, '2026-12-01');
    await expect(lockMonth('2026-12', 20000, 10, d)).rejects.toThrow(/already locked/);
    await expect(d.plans.update('2026-12', { amount: 50000 })).rejects.toThrow(/locked/);
    await expect(d.plans.delete('2026-12')).rejects.toThrow(/locked/);
    expect((await d.plans.get('2026-12'))!.amount).toBe(10000);
    expect(await checkSeals(d)).toEqual([]);
  });

  it('notices a plan edited outside the app', async () => {
    await lockMonth('2026-12', 10000, 10, d, '2026-12-01');
    const p = (await d.plans.get('2026-12'))!;
    // simulate someone editing IndexedDB directly: replace the row bypassing hooks
    await d.transaction('rw', d.plans, async (tx) => {
      (tx as unknown as { __tamper: boolean }).__tamper = true;
    });
    const raw = d.backendDB().transaction('plans', 'readwrite').objectStore('plans');
    await new Promise((res, rej) => {
      const r = raw.put({ ...p, amount: 50000 });
      r.onsuccess = res;
      r.onerror = rej;
    });
    expect(await checkSeals(d)).toEqual(['2026-12']);
  });
});

describe('safe to spend', () => {
  it('takes out emergency, goals and autopay before daily money', async () => {
    await addGoal({ name: 'Goa trip', emoji: '🏖️', target: 8000, monthly: 1000 }, d);
    await addMandate({ name: 'Netflix', amount: 199, frequency: 'monthly', startDate: '2026-11-05', category: 'subs' }, d);
    await lockMonth('2026-12', 10000, 10, d, '2026-12-01');
    await spend('2026-12-01', 300);
    await spend('2026-12-10', 200);
    const s = await readSnapshot(d);
    const st = monthStatus(s, '2026-12', '2026-12-10');
    expect(st.emergencyIn).toBe(1000);
    expect(st.goalsOut).toBe(1000);
    expect(st.autopay.total).toBe(199);
    expect(st.spendable).toBe(10000 - 1000 - 1000 - 199);
    expect(st.free).toBe(st.spendable - 500);
    // 22 days left including today; today's limit is computed from the start of today
    expect(st.daysLeft).toBe(22);
    expect(st.allowanceToday).toBe(Math.floor((st.spendable - 300) / 22));
    expect(st.leftToday).toBeCloseTo(st.allowanceToday - 200, 5);
  });

  it('autopay is recorded once on its date and stays reserved', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const id = await addMandate({ name: 'Netflix', amount: 199, frequency: 'monthly', startDate: '2026-10-05', category: 'subs' }, d);
    expect(await runAutopay(d, '2026-12-06')).toBe(3); // Oct, Nov, Dec within the 62-day look-back
    expect(await runAutopay(d, '2026-12-06')).toBe(0);
    const s = await readSnapshot(d);
    expect(s.txns.filter((t) => t.mandateId === id).map((t) => t.date)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
    const st = monthStatus(s, '2026-12', '2026-12-06');
    expect(st.autopay).toEqual({ paid: 199, upcoming: 0, total: 199 });
    expect(st.free).toBe(10000 - 199);
  });

  it('weekly and quarterly schedules', () => {
    expect(occurrences({ startDate: '2026-12-02', frequency: 'weekly' }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']);
    expect(occurrences({ startDate: '2026-01-31', frequency: 'monthly' }, '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
    expect(occurrences({ startDate: '2026-03-15', frequency: 'quarterly' }, '2026-01-01', '2026-12-31')).toEqual(['2026-03-15', '2026-06-15', '2026-09-15', '2026-12-15']);
  });

  it('emergency fund: withdrawal needs a reason and never touches free money', async () => {
    await lockMonth('2026-12', 10000, 20, d, '2026-12-01');
    await expect(emergencyWithdraw(500, ' ', 'health', d, '2026-12-05')).rejects.toThrow(/what it’s for/);
    await expect(emergencyWithdraw(5000, 'Fever', 'health', d, '2026-12-05')).rejects.toThrow(/up to/);
    await emergencyWithdraw(600, 'Fever medicines', 'health', d, '2026-12-05');
    const s = await readSnapshot(d);
    expect(emergencyBalance(s)).toBe(1400);
    expect(monthStatus(s, '2026-12', '2026-12-05').free).toBe(8000);
  });

  it('goal top-up cannot exceed free money', async () => {
    const g = await addGoal({ name: 'Phone', emoji: '📱', target: 20000, monthly: 0 }, d);
    await lockMonth('2026-12', 3000, 0, d, '2026-12-01');
    await expect(goalTopUp(g, 5000, d, '2026-12-02')).rejects.toThrow(/more than/);
    await goalTopUp(g, 1000, d, '2026-12-02');
    expect(monthStatus(await readSnapshot(d), '2026-12', '2026-12-02').free).toBe(2000);
  });
});

describe('prediction', () => {
  it('weights the last three months 50/30/20 and skips one-time spends', async () => {
    for (const [m, amt] of [['2026-09', 3000], ['2026-10', 4000], ['2026-11', 5000]] as const) {
      await lockMonth(m, 10000, 0, d, `${m}-01`);
      await spend(`${m}-10`, amt);
    }
    await spend('2026-11-20', 9999, 'Laptop repair', { oneTime: true });
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const s = await readSnapshot(d);
    const pr = predict(s, '2026-12', '2026-12-01');
    const food = pr.cats.find((c) => c.id === 'food')!;
    expect(food.usual).toBeCloseTo(0.5 * 5000 + 0.3 * 4000 + 0.2 * 3000, 5);
    expect(pr.monthsUsed).toBe(3);
  });

  it('works with only one month of history', async () => {
    await lockMonth('2026-11', 10000, 0, d, '2026-11-01');
    await spend('2026-11-10', 3100);
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const pr = predict(await readSnapshot(d), '2026-12', '2026-12-01');
    expect(pr.cats.find((c) => c.id === 'food')!.usual).toBeCloseTo(3100, 5);
  });
});

describe('learning', () => {
  it('remembers a corrected category', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const id = await spend('2026-12-02', 50, 'Sharma Uncle Stall');
    await setCategory(id, 'study', d);
    const model = await getModel(d);
    expect(classify(model, 'SHARMA UNCLE STALL').category).toBe('study');
    expect(classify(model, 'swiggy@icici').category).toBe('food');
    expect(classify(model, 'Uber India Systems').category).toBe('travel');
    expect(classify(model, 'NETFLIX.COM').category).toBe('subs');
  });

  it('import flags duplicates and learns from changed categories', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    await spend('2026-12-05', 249, 'Swiggy', { ref: '1111' });
    const rows = await prepareImport(
      [
        { date: '2026-12-05', amount: 249, direction: 'debit', merchant: 'SWIGGY', ref: '1111', raw: '' },
        { date: '2026-12-06', amount: 70, direction: 'debit', merchant: 'Gupta Photostat', raw: '' },
      ],
      d,
    );
    expect(rows[0].duplicate).toBe(true);
    expect(rows[0].include).toBe(false);
    rows[1].category = 'study';
    const res = await commitImport(rows, 'screenshot', d);
    expect(res).toEqual({ added: 1, learned: 1 });
    expect(classify(await getModel(d), 'gupta photostat').category).toBe('study');
  });
});

describe('split bills', () => {
  it('equal shares add up to the paisa', () => {
    expect(equalShares(100, ['me', 1, 2]).map((s) => s.amount)).toEqual([33.34, 33.33, 33.33]);
  });

  it('money lent comes back into free money when friends pay', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const a = await addPerson('Aman', 'aman@okaxis', d);
    const b = await addPerson('Priya', undefined, d);
    await addSplit({ title: 'Pizza', date: '2026-12-03', total: 1200, paidBy: 'me', who: ['me', a, b], category: 'food' }, d);
    let s = await readSnapshot(d);
    expect(monthStatus(s, '2026-12', '2026-12-03').free).toBe(8800);
    expect(balances(s.splits).get(a)).toBe(400);
    expect(s.txns.find((t) => t.kind === 'spend')!.amount).toBe(400);
    await settlePerson(a, d, '2026-12-04');
    s = await readSnapshot(d);
    expect(monthStatus(s, '2026-12', '2026-12-04').free).toBe(9200);
    expect(balances(s.splits).get(a) ?? 0).toBe(0);
  });

  it('a bill a friend paid becomes your spend when you pay them back', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const a = await addPerson('Aman', undefined, d);
    await addSplit({ title: 'Movie', date: '2026-12-03', total: 900, paidBy: a, who: ['me', a], category: 'fun' }, d);
    let s = await readSnapshot(d);
    expect(balances(s.splits).get(a)).toBe(-450);
    expect(monthStatus(s, '2026-12', '2026-12-03').free).toBe(10000);
    await settlePerson(a, d, '2026-12-05');
    s = await readSnapshot(d);
    expect(monthStatus(s, '2026-12', '2026-12-05').free).toBe(9550);
  });
});

describe('sample data, streaks, chat and alerts', () => {
  it('loads and every engine runs on it', async () => {
    await loadDemo(d, '2026-12-13');
    const s = await readSnapshot(d);
    const pr = predict(s, '2026-12', '2026-12-13');
    expect(pr.monthsUsed).toBe(3);
    expect(pr.status.locked).toBe(true);
    expect(pr.usualTotal).toBeGreaterThan(3000);
    const k = streaks(s, '2026-12-13');
    expect(k.days).toHaveLength(13);
    expect(await checkSeals(d)).toEqual([]);
    const alerts = buildAlerts(s, pr, {}, '2026-12-13');
    expect(alerts.some((a) => a.id.startsWith('owe-'))).toBe(true);
  });

  it('answers afford questions in four tones', async () => {
    await lockMonth('2026-12', 10000, 0, d, '2026-12-01');
    const s = await readSnapshot(d);
    expect(ask('Can I afford ₹100 chai?', s, '2026-12-13').tone).toBe('yes');
    expect(ask('can i buy shoes for 2000', s, '2026-12-13').tone).toBe('yes');
    expect(ask('Can I afford a 20k phone?', s, '2026-12-13').tone).toBe('no');
    expect(ask('how much is left', s, '2026-12-13').title).toMatch(/free this month/);
    expect(ask('Can I afford ₹1,500 shoes?', s, '2026-12-13').text).toMatch(/Shoes|shoes/);
  });
});
