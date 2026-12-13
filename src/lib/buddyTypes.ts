// What the app sends to the AI money buddy, shared by the browser and the server function.
// Only totals go out: no merchants, no people, no transaction list.

export const BUDDY_CATS = ['food', 'travel', 'shopping', 'fun', 'bills', 'study', 'health', 'subs', 'other'] as const;
export type BuddyCat = (typeof BUDDY_CATS)[number];

export interface BuddyContext {
  /** e.g. "December 2026" */
  month: string;
  /** today's day of the month */
  day: number;
  daysLeft: number;
  locked: boolean;
  /** this month's locked amount */
  amount: number;
  /** still free to spend this month */
  free: number;
  todayLimit: number;
  spentToday: number;
  /** average free spending a day so far */
  pace: number;
  /** likely free money left on the last day at the usual pace */
  projectedLeft: number;
  emergencyFund: number;
  /** put in goal jars this month */
  goalsThisMonth: number;
  /** autopay still to come this month */
  autopayDue: number;
  /** days in a row inside the daily limit */
  streak: number;
  owedToYou: number;
  youOwe: number;
  cats: Record<BuddyCat, { spent: number; usual: number }>;
  goals: { name: string; saved: number; target: number; monthly: number }[];
}

export interface BuddyTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface BuddyRequest {
  messages: BuddyTurn[];
  ctx: BuddyContext;
}

export type BuddyResponse = { text: string } | { error: 'busy' | 'off' | 'declined' | 'bad'; retryAfter?: number };

export const BUDDY_LIMITS = {
  /** turns of conversation sent with each question */
  turns: 6,
  /** characters in one turn */
  chars: 400,
  /** request body bytes */
  bodyBytes: 8_000,
  /** goal jars sent */
  goals: 5,
} as const;
