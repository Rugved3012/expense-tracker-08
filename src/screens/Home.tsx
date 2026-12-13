import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarRange, ChevronRight, Flame, MessageSquareText, Settings, Send, Sparkles } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useData } from '../state/data';
import { useSmsFound } from '../state/native';
import { NoteCard } from '../components/NoteCard';
import { Gullak } from '../components/Gullak';
import { LockMonth } from '../components/LockMonth';
import { TxnRow } from '../components/TxnRow';
import { CategoryBars } from '../components/charts';
import { Meter, StatusIcon, levelStyle } from '../components/ui';
import { APP_NAME } from '../lib/config';
import { addMonths, dayLabel, dayOf, monthEnd, monthLabel, monthName } from '../lib/dates';
import { rupees } from '../lib/money';
import { streaks } from '../lib/streaks';
import { monthStatus } from '../lib/budget';
import { sweepLeftover } from '../lib/actions';
import { getKV, setKV } from '../lib/db';
import { useToast } from '../state/toast';
import { CATEGORIES } from '../lib/categories';
import { hasWrapped } from '../lib/wrapped';

export default function Home() {
  const { snap, pr, alerts, month, now, demo } = useData();
  const st = pr.status;
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false);

  return (
    <div className="screen grid gap-5">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-small font-semibold text-ink-2">{APP_NAME}</p>
          <h1 className="text-h2 font-bold">{monthLabel(month)}</h1>
        </div>
        <Link to="/settings" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full bg-card">
          <Settings size={21} />
        </Link>
      </header>

      <WrappedBanner />
      <SmsFoundCard />

      {demo && (
        <p className="rounded-2xl bg-note-3 px-4 py-3 text-small text-note">
          You’re looking at sample data. <Link to="/settings" className="font-bold underline">Clear it</Link> when you’re ready to start.
        </p>
      )}

      {!st.locked ? (
        <section className="grid gap-4">
          <LeftoverSweep />
          <div>
            <h2 className="text-h3 font-bold">Lock {monthName(month, true)}’s money</h2>
            <p className="text-small text-ink-2">Decide what this month gets. After you lock it, it stays fixed till {dayLabel(monthEnd(month))}.</p>
          </div>
          <LockMonth />
        </section>
      ) : (
        <>
          <NoteCard st={st} />
          <GullakCard />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              nav('/chat', { state: { q: q || 'Can I afford ₹500?' } });
            }}
            className="flex items-center gap-2 rounded-2xl bg-card p-1.5 pl-4 shadow-[inset_0_0_0_1.5px_var(--color-line)]"
          >
            <Sparkles size={18} className="shrink-0 text-note" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent outline-none" placeholder="Can I afford ₹1,500 shoes?" aria-label="Ask if you can afford something" />
            <button className="grid h-11 w-11 place-items-center rounded-xl bg-note text-white" aria-label="Ask">
              <Send size={18} />
            </button>
          </form>
          <Link to="/runway" className="-mt-2 flex items-center gap-2 justify-self-start px-1 text-small font-semibold text-note">
            <CalendarRange size={16} aria-hidden /> Plan when to buy something big
          </Link>

          {alerts.length > 0 && (
            <section aria-label="Alerts" className="grid gap-2">
              {(showAll ? alerts : alerts.slice(0, 3)).map((a) => {
                const s = levelStyle(a.level);
                const body = (
                  <div className="flex gap-3 rounded-2xl p-3.5" style={{ background: s.bg }}>
                    <StatusIcon level={a.level} />
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug">{a.title}</p>
                      <p className="text-small text-ink-2">{a.body}</p>
                    </div>
                  </div>
                );
                return a.to ? <Link key={a.id} to={a.to}>{body}</Link> : <div key={a.id}>{body}</div>;
              })}
              {alerts.length > 3 && (
                <button className="justify-self-start text-small font-semibold text-note" onClick={() => setShowAll(!showAll)}>
                  {showAll ? 'Show fewer' : `Show all ${alerts.length} alerts`}
                </button>
              )}
            </section>
          )}

          <Streak />

          <section className="panel grid gap-3" aria-labelledby="ledger">
            <div className="flex items-baseline justify-between">
              <h2 id="ledger" className="section-title">Where this month’s money goes</h2>
            </div>
            <Meter value={st.spendable > 0 ? (st.spentFree - st.settledBack) / st.spendable : 1} label="Share of spending money used" />
            <dl className="grid gap-1.5 text-small">
              <Line k="Locked" v={rupees(st.amount)} bold />
              <Line k="Emergency fund" v={`− ${rupees(st.emergencyIn)}`} to="/plan/emergency" />
              <Line k="Goal jars" v={`− ${rupees(st.goalsOut)}`} to="/plan/goals" />
              <Line k="Autopay" v={`− ${rupees(st.autopay.total)}`} to="/plan/autopay" />
              <Line k="Spent and lent" v={`− ${rupees(st.spentFree - st.settledBack)}`} to="/activity" />
              <div className="rule my-1" />
              <Line k="Free to spend" v={rupees(st.free)} bold />
            </dl>
          </section>

          <section className="panel grid gap-4" aria-labelledby="pred">
            <div>
              <h2 id="pred" className="section-title">By {dayLabel(monthEnd(month))} you’ll likely have {rupees(Math.max(0, pr.projectedLeft))} left</h2>
              <p className="text-small text-ink-2">
                {pr.monthsUsed > 0
                  ? `Based on your last ${pr.monthsUsed === 1 ? 'month' : `${pr.monthsUsed} months`} and how you’re spending now.`
                  : 'Based on how you’re spending this month. It gets sharper after one full month.'}
                {pr.projectedLeft < 0 && ` At this pace you’ll need ${rupees(-pr.projectedLeft)} more than you have.`}
              </p>
            </div>
            <FoodLifestyle />
            <CategoryBars
              rows={pr.cats
                .filter((c) => c.projected >= 1 || c.usual >= 1)
                .sort((a, b) => CATEGORIES.findIndex((x) => x.id === a.id) - CATEGORIES.findIndex((x) => x.id === b.id))
                .map((c) => ({ id: c.id, spent: c.spent, projected: c.projected }))}
            />
            <p className="text-micro text-ink-2">Solid: spent so far. Light: still expected this month.</p>
          </section>

          <section aria-labelledby="recent">
            <div className="mb-1 flex items-baseline justify-between">
              <h2 id="recent" className="section-title">Recent</h2>
              <Link to="/activity" className="text-small font-semibold text-note">See all</Link>
            </div>
            <div className="panel py-1">
              {snap.txns.length === 0 ? (
                <p className="py-4 text-small text-ink-2">Nothing yet. Tap + to add a spend, paste bank SMS or read a UPI screenshot.</p>
              ) : (
                [...snap.txns]
                  .filter((t) => t.date <= now)
                  .sort((a, b) => (b.date + (b.time ?? '') + b.createdAt).localeCompare(a.date + (a.time ?? '') + a.createdAt))
                  .slice(0, 5)
                  .map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/activity?open=${t.id}`)} />)
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Line({ k, v, bold, to }: { k: string; v: string; bold?: boolean; to?: string }) {
  const inner = (
    <>
      <dt className={bold ? 'font-bold' : 'text-ink-2'}>{k}</dt>
      <dd className={`num ${bold ? 'font-bold' : ''}`}>{v}</dd>
    </>
  );
  return to ? (
    <Link to={to} className="flex justify-between">{inner}</Link>
  ) : (
    <div className="flex justify-between">{inner}</div>
  );
}

function FoodLifestyle() {
  const { pr } = useData();
  const food = pr.cats.find((c) => c.id === 'food')!;
  const life = pr.cats.filter((c) => ['shopping', 'fun', 'subs', 'travel'].includes(c.id));
  const lifeP = life.reduce((a, c) => a + c.projected, 0);
  const lifeS = life.reduce((a, c) => a + c.spent, 0);
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-paper p-3">
        <p className="text-small text-ink-2">Food, likely total</p>
        <p className="num text-h3 font-bold">{rupees(food.projected)}</p>
        <p className="text-micro text-ink-2">{rupees(food.spent)} spent so far</p>
      </div>
      <div className="rounded-2xl bg-paper p-3">
        <p className="text-small text-ink-2">Lifestyle, likely total</p>
        <p className="num text-h3 font-bold">{rupees(lifeP)}</p>
        <p className="text-micro text-ink-2">Travel, shopping, fun, subscriptions</p>
        <span className="sr-only">{rupees(lifeS)} spent so far</span>
      </div>
    </div>
  );
}

function Streak() {
  const { snap, now } = useData();
  const k = streaks(snap, now);
  const last7 = k.days.slice(-7);
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-card p-3.5" aria-label="Streak">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-warning-bg">
        <Flame size={22} className="text-warning" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{k.current > 0 ? `${k.current}-day streak inside your limit` : 'Stay inside today’s limit to start a streak'}</p>
        <p className="text-small text-ink-2">Best {k.best} days. {k.noSpendDays} no-spend {k.noSpendDays === 1 ? 'day' : 'days'} this month.</p>
      </div>
      <div className="flex gap-1" aria-hidden>
        {last7.map((d) => (
          <span key={d.date} title={d.date} className={`h-2.5 w-2.5 rounded-full ${d.under ? 'bg-note' : 'bg-serious'}`} />
        ))}
      </div>
    </section>
  );
}

function LeftoverSweep() {
  const { snap, month, now } = useData();
  const toast = useToast();
  const prev = addMonths(month, -1);
  const done = useLiveQuery(() => getKV(`swept:${prev}`, false), [prev]);
  const st = monthStatus(snap, prev, now);
  if (done || !st.locked || st.free < 1) return null;
  const goals = snap.goals.filter((g) => !g.doneAt);
  const finish = async (target: { goalId: number } | 'emergency' | null, name: string) => {
    const amt = target ? await sweepLeftover(target) : 0;
    await setKV(`swept:${prev}`, true);
    toast(amt ? `${rupees(amt)} moved to ${name}` : 'Kept as it is');
  };
  return (
    <div className="panel grid gap-3">
      <p className="font-semibold">{monthName(prev, true)} ended with {rupees(st.free)} unspent. Where should it go?</p>
      <div className="flex flex-wrap gap-2">
        {goals.map((g) => (
          <button key={g.id} className="chip" onClick={() => finish({ goalId: g.id! }, g.name)}>
            {g.emoji} {g.name}
          </button>
        ))}
        <button className="chip" onClick={() => finish('emergency', 'the emergency fund')}>🛟 Emergency fund</button>
        <button className="chip" onClick={() => finish(null, '')}>Leave it</button>
      </div>
    </div>
  );
}

/** The month's savings as a clay gullak: what's put away plus what will likely be left. */
function GullakCard() {
  const { pr, month } = useData();
  const st = pr.status;
  const away = st.emergencyIn + st.goalsOut;
  const likely = Math.max(0, pr.projectedLeft);
  const kept = away + likely;
  const fill = st.amount > 0 ? kept / st.amount : 0;
  const nervous = st.leftToday < -0.5 || pr.projectedLeft < 0;
  return (
    <Link to="/plan/goals" className="panel flex items-center gap-3 py-3" aria-label={`Your gullak: ${rupees(kept)} kept this month. Open goal jars.`}>
      <Gullak fill={fill} size={112} label={`Gullak ${Math.round(fill * 100)}% full`} />
      <div className="min-w-0">
        <p className="text-small font-semibold text-ink-2">Your gullak this month</p>
        <p className="num text-h2 font-bold">{rupees(kept)}</p>
        <p className="text-small leading-snug text-ink-2">
          {nervous
            ? pr.projectedLeft < 0
              ? `It’s nervous: at this pace you’ll be ${rupees(-pr.projectedLeft)} short by ${dayLabel(monthEnd(month))}.`
              : 'It’s nervous: you’re over today’s limit.'
            : `${rupees(away)} put away and about ${rupees(likely)} likely left on ${dayLabel(monthEnd(month))}.`}
        </p>
      </div>
    </Link>
  );
}

/** In the first week of a month, last month's Wrapped waits on Home until it's watched. */
function WrappedBanner() {
  const { snap, month, now } = useData();
  const last = addMonths(month, -1);
  const seen = useLiveQuery(() => getKV(`wrapped-seen-${last}`, false), [last]);
  if (dayOf(now) > 7 || seen !== false || !hasWrapped(snap, last)) return null;
  return (
    <Link to={`/wrapped/${last}`} className="wrapped-tile flex items-center gap-3 rounded-[22px] p-4 text-white">
      <span className="text-[34px] leading-none" aria-hidden>🎁</span>
      <span>
        <span className="block font-bold">Your {monthName(last, true)} Wrapped is ready</span>
        <span className="block text-small text-white/85">Tap to watch your month as stories.</span>
      </span>
    </Link>
  );
}

/** Android app: bank SMS with payments that aren't saved yet. */
function SmsFoundCard() {
  const found = useSmsFound();
  if (!found?.rows.length) return null;
  const n = found.rows.length;
  const out = found.rows.filter((r) => r.direction === 'debit').reduce((a, r) => a + r.amount, 0);
  return (
    <Link to="/import/sms" className="flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-[inset_0_0_0_1.5px_var(--color-note-2)]" data-testid="sms-found">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-note-3 text-note" aria-hidden>
        <MessageSquareText size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{n === 1 ? '1 new payment' : `${n} new payments`} in your bank SMS</span>
        <span className="block text-small text-ink-2">{out > 0 ? `${rupees(out)} went out. ` : ''}Check the categories and add them.</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-ink-3" aria-hidden />
    </Link>
  );
}
