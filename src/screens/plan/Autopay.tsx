import { useState } from 'react';
import { Info, Plus } from 'lucide-react';
import { useData } from '../../state/data';
import { useToast } from '../../state/toast';
import { CatBadge, CategoryPicker, Empty, Sheet, Toggle } from '../../components/ui';
import { addMandate, updateMandate } from '../../lib/actions';
import { FREQ_LABEL, monthlyCost, nextDue, reservedForMonth } from '../../lib/mandates';
import { relativeDay } from '../../lib/dates';
import { parseAmount, rupees } from '../../lib/money';
import { classify } from '../../lib/classifier';
import type { CategoryId } from '../../lib/categories';
import type { Frequency } from '../../lib/types';

export default function Autopay() {
  const { snap, month, now } = useData();
  const [adding, setAdding] = useState(false);
  const r = reservedForMonth(snap.mandates, snap.txns, month);
  const perMonth = snap.mandates.filter((m) => m.active).reduce((a, m) => a + monthlyCost(m), 0);
  const upcoming = snap.mandates
    .filter((m) => m.active)
    .map((m) => ({ m, date: nextDue(m, now) }))
    .filter((x): x is { m: typeof x.m; date: string } => !!x.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <div className="grid gap-4">
      <div className="panel grid grid-cols-2 gap-3">
        <div><p className="text-small text-ink-2">Set aside this month</p><p className="num text-h3 font-bold">{rupees(r.total)}</p><p className="text-micro text-ink-2">{rupees(r.paid)} already debited</p></div>
        {upcoming ? (
          <div><p className="text-small text-ink-2">Next debit</p><p className="num text-h3 font-bold">{rupees(upcoming.m.amount)}</p><p className="text-micro text-ink-2">{upcoming.m.name}, {relativeDay(upcoming.date, now)}</p></div>
        ) : (
          <div><p className="text-small text-ink-2">Autopay per month</p><p className="num text-h3 font-bold">{rupees(perMonth)}</p><p className="text-micro text-ink-2">on average</p></div>
        )}
      </div>
      <p className="flex gap-2 text-small text-ink-2">
        <Info size={18} className="mt-0.5 shrink-0 text-note" />
        Add the UPI AutoPay mandates you’ve set up in GPay, PhonePe, Paytm or your bank. The money for each one is kept aside, and the debit is recorded on its date. Mandates themselves are created and cancelled in your UPI app.
      </p>
      {snap.mandates.length === 0 && <Empty title="No autopay yet" body="Netflix, Spotify, phone recharge, a SIP: add them so they never surprise your daily limit." />}
      <ul className="grid gap-2">
        {snap.mandates.map((m) => {
          const next = nextDue(m, now);
          return (
            <li key={m.id} className={`panel flex items-center gap-3 ${m.active ? '' : 'opacity-60'}`}>
              <CatBadge id={m.category} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{m.name}</p>
                <p className="text-small text-ink-2">
                  {FREQ_LABEL[m.frequency]}{m.app ? ` via ${m.app}` : ''}. {m.active ? (next ? `Next: ${relativeDay(next, now)}` : '') : 'Paused'}
                </p>
              </div>
              <div className="grid justify-items-end gap-1">
                <p className="num font-bold">{rupees(m.amount)}</p>
                <button className="text-micro font-semibold text-note" onClick={() => updateMandate(m.id!, { active: !m.active })}>{m.active ? 'Pause' : 'Resume'}</button>
              </div>
            </li>
          );
        })}
      </ul>
      <button className="btn btn-quiet" onClick={() => setAdding(true)}><Plus size={18} /> Add autopay</button>
      <NewMandate open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function NewMandate({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { now, model } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [freq, setFreq] = useState<Frequency>('monthly');
  const [start, setStart] = useState(now);
  const [app, setApp] = useState('GPay');
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [recordPast, setRecordPast] = useState(false);
  const guess = name.trim() ? classify(model, name).category : 'subs';
  return (
    <Sheet open={open} onClose={onClose} title="Add autopay">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const a = parseAmount(amount);
          if (!name.trim() || !a) return;
          await addMandate({ name: name.trim(), amount: a, frequency: freq, startDate: start, trackFrom: recordPast ? start : now, category: cat ?? (guess === 'other' ? 'subs' : guess), app });
          toast(`${name.trim()} autopay added`);
          setName(''); setAmount('');
          onClose();
        }}
      >
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Netflix" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field"><span>Amount</span><input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹199" /></label>
          <label className="field"><span>How often</span>
            <select className="input" value={freq} onChange={(e) => setFreq(e.target.value as Frequency)}>
              {Object.entries(FREQ_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="field"><span>Debit date</span><input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field"><span>UPI app</span>
            <select className="input" value={app} onChange={(e) => setApp(e.target.value)}>
              {['GPay', 'PhonePe', 'Paytm', 'BHIM', 'Bank app', 'Card'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        <div className="field"><span>Category</span><CategoryPicker value={cat ?? (guess === 'other' ? 'subs' : guess)} onChange={setCat} /></div>
        {start < now && <Toggle checked={recordPast} onChange={setRecordPast} label="Record past debits too" hint="Adds the debits since this date (up to 2 months back) to your history." />}
        <button className="btn">Add autopay</button>
      </form>
    </Sheet>
  );
}
