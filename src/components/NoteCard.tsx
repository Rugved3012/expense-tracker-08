import { useRef } from 'react';
import { Lock } from 'lucide-react';
import { Guilloche } from './Guilloche';
import { SERIES } from '../lib/config';
import { monthEnd, dayLabel, monthName } from '../lib/dates';
import { plain, rupees } from '../lib/money';
import type { MonthStatus } from '../lib/budget';
import { askForTilt, useCountUp, useTilt } from '../lib/motion';

export function NoteCard({ st }: { st: MonthStatus }) {
  const left = Math.max(0, st.leftToday);
  const over = st.leftToday < -0.5;
  const card = useRef<HTMLElement>(null);
  useTilt(card);
  const counted = useCountUp(left);
  return (
    <section ref={card} className="note-card px-5 pt-4 pb-4" aria-labelledby="today-label" onClick={askForTilt}>
      <Guilloche />
      <div className="note-thread" aria-hidden />
      <div className="note-sheen" aria-hidden />
      <div className="relative">
        <div className="flex items-start justify-between">
          <p id="today-label" className="text-small font-semibold">Safe to spend today</p>
          <p className="serial text-micro opacity-75" aria-label={SERIES.line}>{SERIES.number}</p>
        </div>
        <p className="mt-2 flex items-start gap-1">
          <span className="mt-2 text-h2 font-bold">₹</span>
          <span className="note-amount num text-[76px]" data-testid="left-today" data-value={Math.round(left)}>{plain(counted)}</span>
        </p>
        <p className="mt-2 max-w-[30ch] text-small leading-snug">
          {over
            ? `You’re ${rupees(-st.leftToday)} over today’s limit. Tomorrow’s limit will be lower.`
            : st.spentToday > 0
              ? `${rupees(st.spentToday)} spent of today’s ${rupees(st.allowanceToday)}. ${st.daysLeft - 1} days to go after today.`
              : `Nothing spent yet today. ${st.daysLeft} days left in ${monthName(st.month, true)}.`}
        </p>
        <div className="mt-4 flex items-center justify-between border-t border-[#2a1f5c]/15 pt-3 text-small">
          <span className="flex items-center gap-1.5 font-semibold">
            <Lock size={15} strokeWidth={2.4} />
            {rupees(st.amount)} locked till {dayLabel(monthEnd(st.month))}
          </span>
          <span className="num">{rupees(Math.max(0, st.free))} free</span>
        </div>
      </div>
    </section>
  );
}
