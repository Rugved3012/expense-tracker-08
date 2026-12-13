import { CAT } from './categories';
import { addDays, dayLabel, monthOf, today, type ISODate } from './dates';
import { occurrences, isPosted } from './mandates';
import { rupees } from './money';
import type { Prediction } from './predict';
import { balances, personName } from './splits';
import type { Snapshot } from './types';

export type Level = 'good' | 'info' | 'warning' | 'serious' | 'critical';

export interface Alert {
  id: string;
  level: Level;
  title: string;
  body: string;
  to?: string;
}

export function buildAlerts(s: Snapshot, pr: Prediction, opts: { tampered?: boolean } = {}, now: ISODate = today()): Alert[] {
  const st = pr.status;
  const out: Alert[] = [];
  if (opts.tampered) {
    out.push({
      id: 'tamper',
      level: 'critical',
      title: 'This month’s lock was changed outside the app',
      body: 'The saved amount no longer matches its seal. The numbers below may not be the ones you locked.',
    });
  }
  if (!st.locked) return out;

  if (st.free < 0) {
    out.push({ id: 'over', level: 'critical', title: 'You’ve spent more than this month’s lock', body: `You’re ${rupees(-st.free)} over. Every rupee from here comes from outside your plan.` });
  } else if (st.spendable > 0 && st.spentFree - st.settledBack >= 0.8 * st.spendable) {
    const pct = Math.round(((st.spentFree - st.settledBack) / st.spendable) * 100);
    out.push({ id: 'used80', level: 'warning', title: `${pct}% of this month’s money is used`, body: `${rupees(st.free)} is left for ${st.daysLeft} days.` });
  }

  if (st.runOutDate && st.free > 0) {
    out.push({
      id: 'runout',
      level: 'serious',
      title: `At this pace, money runs out on ${dayLabel(st.runOutDate)}`,
      body: `You spend about ${rupees(st.pace)} a day. Staying under ${rupees(st.free / Math.max(1, st.daysLeft))} a day lasts the month.`,
    });
  }

  for (const c of pr.cats) {
    if (c.usual >= 200 && c.spent >= 0.8 * c.usual && c.id !== 'other') {
      const pct = Math.round((c.spent / c.usual) * 100);
      out.push({
        id: `cat-${c.id}`,
        level: c.spent > c.usual ? 'serious' : 'warning',
        title: `${CAT[c.id].short}: ${pct}% of your usual ${rupees(c.usual)}`,
        body: `${rupees(c.spent)} spent with ${st.daysLeft} days to go.`,
        to: '/report',
      });
    }
  }

  for (const m of s.mandates) {
    if (!m.active) continue;
    for (const d of occurrences(m, now > (m.trackFrom ?? '') ? now : m.trackFrom!, addDays(now, 2))) {
      if (isPosted(m, d, s.txns)) continue;
      const when = d === now ? 'today' : d === addDays(now, 1) ? 'tomorrow' : `on ${dayLabel(d)}`;
      out.push({ id: `mandate-${m.id}-${d}`, level: 'info', title: `${m.name} autopay ${when}`, body: `${rupees(m.amount)} is already set aside for it.`, to: '/plan/autopay' });
    }
  }

  for (const [p, v] of balances(s.splits)) {
    if (v >= 1) out.push({ id: `owe-${p}`, level: 'info', title: `${personName(s.people, p)} owes you ${rupees(v)}`, body: 'Send a reminder with a UPI link from Split bills.', to: '/plan/splits' });
  }

  if (st.extraIncome > 0) {
    out.push({ id: 'extra', level: 'good', title: `${rupees(st.extraIncome)} came in outside your lock`, body: 'It isn’t added to this month’s spending money. Put it in a goal jar or the emergency fund.', to: '/plan' });
  }

  const usedEmergency = s.emergency.filter((e) => e.kind === 'withdraw' && monthOf(e.date) === monthOf(now));
  if (usedEmergency.length) {
    const amt = usedEmergency.reduce((a, e) => a + e.amount, 0);
    out.push({ id: 'emergency-used', level: 'info', title: `${rupees(amt)} taken from the emergency fund this month`, body: usedEmergency.map((e) => e.reason).join(', '), to: '/plan/emergency' });
  }

  const order: Level[] = ['critical', 'serious', 'warning', 'info', 'good'];
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}
