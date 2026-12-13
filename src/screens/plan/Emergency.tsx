import { useState } from 'react';
import { HeartPulse, LifeBuoy } from 'lucide-react';
import { useData } from '../../state/data';
import { useToast } from '../../state/toast';
import { Sheet } from '../../components/ui';
import { emergencyTopUp, emergencyWithdraw } from '../../lib/actions';
import { emergencyBalance } from '../../lib/budget';
import { dayLabel } from '../../lib/dates';
import { parseAmount, rupees } from '../../lib/money';
import { Gullak } from '../../components/Gullak';
import { buzz, queueFx } from '../../lib/fx';

// the fund's gullak looks full at ₹5,000, the "Safety net" badge
const SAFETY_NET = 5000;

const REASONS = ['Medical', 'Medicines', 'Hospital', 'Travel home urgently', 'Phone broke', 'Other emergency'];

export default function Emergency() {
  const { snap } = useData();
  const [use, setUse] = useState(false);
  const [add, setAdd] = useState(false);
  const bal = emergencyBalance(snap);
  const history = [...snap.emergency].sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  return (
    <div className="grid gap-4">
      <section className="panel grid gap-2 bg-[linear-gradient(135deg,#dcf0ff,#c4e4fb)]">
        <p className="flex items-center gap-2 text-small font-semibold"><LifeBuoy size={18} /> Emergency and medical fund</p>
        <div className="flex items-center justify-between gap-2">
          <p className="num text-h1 font-bold" data-testid="fund">{rupees(bal)}</p>
          <Gullak fill={bal / Math.max(bal, SAFETY_NET)} size={84} label={`Emergency gullak, ${rupees(bal)} inside`} />
        </div>
        <p className="text-small text-ink-2">Grows every month when you lock. It opens instantly when you need it, and every use is logged with its reason.</p>
        <div className="mt-1 flex gap-2">
          <button className="btn flex-1" onClick={() => setUse(true)} disabled={bal <= 0}><HeartPulse size={18} /> Use the fund</button>
          <button className="btn btn-line" onClick={() => setAdd(true)}>Add more</button>
        </div>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">History</h2>
        <ul className="panel py-1">
          {history.map((e) => (
            <li key={e.id} className="flex justify-between gap-3 border-b border-line py-2.5 last:border-0">
              <div>
                <p className="font-semibold">{e.kind === 'deposit' ? e.reason : `Used: ${e.reason}`}</p>
                <p className="text-small text-ink-2">{dayLabel(e.date)}</p>
              </div>
              <p className={`num font-semibold ${e.kind === 'deposit' ? 'text-good' : ''}`}>{e.kind === 'deposit' ? '+' : '−'}{rupees(e.amount)}</p>
            </li>
          ))}
          {!history.length && <li className="py-3 text-small text-ink-2">The fund gets its first money when you lock a month.</li>}
        </ul>
      </section>
      <UseSheet open={use} onClose={() => setUse(false)} balance={bal} />
      <AddSheet open={add} onClose={() => setAdd(false)} />
    </div>
  );
}

function UseSheet({ open, onClose, balance }: { open: boolean; onClose: () => void; balance: number }) {
  const toast = useToast();
  const [amt, setAmt] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Use the emergency fund">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const a = parseAmount(amt) ?? 0;
            const why = note.trim() ? `${reason}: ${note.trim()}` : reason;
            await emergencyWithdraw(a, why, /medic|hospital/i.test(reason) ? 'health' : 'other');
            // breaking the gullak open, the way you would at home
            queueFx('crack');
            buzz([40, 30, 60]);
            toast(`${rupees(a)} taken for ${reason.toLowerCase()}. Take care.`);
            setAmt(''); setNote(''); setErr('');
            onClose();
          } catch (e2) {
            setErr((e2 as Error).message);
          }
        }}
      >
        <label className="field"><span>Amount (up to {rupees(balance)})</span><input autoFocus className="input num" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        <div className="field">
          <span>What’s it for</span>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => <button type="button" key={r} className="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}
          </div>
        </div>
        <label className="field"><span>Details</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Fever, doctor visit" /></label>
        <p className="text-small text-ink-2">This doesn’t touch your daily money. It shows up in your history marked “Emergency fund”.</p>
        {err && <p role="alert" className="text-small font-semibold text-critical">{err}</p>}
        <button className="btn">Take the money</button>
      </form>
    </Sheet>
  );
}

function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { pr } = useData();
  const [amt, setAmt] = useState('');
  const [err, setErr] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Add to the fund">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const a = parseAmount(amt) ?? 0;
            await emergencyTopUp(a);
            queueFx('coin');
            buzz(12);
            toast(`${rupees(a)} added to the emergency fund`);
            setAmt(''); setErr('');
            onClose();
          } catch (e2) {
            setErr((e2 as Error).message);
          }
        }}
      >
        <label className="field"><span>Amount (from this month’s free money: {rupees(Math.max(0, pr.status.free))})</span><input autoFocus className="input num" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        {err && <p role="alert" className="text-small font-semibold text-critical">{err}</p>}
        <button className="btn">Add to fund</button>
      </form>
    </Sheet>
  );
}
