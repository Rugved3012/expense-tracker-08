// Money Wrapped: a month told as a few story cards, Spotify-Wrapped style.
import { CATEGORIES, type CategoryId } from './categories';
import { merchantKey } from './classifier';
import { dayOf, daysInMonth, fromISO, monthOf, today, type ISODate, type MonthKey } from './dates';
import { emergencyBalance, goalBalance, inMonth, monthStatus } from './budget';
import { monthDays } from './streaks';
import type { Snapshot, Txn } from './types';

export type PersonalityKey = 'foodie' | 'weekend' | 'night' | 'shopper' | 'commuter' | 'showgoer' | 'steady' | 'balanced';

export interface Personality {
  key: PersonalityKey;
  title: string;
  emoji: string;
  line: string;
  color: string;
}

export interface Wrapped {
  month: MonthKey;
  /** the month isn't over yet */
  partial: boolean;
  /** days after today, in a month that isn't over */
  daysLeft: number;
  locked: number;
  spent: number;
  count: number;
  kept: number;
  emergency: number;
  signature: { kind: 'chai' | 'place'; name: string; count: number; amount: number } | null;
  top: { name: string; amount: number; visits: number }[];
  cats: { id: CategoryId; amount: number; share: number }[];
  personality: Personality;
  streak: { best: number; inside: number; over: number; noSpend: number; days: ('in' | 'over' | 'none')[] };
  goals: { name: string; emoji: string; pct: number }[];
}

const CHAI = /\b(chai|chaayos|tapri|chai ?point|tea ?(stall|point|post|shop)?)\b/i;
const pct = (v: number) => Math.round(v * 100);

/** Is there enough in this month for a wrapped? */
export function hasWrapped(s: Snapshot, month: MonthKey) {
  return s.txns.filter((t) => t.kind === 'spend' && monthOf(t.date) === month).length >= 5;
}

export function buildWrapped(s: Snapshot, month: MonthKey, now: ISODate = today()): Wrapped {
  const spends = s.txns.filter((t) => t.kind === 'spend' && inMonth(month)(t) && t.date <= now);
  const spent = spends.reduce((a, t) => a + t.amount, 0);
  const plan = s.plans.find((p) => p.month === month);
  const st = plan ? monthStatus(s, month, now) : null;

  // places, grouped by merchant
  const places = new Map<string, { name: string; amount: number; visits: number }>();
  for (const t of spends) {
    const k = merchantKey(t.merchant) || t.merchant.toLowerCase();
    const p = places.get(k) ?? { name: t.merchant, amount: 0, visits: 0 };
    p.amount += t.amount;
    p.visits += 1;
    places.set(k, p);
  }
  const byAmount = [...places.values()].sort((a, b) => b.amount - a.amount);
  const byVisits = [...places.values()].sort((a, b) => b.visits - a.visits || b.amount - a.amount);

  const chai = spends.filter((t) => CHAI.test(t.merchant) || CHAI.test(t.note ?? ''));
  let signature: Wrapped['signature'] = null;
  if (chai.length >= 3) {
    const where = new Map<string, number>();
    for (const t of chai) where.set(t.merchant, (where.get(t.merchant) ?? 0) + 1);
    const fav = [...where.entries()].sort((a, b) => b[1] - a[1])[0][0];
    signature = { kind: 'chai', name: fav, count: chai.length, amount: chai.reduce((a, t) => a + t.amount, 0) };
  } else if (byVisits[0] && byVisits[0].visits >= 2) {
    signature = { kind: 'place', name: byVisits[0].name, count: byVisits[0].visits, amount: byVisits[0].amount };
  }

  const catTotals = new Map<CategoryId, number>();
  for (const t of spends) catTotals.set(t.category, (catTotals.get(t.category) ?? 0) + t.amount);
  const cats = CATEGORIES.map((c) => ({ id: c.id, amount: catTotals.get(c.id) ?? 0, share: spent ? (catTotals.get(c.id) ?? 0) / spent : 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const days = monthDays(s, month, now);
  const total = daysInMonth(month);
  const states: ('in' | 'over' | 'none')[] = Array.from({ length: total }, (_, i) => {
    const d = days[i];
    return d ? (d.under ? 'in' : 'over') : 'none';
  });
  let best = 0;
  let run = 0;
  for (const d of days) {
    run = d.under ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const inside = days.filter((d) => d.under).length;

  const goals = s.goals
    .filter((g) => g.id != null && (!g.doneAt || monthOf(new Date(g.doneAt).toISOString().slice(0, 10)) >= month))
    .map((g) => ({ name: g.name, emoji: g.emoji, pct: Math.min(1, goalBalance(s, g.id!) / g.target) }));

  return {
    month,
    partial: monthOf(now) === month,
    daysLeft: monthOf(now) === month ? daysInMonth(month) - dayOf(now) : 0,
    locked: plan?.amount ?? 0,
    spent,
    count: spends.length,
    kept: st ? st.emergencyIn + st.goalsOut : 0,
    emergency: emergencyBalance(s),
    signature,
    top: byAmount.slice(0, 5),
    cats,
    personality: personality(spends, spent, cats, days.length, inside),
    streak: { best, inside, over: days.length - inside, noSpend: days.filter((d) => d.noSpend).length, days: states },
    goals,
  };
}

const weekend = (d: ISODate) => [0, 6].includes(fromISO(d).getDay());
const late = (t: Txn) => !!t.time && (t.time >= '21:00' || t.time < '05:00');

export function personality(spends: Txn[], spent: number, cats: Wrapped['cats'], dayCount: number, inside: number): Personality {
  const share = (id: CategoryId) => cats.find((c) => c.id === id)?.share ?? 0;
  const timed = spends.filter((t) => t.time);
  const weekendShare = spent ? spends.filter((t) => weekend(t.date)).reduce((a, t) => a + t.amount, 0) / spent : 0;
  const nightShare = timed.length >= 8 ? timed.filter(late).length / timed.length : 0;
  const insideRate = dayCount >= 7 ? inside / dayCount : 0;
  // each score is "how far past what's typical"; the biggest one wins if it's past 1
  const scores: [PersonalityKey, number][] = [
    ['foodie', share('food') / 0.45],
    ['weekend', weekendShare / 0.45],
    ['night', nightShare / 0.3],
    ['shopper', share('shopping') / 0.25],
    ['commuter', share('travel') / 0.22],
    ['showgoer', share('fun') / 0.2],
    ['steady', insideRate / 0.8],
  ];
  const [key, score] = scores.sort((a, b) => b[1] - a[1])[0];
  const k: PersonalityKey = score >= 1 ? key : 'balanced';
  const P: Record<PersonalityKey, Omit<Personality, 'key'>> = {
    foodie: { title: 'The Foodie', emoji: '🍛', color: '#7A5CD0', line: `Food took ${pct(share('food'))}% of everything you spent. Your taste buds are well funded.` },
    weekend: { title: 'The Weekend Splurger', emoji: '🎉', color: '#CF3F86', line: `${pct(weekendShare)}% of your spending happened on Saturdays and Sundays.` },
    night: { title: 'The Night Owl', emoji: '🦉', color: '#2b2350', line: `${pct(nightShare)}% of your payments were after 9 pm. Maggi at midnight counts.` },
    shopper: { title: 'The Cart Filler', emoji: '🛍️', color: '#CF3F86', line: `Shopping took ${pct(share('shopping'))}%. The delivery person knows your name.` },
    commuter: { title: 'The Commuter', emoji: '🛺', color: '#5d8a17', line: `Travel took ${pct(share('travel'))}%. Auto, metro, repeat.` },
    showgoer: { title: 'The Show Goer', emoji: '🎬', color: '#c98a10', line: `Fun and outings took ${pct(share('fun'))}%. Life is for living.` },
    steady: { title: 'The Steady One', emoji: '🧘', color: '#13A08C', line: `You stayed inside your daily limit on ${inside} of ${dayCount} days.` },
    balanced: { title: 'The Balanced One', emoji: '⚖️', color: '#1E92CC', line: 'No single thing ran away with your money this month.' },
  };
  return { key: k, ...P[k] };
}
