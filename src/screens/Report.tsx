import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { hasWrapped } from '../lib/wrapped';
import { useData } from '../state/data';
import { Header, Toggle } from '../components/ui';
import { CategoryBars, DailyColumns, MonthColumns } from '../components/charts';
import { CATEGORIES } from '../lib/categories';
import { addMonths, dayLabel, monthLabel, monthName } from '../lib/dates';
import { rupees } from '../lib/money';
import { monthStatus } from '../lib/budget';
import { monthDays, streaks } from '../lib/streaks';
import { predict } from '../lib/predict';
import { emergencyBalance } from '../lib/budget';

export default function Report() {
  const { snap, month, now } = useData();
  const [m, setM] = useState(month);
  const [table, setTable] = useState(false);
  const st = monthStatus(snap, m, now);
  const pr = useMemo(() => predict(snap, m, now), [snap, m, now]);
  const days = useMemo(() => monthDays(snap, m, now), [snap, m, now]);
  const isNow = m === month;
  const spent = Object.values(st.byCategory).reduce((a, b) => a + b, 0);
  const saved = st.emergencyIn + st.goalsOut;
  const six = Array.from({ length: 6 }, (_, i) => addMonths(m, i - 5)).map((k) => {
    const s = monthStatus(snap, k, now);
    return { label: monthName(k), value: Object.values(s.byCategory).reduce((a, b) => a + b, 0), current: k === m };
  });
  const merchants = useMemo(() => {
    const g = new Map<string, number>();
    for (const t of snap.txns) if (t.date.startsWith(m) && t.kind === 'spend') g.set(t.merchant, (g.get(t.merchant) ?? 0) + t.amount);
    return [...g.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [snap.txns, m]);
  const catRows = pr.cats
    .filter((c) => c.spent > 0 || (isNow && c.projected > 0))
    .map((c) => ({ id: c.id, spent: st.byCategory[c.id], projected: isNow ? Math.max(c.projected, st.byCategory[c.id]) : undefined, usual: c.usual || undefined }));
  const avgLimit = st.daysIn ? st.spendable / st.daysIn : 0;

  return (
    <div className="screen grid gap-5">
      <Header title="Report" />
      <div className="flex items-center justify-between rounded-2xl bg-card p-1">
        <button className="grid h-10 w-10 place-items-center rounded-xl" aria-label="Previous month" onClick={() => setM(addMonths(m, -1))}><ChevronLeft /></button>
        <p className="font-semibold">{monthLabel(m)}</p>
        <button className="grid h-10 w-10 place-items-center rounded-xl disabled:opacity-30" aria-label="Next month" disabled={m >= month} onClick={() => setM(addMonths(m, 1))}><ChevronRight /></button>
      </div>

      {hasWrapped(snap, m) && (
        <Link to={`/wrapped/${m}`} className="wrapped-tile flex items-center gap-4 rounded-[22px] p-4 text-white">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20"><Play size={26} fill="currentColor" /></span>
          <span className="min-w-0">
            <span className="block text-lead font-bold">{monthName(m, true)} {isNow ? 'so far, wrapped' : 'wrapped'}</span>
            <span className="block text-small text-white/85">Your month as stories: top place, money personality, best streak. Share any card.</span>
          </span>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-2">
        {[
          { k: 'Spent', v: spent },
          { k: 'Saved', v: saved },
          { k: isNow ? 'Free now' : 'Left over', v: st.free },
        ].map((x) => (
          <div key={x.k} className="rounded-2xl bg-card p-3">
            <p className="text-small text-ink-2">{x.k}</p>
            <p className="text-lead font-bold">{rupees(x.v)}</p>
          </div>
        ))}
      </div>

      {!st.locked && spent === 0 ? (
        <p className="panel text-small text-ink-2">No data for {monthLabel(m)}.</p>
      ) : (
        <>
          <section className="panel grid gap-3">
            <div>
              <h2 className="section-title">Where it went</h2>
              <p className="text-small text-ink-2">{isNow ? 'Solid is spent; light is still expected; the dark tick is your usual month.' : 'The dark tick is the 3-month usual before this month.'}</p>
            </div>
            <CategoryBars rows={catRows} />
          </section>

          {days.length > 0 && (
            <section className="panel grid gap-2">
              <h2 className="section-title">Each day against its limit</h2>
              <DailyColumns days={days} limit={avgLimit} label={`Daily spending in ${monthLabel(m)} against the daily limit`} />
            </section>
          )}

          <section className="panel grid gap-2">
            <h2 className="section-title">Last six months</h2>
            <MonthColumns months={six} label="Total spending for the last six months" />
          </section>

          {merchants.length > 0 && (
            <section className="panel">
              <h2 className="section-title mb-2">Top places</h2>
              <ol className="grid gap-2">
                {merchants.map(([name, v], i) => (
                  <li key={name} className="flex justify-between text-small">
                    <span><span className="text-ink-3">{i + 1}.</span> {name}</span>
                    <span className="num font-semibold">{rupees(v)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="panel py-1">
            <Toggle checked={table} onChange={setTable} label="Show numbers as a table" />
          </div>
          {table && (
            <section className="panel overflow-x-auto">
              <table className="num w-full text-small">
                <caption className="mb-2 text-left font-semibold">By category, {monthLabel(m)}</caption>
                <thead><tr className="text-left text-ink-2"><th className="py-1 font-semibold">Category</th><th className="text-right font-semibold">Spent</th><th className="text-right font-semibold">Usual</th>{isNow && <th className="text-right font-semibold">Expected</th>}</tr></thead>
                <tbody>
                  {CATEGORIES.map((c) => {
                    const p = pr.cats.find((x) => x.id === c.id)!;
                    return (
                      <tr key={c.id} className="border-t border-line"><td className="py-1.5">{c.name}</td><td className="text-right">{rupees(st.byCategory[c.id])}</td><td className="text-right">{rupees(p.usual)}</td>{isNow && <td className="text-right">{rupees(p.projected)}</td>}</tr>
                    );
                  })}
                </tbody>
              </table>
              {days.length > 0 && (
                <table className="num mt-4 w-full text-small">
                  <caption className="mb-2 text-left font-semibold">By day</caption>
                  <thead><tr className="text-left text-ink-2"><th className="font-semibold">Day</th><th className="text-right font-semibold">Spent</th><th className="text-right font-semibold">Limit</th></tr></thead>
                  <tbody>
                    {days.map((d) => (
                      <tr key={d.date} className="border-t border-line"><td className="py-1">{dayLabel(d.date)}</td><td className="text-right">{rupees(d.spent)}</td><td className="text-right">{rupees(d.limit)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </>
      )}
      <Badges />
    </div>
  );
}

function Badges() {
  const { snap, now } = useData();
  const k = streaks(snap, now);
  const months = snap.plans.map((p) => p.month).sort();
  let run = 1;
  let bestRun = months.length ? 1 : 0;
  for (let i = 1; i < months.length; i++) {
    run = addMonths(months[i - 1], 1) === months[i] ? run + 1 : 1;
    bestRun = Math.max(bestRun, run);
  }
  const anyNoSpend = k.noSpendDays > 0;
  const settled = snap.splits.some((b) => b.shares.every((s) => s.settled));
  const list = [
    { e: '🔒', t: 'Locked in', d: 'Locked your first month', ok: months.length > 0 },
    { e: '📅', t: 'Three in a row', d: 'Locked three months in a row', ok: bestRun >= 3 },
    { e: '🔥', t: 'Week strong', d: '7 days inside your limit', ok: k.best >= 7 },
    { e: '⚡', t: 'Fortnight', d: '14 days inside your limit', ok: k.best >= 14 },
    { e: '🌱', t: 'Zero day', d: 'A day with no spending', ok: anyNoSpend },
    { e: '🛟', t: 'Safety net', d: '₹5,000 in the emergency fund', ok: emergencyBalance(snap) >= 5000 },
    { e: '🏆', t: 'Goal getter', d: 'Finished a goal jar', ok: snap.goals.some((g) => g.doneAt) },
    { e: '🧠', t: 'Teacher', d: 'Taught the app 5 merchants', ok: snap.rules.length >= 5 },
    { e: '🤝', t: 'Fair friend', d: 'Fully settled a split bill', ok: settled },
  ];
  return (
    <section>
      <h2 className="section-title mb-2">Badges</h2>
      <ul className="grid grid-cols-3 gap-2">
        {list.map((b) => (
          <li key={b.t} className={`grid justify-items-center gap-1 rounded-2xl p-3 text-center ${b.ok ? 'bg-card' : 'bg-card/50 opacity-55'}`}>
            <span className={`text-[28px] ${b.ok ? '' : 'grayscale'}`} aria-hidden>{b.e}</span>
            <span className="text-small font-bold leading-tight">{b.t}</span>
            <span className="text-micro leading-tight text-ink-2">{b.d}</span>
            <span className="sr-only">{b.ok ? 'Earned' : 'Not yet'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

