// Sample data: three past months and this month for a college student,
// so every screen (and the prediction) has something to show.
import type { CategoryId } from './categories';
import { addMonths, daysInMonth, monthOf, today, type ISODate } from './dates';
import { addGoal, addMandate, addPerson, addSplit, learn, lockMonth, runAutopay, settleShare } from './actions';
import { db, setKV, type AppDB } from './db';
import type { Txn } from './types';

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pattern = { cat: CategoryId; names: string[]; min: number; max: number; perDay: number };

const PATTERNS: Pattern[] = [
  { cat: 'food', names: ['Swiggy', 'Zomato', 'College Canteen', 'Chaayos', 'Sharma Tapri', 'Blinkit', 'Dominos'], min: 30, max: 210, perDay: 0.9 },
  { cat: 'travel', names: ['Rapido', 'Uber India', 'Namma Metro', 'Ola', 'Indian Oil Petrol'], min: 30, max: 170, perDay: 0.33 },
  { cat: 'shopping', names: ['Amazon', 'Myntra', 'Flipkart', 'Decathlon'], min: 300, max: 1000, perDay: 0.05 },
  { cat: 'fun', names: ['BookMyShow', 'PVR Cinemas', 'Timezone', 'District'], min: 150, max: 480, perDay: 0.06 },
  { cat: 'study', names: ['Xerox Centre', 'Sapna Book House', 'Udemy'], min: 20, max: 350, perDay: 0.08 },
  { cat: 'health', names: ['Apollo Pharmacy', 'MedPlus'], min: 60, max: 350, perDay: 0.03 },
];

export async function loadDemo(d: AppDB = db, now: ISODate = today()) {
  const r = rng(808);
  const month = monthOf(now);
  const first = addMonths(month, -3);

  // Home waits until everything is in, so the sample month never shows half-loaded
  await setKV('loading-demo', true, d);

  const g1 = await addGoal({ name: 'Goa trip', emoji: '🏖️', target: 8000, monthly: 1000 }, d);
  await addGoal({ name: 'Headphones', emoji: '🎧', target: 2500, monthly: 500 }, d);

  await addMandate({ name: 'Netflix', amount: 199, frequency: 'monthly', startDate: `${first}-05`, category: 'subs', app: 'GPay' }, d);
  await addMandate({ name: 'Spotify', amount: 119, frequency: 'monthly', startDate: `${first}-12`, category: 'subs', app: 'PhonePe' }, d);
  await addMandate({ name: 'Jio recharge', amount: 299, frequency: 'monthly', startDate: `${first}-18`, category: 'bills', app: 'Paytm' }, d);

  const txns: Omit<Txn, 'id'>[] = [];
  for (let k = 3; k >= 0; k--) {
    const m = addMonths(month, -k);
    await lockMonth(m, 12000, 10, d, `${m}-01`);
    const last = k === 0 ? Number(now.slice(8, 10)) : daysInMonth(m);
    for (let day = 1; day <= last; day++) {
      const date = `${m}-${String(day).padStart(2, '0')}`;
      if (k === 0 && day === last) {
        // today has only just started: one chai, so the daily number still has room
        txns.push({ date, time: '09:10', amount: 40, kind: 'spend', category: 'food', merchant: 'Sharma Tapri', source: 'free', origin: 'demo', createdAt: Date.now() });
        continue;
      }
      for (const p of PATTERNS) {
        // this month runs a little hot on food so the alerts have something to say
        const boost = k === 0 && p.cat === 'food' ? 1.25 : 1;
        if (r() < p.perDay) {
          const amount = Math.round((p.min + r() * (p.max - p.min)) * boost / 5) * 5;
          const hour = 8 + Math.floor(r() * 14);
          txns.push({
            date,
            time: `${String(hour).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}`,
            amount,
            kind: 'spend',
            category: p.cat,
            merchant: p.names[Math.floor(r() * p.names.length)],
            source: 'free',
            origin: 'demo',
            createdAt: Date.now(),
          });
        }
      }
    }
    if (k === 2) {
      txns.push({ date: `${m}-14`, amount: 2200, kind: 'spend', category: 'shopping', merchant: 'Croma', note: 'Phone repair', oneTime: true, source: 'free', origin: 'demo', createdAt: Date.now() });
    }
  }
  await d.txns.bulkAdd(txns as Txn[]);
  await runAutopay(d, now);

  const aman = await addPerson('Aman', 'aman.k@okaxis', d);
  const priya = await addPerson('Priya', 'priya.s@ybl', d);
  const rahul = await addPerson('Rahul', 'rahul99@paytm', d);
  const d1 = addMonths(month, 0) + '-' + String(Math.max(1, Number(now.slice(8, 10)) - 3)).padStart(2, '0');
  const pizza = await addSplit({ title: 'Pizza night', date: d1, total: 1200, paidBy: 'me', who: ['me', aman, priya, rahul], category: 'food' }, d);
  await settleShare(pizza, priya, d, d1);
  await addSplit({ title: 'Movie tickets', date: d1, total: 900, paidBy: aman, who: ['me', aman, rahul], category: 'fun' }, d);

  await learn('Sharma Tapri', 'food', d);
  await learn('Sapna Book House', 'study', d);
  await setKV('demo', true, d);
  await setKV('onboarded', true, d);
  await setKV('loading-demo', false, d);
  return g1;
}
