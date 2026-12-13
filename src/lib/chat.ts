// "Can I afford it?" — answers from your own numbers, on the phone, no internet needed.
import { CATEGORIES, type CategoryId } from './categories';
import { addMonths, dayLabel, monthName, monthOf, today, type ISODate } from './dates';
import { emergencyBalance, goalBalance } from './budget';
import { parseAmount, rupees } from './money';
import { predict } from './predict';
import { balances, personName } from './splits';
import { streaks } from './streaks';
import type { Snapshot } from './types';

export type Tone = 'yes' | 'careful' | 'no' | 'info';

export interface Reply {
  tone: Tone;
  title: string;
  text: string;
  facts?: { label: string; value: string }[];
  goalIdea?: { name: string; target: number; monthly: number };
  /** the offline brain didn't understand: the AI buddy can take it */
  fallback?: true;
  /** a purchase to try on the what-if runway */
  whatIf?: { amount: number; item: string };
}

const CAT_WORDS: Record<CategoryId, RegExp> = {
  food: /food|eat|swiggy|zomato|lunch|dinner|snack|grocer|chai|coffee/,
  travel: /travel|uber|ola|cab|auto|bus|train|metro|petrol|fuel|trip/,
  shopping: /shop|cloth|amazon|flipkart|myntra|shoe/,
  fun: /fun|movie|party|outing|game|concert/,
  bills: /bill|recharge|rent|electric|wifi|internet/,
  study: /study|book|fee|course|college|exam/,
  health: /health|medic|doctor|gym|pharma/,
  subs: /subscri|netflix|spotify|prime|ott/,
  other: /other|misc/,
};

export const SUGGESTIONS = [
  'Can I afford ₹1,500 shoes?',
  'Where is my money going?',
  'How much is left?',
  'Weekend party ke liye kitna rakhu?',
  'When will I run out?',
  'How can I save ₹2,000 for Goa?',
  'How much did I spend on food?',
];

function itemName(q: string) {
  const m = q
    .toLowerCase()
    .replace(/can i (afford|buy|get|spend)|should i (buy|get)|is it ok to (buy|spend)|afford|buy|purchase|\?|please/g, ' ')
    .replace(/(₹|rs\.?|inr)?\s*[\d,.]+\s*(k|lakh|l)?\b/g, ' ')
    .replace(/\b(a|an|the|on|for|of|worth|rupees?|today|now|this month)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return m ? m.charAt(0).toUpperCase() + m.slice(1) : 'This';
}

export function ask(question: string, s: Snapshot, now: ISODate = today()): Reply {
  const q = question.toLowerCase().trim();
  const month = monthOf(now);
  const pr = predict(s, month, now);
  const st = pr.status;

  if (!st.locked) {
    return {
      tone: 'info',
      title: 'Lock this month first',
      text: 'I answer from your locked monthly amount. Lock this month’s money on the home screen, then ask again.',
    };
  }

  const amount = parseAmount(q);
  const asksAfford = /afford|buy|get|spend|purchase|should i|can i|order|book/.test(q);

  // "how can I save ₹2,000" is a saving question, not a purchase
  const asksSaving = /\b(save|saving|savings|bachat|bachana|bachau)\b/.test(q);

  if (amount && !asksSaving && (asksAfford || q.replace(/[^a-z]/g, '').length < 20)) {
    const item = itemName(question);
    const nowDaily = st.daysLeft > 0 ? st.free / st.daysLeft : 0;
    const afterDaily = st.daysLeft > 0 ? (st.free - amount) / st.daysLeft : 0;
    const facts = [
      { label: 'Left today', value: rupees(Math.max(0, st.leftToday)) },
      { label: 'Free this month', value: rupees(st.free) },
      { label: 'Likely left on the last day', value: rupees(pr.projectedLeft) },
    ];
    const months = Math.max(1, Math.min(6, Math.ceil(amount / Math.max(500, st.amount * 0.1))));
    const goalIdea = { name: item, target: Math.round(amount), monthly: Math.ceil(amount / months / 50) * 50 };
    const whatIf = { amount: Math.round(amount), item: item === 'This' ? '' : item };
    if (amount <= st.leftToday) {
      return {
        tone: 'yes',
        title: 'Yes, it fits today',
        text: `${item} for ${rupees(amount)} fits inside today’s limit. You’d still have ${rupees(st.leftToday - amount)} left for today.`,
        facts,
        whatIf,
      };
    }
    if (amount <= pr.projectedLeft) {
      return {
        tone: 'yes',
        title: 'Yes, but it uses up later days',
        text: `You can buy ${item.toLowerCase()} for ${rupees(amount)}. Your daily limit for the rest of the month drops from ${rupees(nowDaily)} to ${rupees(afterDaily)}.`,
        facts,
        whatIf,
      };
    }
    if (amount <= st.free) {
      const short = amount - Math.max(0, pr.projectedLeft);
      return {
        tone: 'careful',
        title: 'Risky this month',
        text: `You can pay ${rupees(amount)} now, but at your usual pace you’ll be about ${rupees(short)} short before the month ends. Your daily limit would fall to ${rupees(afterDaily)}. Waiting till next month, or saving for it, is safer.`,
        facts,
        goalIdea,
        whatIf,
      };
    }
    return {
      tone: 'no',
      title: 'Not this month',
      text: `${rupees(amount)} is more than everything still free in this month’s lock (${rupees(Math.max(0, st.free))}). The lock can’t be opened, and the emergency fund is only for medical needs and emergencies. Save for it in a goal jar instead: ${rupees(goalIdea.monthly)} a month gets you there in ${Math.ceil(goalIdea.target / goalIdea.monthly)} months.`,
      facts,
      goalIdea,
      whatIf,
    };
  }

  for (const c of CATEGORIES) {
    if (CAT_WORDS[c.id].test(q) && /spend|spent|cost|how much|used/.test(q)) {
      const p = pr.cats.find((x) => x.id === c.id)!;
      return {
        tone: 'info',
        title: `${c.name}: ${rupees(p.spent)} so far`,
        text:
          p.usual > 0
            ? `You usually spend about ${rupees(p.usual)} a month on ${c.short.toLowerCase()}. At this pace it will be around ${rupees(p.projected)} this month.`
            : `At this pace ${c.short.toLowerCase()} will cost about ${rupees(p.projected)} this month. Predictions get better after a month of data.`,
        facts: p.history.map((h, i) => ({ label: monthName(addMonths(month, -(i + 1)), true), value: h === null ? 'No data' : rupees(h) })),
      };
    }
  }

  if (/run out|last|till when|how long|enough/.test(q)) {
    return st.runOutDate
      ? {
          tone: 'careful',
          title: `Runs out around ${dayLabel(st.runOutDate)}`,
          text: `You’re spending about ${rupees(st.pace)} a day. Keep it under ${rupees(st.free / Math.max(1, st.daysLeft))} a day to make it to the end of the month.`,
        }
      : {
          tone: 'yes',
          title: 'You’ll make it to month end',
          text: `At ${rupees(st.pace)} a day, this month’s money lasts. You’re likely to have ${rupees(pr.projectedLeft)} left on the last day.`,
        };
  }

  if (/emergency|medical/.test(q)) {
    return { tone: 'info', title: `Emergency fund: ${rupees(emergencyBalance(s))}`, text: 'You can take money out of it any time for medical needs or emergencies. Each withdrawal is logged with a reason.' };
  }

  if (/owe|split|friend|lent/.test(q)) {
    const b = [...balances(s.splits).entries()].filter(([, v]) => Math.abs(v) >= 1);
    if (!b.length) return { tone: 'info', title: 'All settled', text: 'Nobody owes you and you owe nobody.' };
    return {
      tone: 'info',
      title: 'Split bills',
      text: b.map(([p, v]) => (v > 0 ? `${personName(s.people, p)} owes you ${rupees(v)}.` : `You owe ${personName(s.people, p)} ${rupees(-v)}.`)).join(' '),
    };
  }

  if (/goal|saving|jar/.test(q)) {
    if (!s.goals.length) return { tone: 'info', title: 'No goals yet', text: 'Add a goal jar in Plan to save a little every month.' };
    return {
      tone: 'info',
      title: 'Your goal jars',
      text: s.goals.map((g) => `${g.emoji} ${g.name}: ${rupees(goalBalance(s, g.id!))} of ${rupees(g.target)}.`).join(' '),
    };
  }

  if (/streak/.test(q)) {
    const k = streaks(s, now);
    return { tone: 'info', title: `${k.current}-day streak`, text: `You’ve stayed inside your daily limit ${k.current} days in a row. Best so far: ${k.best} days. No-spend days this month: ${k.noSpendDays}.` };
  }

  if (/left|remaining|balance|how much/.test(q)) {
    return {
      tone: 'info',
      title: `${rupees(st.free)} free this month`,
      text: `That’s ${rupees(Math.max(0, st.leftToday))} for today and ${rupees(st.free / Math.max(1, st.daysLeft))} a day for the ${st.daysLeft} days left. At your usual pace you’ll have about ${rupees(pr.projectedLeft)} left on the last day.`,
    };
  }

  return {
    tone: 'info',
    title: 'Ask with an amount',
    text: 'Try “Can I afford ₹800 headphones?”, “How much is left?”, “How much did I spend on travel?” or “When will I run out?”',
    fallback: true,
  };
}
