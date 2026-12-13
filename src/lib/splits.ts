// Split bills with friends: who owes whom, and UPI links to settle up.
import type { Person, Share, SplitBill, Who } from './types';

export function equalShares(total: number, who: Who[]): Share[] {
  const paise = Math.round(total * 100);
  const base = Math.floor(paise / who.length);
  let rest = paise - base * who.length;
  return who.map((w) => {
    const extra = rest > 0 ? 1 : 0;
    rest -= extra;
    return { who: w, amount: (base + extra) / 100, settled: false };
  });
}

export const myShare = (b: SplitBill) => b.shares.find((s) => s.who === 'me')?.amount ?? 0;

/** Positive: the person owes you. Negative: you owe them. */
export function balances(bills: SplitBill[]): Map<number, number> {
  const out = new Map<number, number>();
  const add = (p: number, v: number) => out.set(p, Math.round(((out.get(p) ?? 0) + v) * 100) / 100);
  for (const b of bills) {
    for (const s of b.shares) {
      if (s.settled) continue;
      if (b.paidBy === 'me' && s.who !== 'me') add(s.who, s.amount);
      if (b.paidBy !== 'me' && s.who === 'me') add(b.paidBy, -s.amount);
    }
  }
  return out;
}

export function upiLink(opts: { pa: string; pn: string; am: number; tn: string }) {
  const q = new URLSearchParams({ pa: opts.pa, pn: opts.pn, am: opts.am.toFixed(2), cu: 'INR', tn: opts.tn });
  return `upi://pay?${q.toString()}`;
}

export const personName = (people: Person[], who: Who) =>
  who === 'me' ? 'You' : people.find((p) => p.id === who)?.name ?? 'Someone';

export const isValidUpi = (v: string) => /^[\w.\-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/.test(v.trim());
