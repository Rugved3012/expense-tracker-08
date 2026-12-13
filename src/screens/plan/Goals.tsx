import { useState } from 'react';
import { Plus, Trophy } from 'lucide-react';
import { useData } from '../../state/data';
import { useToast } from '../../state/toast';
import { Empty, ProgressRing, Sheet } from '../../components/ui';
import { addGoal, goalTopUp, spendGoal } from '../../lib/actions';
import { goalBalance } from '../../lib/budget';
import { addMonths, monthLabel } from '../../lib/dates';
import { parseAmount, rupees } from '../../lib/money';
import type { Goal } from '../../lib/types';

const EMOJIS = ['🏖️', '🎧', '📱', '💻', '🎁', '🏍️', '🎓', '👟', '✈️', '🎸'];

export default function Goals() {
  const { snap, month } = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [topUp, setTopUp] = useState<Goal | null>(null);
  const active = snap.goals.filter((g) => !g.doneAt);
  const done = snap.goals.filter((g) => g.doneAt);

  return (
    <div className="grid gap-4">
      <p className="text-small text-ink-2">Each jar takes its monthly amount when you lock a month, before your daily money is worked out. Leftover money at month end can go into a jar too.</p>
      {active.length === 0 && <Empty title="No goal jars yet" body="Saving for a trip, headphones or a new phone? Make a jar and it fills a little every month." />}
      {active.map((g) => {
        const bal = goalBalance(snap, g.id!);
        const left = Math.max(0, g.target - bal);
        const months = g.monthly > 0 ? Math.ceil(left / g.monthly) : null;
        const reached = bal >= g.target;
        return (
          <article key={g.id} className="panel flex items-center gap-4">
            <ProgressRing value={bal / g.target} size={72}>
              <span className="text-[26px]" aria-hidden>{g.emoji}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold">{g.name}</h3>
              <p className="num text-small"><b>{rupees(bal)}</b> of {rupees(g.target)}</p>
              <p className="text-small text-ink-2">
                {reached ? 'Ready to use.' : months ? `${rupees(g.monthly)} a month. Ready by ${monthLabel(addMonths(month, months))}.` : 'No monthly auto-save. Add money when you can.'}
              </p>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-quiet btn-sm" onClick={() => setTopUp(g)}>Add money</button>
                <button
                  className="btn btn-line btn-sm"
                  onClick={async () => {
                    if (!confirm(`Use ${rupees(bal)} from “${g.name}” now? The jar will close.`)) return;
                    await spendGoal(g.id!);
                    toast(`${g.name}: ${rupees(bal)} used. Enjoy it!`);
                  }}
                >
                  Use it
                </button>
              </div>
            </div>
          </article>
        );
      })}
      <button className="btn btn-quiet" onClick={() => setAdding(true)}><Plus size={18} /> New goal jar</button>
      {done.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold text-ink-2">Finished</h2>
          <ul className="grid gap-1 text-small">
            {done.map((g) => (
              <li key={g.id} className="flex items-center gap-2"><Trophy size={16} className="text-warning" /> {g.emoji} {g.name} ({rupees(g.target)})</li>
            ))}
          </ul>
        </section>
      )}
      <NewGoal open={adding} onClose={() => setAdding(false)} />
      <TopUp goal={topUp} onClose={() => setTopUp(null)} />
    </div>
  );
}

function NewGoal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [target, setTarget] = useState('');
  const [monthly, setMonthly] = useState('');
  const [err, setErr] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="New goal jar">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = parseAmount(target);
          if (!name.trim() || !t) return setErr('Give the goal a name and a target amount.');
          await addGoal({ name: name.trim(), emoji, target: t, monthly: parseAmount(monthly) ?? 0 });
          toast(`“${name.trim()}” jar made`);
          setName(''); setTarget(''); setMonthly(''); setErr('');
          onClose();
        }}
      >
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
          {EMOJIS.map((x) => (
            <button type="button" key={x} role="radio" aria-checked={emoji === x} onClick={() => setEmoji(x)} className={`grid h-11 w-11 place-items-center rounded-xl text-[22px] ${emoji === x ? 'bg-note-3 shadow-[inset_0_0_0_2px_var(--color-note)]' : 'bg-card'}`}>{x}</button>
          ))}
        </div>
        <label className="field"><span>What for</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Goa trip" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field"><span>Target</span><input className="input num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="₹8,000" /></label>
          <label className="field"><span>Save each month</span><input className="input num" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="₹1,000" /></label>
        </div>
        <p className="text-small text-ink-2">The monthly amount is taken when you lock next month. For this month, use Add money.</p>
        {err && <p role="alert" className="text-small font-semibold text-critical">{err}</p>}
        <button className="btn">Make the jar</button>
      </form>
    </Sheet>
  );
}

function TopUp({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const toast = useToast();
  const { pr } = useData();
  const [amt, setAmt] = useState('');
  const [err, setErr] = useState('');
  return (
    <Sheet open={!!goal} onClose={onClose} title={goal ? `Add to ${goal.name}` : ''}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const a = parseAmount(amt) ?? 0;
            await goalTopUp(goal!.id!, a);
            toast(`${rupees(a)} added to ${goal!.name}`);
            setAmt(''); setErr('');
            onClose();
          } catch (e2) {
            setErr((e2 as Error).message);
          }
        }}
      >
        <label className="field"><span>Amount (from this month’s free money: {rupees(Math.max(0, pr.status.free))})</span><input autoFocus className="input num" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        {err && <p role="alert" className="text-small font-semibold text-critical">{err}</p>}
        <button className="btn">Add money</button>
      </form>
    </Sheet>
  );
}
