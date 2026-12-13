// The browser side of the AI money buddy: builds the totals it may see and asks /api/buddy.
import type { Snapshot } from './types';
import type { Prediction } from './predict';
import { emergencyBalance, goalBalance } from './budget';
import { balances } from './splits';
import { streaks } from './streaks';
import { dayOf, monthLabel, type ISODate } from './dates';
import { BUDDY_CATS, BUDDY_LIMITS, type BuddyContext, type BuddyResponse, type BuddyTurn } from './buddyTypes';

// The Android app has no server of its own, so it asks the live site (set at build time).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

/** Totals only. Merchants, people, notes and single payments never leave the phone. */
export function buddyContext(s: Snapshot, pr: Prediction, now: ISODate): BuddyContext {
  const st = pr.status;
  let owedToYou = 0;
  let youOwe = 0;
  for (const v of balances(s.splits).values()) {
    if (v > 0) owedToYou += v;
    else youOwe -= v;
  }
  const cats = Object.fromEntries(
    BUDDY_CATS.map((id) => {
      const p = pr.cats.find((c) => c.id === id);
      return [id, { spent: Math.round(p?.spent ?? 0), usual: Math.round(p?.usual ?? 0) }];
    }),
  ) as BuddyContext['cats'];
  return {
    month: monthLabel(st.month),
    day: dayOf(now),
    daysLeft: st.daysLeft,
    locked: st.locked,
    amount: Math.round(st.amount),
    free: Math.round(st.free),
    todayLimit: Math.round(st.allowanceToday),
    spentToday: Math.round(st.spentToday),
    pace: Math.round(st.pace),
    projectedLeft: Math.round(pr.projectedLeft),
    emergencyFund: Math.round(emergencyBalance(s)),
    goalsThisMonth: Math.round(st.goalsOut),
    autopayDue: Math.round(st.autopay.upcoming),
    streak: streaks(s, now).current,
    owedToYou: Math.round(owedToYou),
    youOwe: Math.round(youOwe),
    cats,
    goals: s.goals
      .filter((g) => !g.doneAt)
      .slice(0, BUDDY_LIMITS.goals)
      .map((g) => ({ name: g.name.slice(0, 24), saved: Math.round(goalBalance(s, g.id!)), target: Math.round(g.target), monthly: Math.round(g.monthly) })),
  };
}

/** The last few turns, each cut to the length the server accepts. */
export const trimTurns = (turns: BuddyTurn[]): BuddyTurn[] =>
  turns.slice(-BUDDY_LIMITS.turns).map((t) => ({ role: t.role, text: t.text.trim().slice(0, BUDDY_LIMITS.chars) }));

/** Asks the buddy. Never throws: no network, a slow answer or a server problem all come back as an error code. */
export async function askBuddy(turns: BuddyTurn[], ctx: BuddyContext, timeoutMs = 20_000): Promise<BuddyResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'off' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/api/buddy`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: trimTurns(turns), ctx }),
      signal: ctrl.signal,
    });
    const body = (await res.json().catch(() => null)) as BuddyResponse | null;
    if (body && 'text' in body && typeof body.text === 'string') return { text: body.text };
    if (body && 'error' in body) return body;
    return { error: res.status === 429 ? 'busy' : 'off' };
  } catch {
    return { error: 'off' };
  } finally {
    clearTimeout(timer);
  }
}
