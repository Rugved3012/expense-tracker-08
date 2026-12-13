// What the Android home-screen widget shows. Mirrors the note card on Home.
import type { MonthStatus } from './budget';
import type { Prediction } from './predict';
import type { WidgetData } from './native';
import { monthName, type ISODate } from './dates';
import { rupees } from './money';

export function widgetData(pr: Prediction, now: ISODate, at: Date = new Date()): WidgetData {
  const st: MonthStatus = pr.status;
  const time = `Updated ${at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
  if (!st.locked) {
    return { day: now, big: '₹ —', label: `${monthName(st.month, true)} isn’t locked yet`, line: 'Tap to lock this month’s money', tone: 'good', time };
  }
  const over = st.leftToday < -0.5;
  const days = st.daysLeft === 1 ? '1 day' : `${st.daysLeft} days`;
  return {
    day: now,
    big: rupees(Math.max(0, st.leftToday)),
    label: 'Safe to spend today',
    line: over ? `${rupees(-st.leftToday)} over today’s limit` : `${rupees(Math.max(0, st.free))} free for ${days}`,
    tone: over || st.free < 0 ? 'critical' : pr.projectedLeft < 0 ? 'warning' : 'good',
    time,
  };
}
