import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, Images, MessageSquareText } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { CategoryPicker, Header, Toggle } from '../components/ui';
import { addTxn, emergencyWithdraw, learn } from '../lib/actions';
import { classify } from '../lib/classifier';
import type { CategoryId } from '../lib/categories';
import { parseAmount, rupees } from '../lib/money';
import { emergencyBalance } from '../lib/budget';
import { buzz, queueFx } from '../lib/fx';
import { Mic } from '../components/Mic';
import { parseSpoken } from '../lib/spoken';
import { canListen } from '../lib/voice';

export default function Add() {
  const { model, now, pr, snap } = useData();
  const st = pr.status;
  const nav = useNavigate();
  const toast = useToast();
  const [raw, setRaw] = useState('');
  const [merchant, setMerchant] = useState('');
  const [picked, setPicked] = useState<CategoryId | null>(null);
  const [date, setDate] = useState(now);
  const [note, setNote] = useState('');
  const [oneTime, setOneTime] = useState(false);
  const [fromEmergency, setFromEmergency] = useState(false);
  const [err, setErr] = useState('');

  const amount = parseAmount(raw) ?? 0;
  const guess = useMemo(() => (merchant.trim() ? classify(model, merchant, note) : null), [model, merchant, note]);
  const category: CategoryId = picked ?? guess?.category ?? 'food';
  const fund = emergencyBalance(snap);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      if (!(amount > 0)) throw new Error('Enter how much you paid.');
      const name = merchant.trim() || 'Cash spend';
      if (fromEmergency) {
        await emergencyWithdraw(amount, note.trim() || name, category, undefined, date);
      } else {
        await addTxn({ date, amount, kind: 'spend', category, merchant: name, note: note.trim() || undefined, source: 'free', oneTime, origin: 'manual' });
      }
      if (picked && guess && picked !== guess.category) await learn(name, picked);
      if (st.locked && !fromEmergency && date === now) {
        // inside today's limit: a coin for the gullak; over it: the gullak wobbles
        const over = amount > Math.max(0, st.leftToday) + 0.5;
        queueFx(over ? 'wobble' : 'coin');
        buzz(over ? [25, 40, 25] : 12);
      }
      toast(`Saved ${rupees(amount)} to ${name}`);
      nav('/');
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  }

  const overToday = st.locked && !fromEmergency && date === now && amount > Math.max(0, st.leftToday);

  return (
    <div className="screen">
      <Header title="Add a spend" />
      <div className="mb-6 grid grid-cols-3 gap-2">
        {[
          { to: '/import/sms', Icon: MessageSquareText, t: 'Bank SMS' },
          { to: '/import/screenshot', Icon: Images, t: 'UPI screenshot' },
          { to: '/import/receipt', Icon: Camera, t: 'Receipt photo' },
        ].map(({ to, Icon, t }) => (
          <Link key={to} to={to} className="grid justify-items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-center text-small font-semibold">
            <Icon size={22} className="text-note" />
            {t}
          </Link>
        ))}
      </div>

      <form onSubmit={save} className="grid gap-5">
        <label className="field">
          <span>Amount</span>
          <div className="flex items-center rounded-2xl bg-card px-4 shadow-[inset_0_0_0_1.5px_var(--color-line)] focus-within:shadow-[inset_0_0_0_2px_var(--color-note)]">
            <span className="text-h2 font-bold text-ink-2">₹</span>
            <input autoFocus className="num h-16 w-full min-w-0 bg-transparent px-2 text-h1 font-bold outline-none" inputMode="decimal" placeholder="0" value={raw} onChange={(e) => setRaw(e.target.value)} />
            <Mic
              label="Say the spend, like chai 20"
              onError={toast}
              onText={(t) => {
                const p = parseSpoken(t);
                if (!p) return toast(`Heard “${t}”. Say the amount too, like “chai 20”.`);
                setRaw(String(p.amount));
                if (p.merchant) {
                  setMerchant(p.merchant);
                  setPicked(null);
                }
                buzz(12);
              }}
            />
          </div>
          {canListen() && !raw && <span className="text-micro font-normal text-ink-3">Or tap the mic and say “chai 20” or “auto 80”.</span>}
          {overToday && <span className="text-small font-semibold text-serious">That’s {rupees(amount - Math.max(0, st.leftToday))} over today’s limit. The rest of the month’s days get a little less.</span>}
        </label>

        <label className="field">
          <span>Paid to</span>
          <input className="input" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Swiggy, Rapido, college canteen…" autoComplete="off" />
        </label>

        <div className="field">
          <span>
            Category
            {guess && guess.why !== 'none' && !picked && (
              <em className="ml-1 not-italic text-ink-3">{guess.why === 'learned' ? '(remembered from before)' : '(guessed from the name)'}</em>
            )}
          </span>
          <CategoryPicker value={category} onChange={setPicked} guess={guess?.category} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            <span>Date</span>
            <input type="date" className="input" value={date} max={now} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Note</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
          </label>
        </div>

        <div className="panel py-1">
          <Toggle checked={oneTime} onChange={setOneTime} label="One-time spend" hint="Left out of next month’s prediction, like a phone repair." />
          <div className="rule" />
          <Toggle
            checked={fromEmergency}
            onChange={setFromEmergency}
            label="Pay from the emergency fund"
            hint={`For medical needs and emergencies. ${rupees(fund)} in the fund. Add the reason as the note.`}
          />
        </div>

        {err && <p role="alert" className="rounded-xl bg-critical-bg p-3 text-small font-semibold text-critical">{err}</p>}
        <button className="btn h-14 text-lead">Save spend</button>
      </form>
    </div>
  );
}
