// Autopay mandates (Netflix, recharge, SIP...). The app reserves money for
// each debit in advance and records it on its date automatically.
import { addDays, addMonths, daysInMonth, diffDays, monthEnd, monthOf, monthStart, type ISODate, type MonthKey } from './dates';
import type { Frequency, Mandate, Txn } from './types';

const STEP_MONTHS: Record<Exclude<Frequency, 'weekly'>, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export const FREQ_LABEL: Record<Frequency, string> = {
  weekly: 'Every week',
  monthly: 'Every month',
  quarterly: 'Every 3 months',
  yearly: 'Every year',
};

/** Debit dates of a mandate between two dates (inclusive). */
export function occurrences(m: Pick<Mandate, 'startDate' | 'frequency'>, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  if (m.frequency === 'weekly') {
    let d = m.startDate;
    if (d < from) {
      const skip = Math.floor(diffDays(d, from) / 7);
      d = addDays(d, skip * 7);
    }
    for (; d <= to; d = addDays(d, 7)) if (d >= from && d >= m.startDate) out.push(d);
    return out;
  }
  const step = STEP_MONTHS[m.frequency];
  const startMonth = monthOf(m.startDate);
  const startDay = Number(m.startDate.slice(8, 10));
  for (let k = 0; k < 600; k++) {
    const mk = addMonths(startMonth, k * step);
    const day = Math.min(startDay, daysInMonth(mk));
    const d = `${mk}-${String(day).padStart(2, '0')}`;
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}

export function nextDue(m: Mandate, now: ISODate): ISODate | null {
  const list = occurrences(m, now, addDays(now, 400));
  return list[0] ?? null;
}

const tracked = (m: Mandate) => (m.trackFrom && m.trackFrom > m.startDate ? m.trackFrom : m.startDate);

export const autopayRef = (id: number, date: ISODate) => `autopay:${id}:${date}`;

/** Has this debit already been recorded (by autopay or from an imported SMS)? */
export function isPosted(m: Mandate, date: ISODate, txns: Txn[]) {
  return txns.some(
    (t) => t.mandateId === m.id && (t.ref === autopayRef(m.id!, date) || Math.abs(diffDays(t.date, date)) <= 3),
  );
}

/** Debits that are due (on or before today) and not yet recorded. Looks back at most 62 days. */
export function duePosts(mandates: Mandate[], txns: Txn[], now: ISODate) {
  const from = addDays(now, -62);
  const out: { mandate: Mandate; date: ISODate }[] = [];
  for (const m of mandates) {
    if (!m.active || m.id === undefined) continue;
    const t = tracked(m);
    for (const d of occurrences(m, from > t ? from : t, now)) {
      if (!isPosted(m, d, txns)) out.push({ mandate: m, date: d });
    }
  }
  return out;
}

/**
 * Money held back for autopay in a month: what was already debited by mandates
 * plus every scheduled debit that has not happened yet.
 */
export function reservedForMonth(mandates: Mandate[], txns: Txn[], month: MonthKey) {
  const paid = txns
    .filter((t) => t.source === 'mandate' && monthOf(t.date) === month)
    .reduce((s, t) => s + t.amount, 0);
  let upcoming = 0;
  for (const m of mandates) {
    if (!m.active) continue;
    for (const d of occurrences(m, monthStart(month), monthEnd(month))) {
      if (d >= tracked(m) && !isPosted(m, d, txns)) upcoming += m.amount;
    }
  }
  return { paid, upcoming, total: paid + upcoming };
}

export function monthlyCost(m: Mandate) {
  return m.frequency === 'weekly' ? (m.amount * 52) / 12 : m.amount / STEP_MONTHS[m.frequency];
}
