import { useState } from 'react';
import { Check, Plus, Send, UserPlus } from 'lucide-react';
import { useData } from '../../state/data';
import { useToast } from '../../state/toast';
import { CategoryPicker, Empty, Sheet } from '../../components/ui';
import { addPerson, addSplit, settlePerson } from '../../lib/actions';
import { balances, isValidUpi, personName, upiLink } from '../../lib/splits';
import { dayLabel } from '../../lib/dates';
import { parseAmount, rupees, rupeesExact } from '../../lib/money';
import { classify } from '../../lib/classifier';
import type { CategoryId } from '../../lib/categories';
import type { Person, Who } from '../../lib/types';

export default function Splits() {
  const { snap } = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const bal = [...balances(snap.splits).entries()].filter(([, v]) => Math.abs(v) >= 0.01);
  const owedToMe = bal.filter(([, v]) => v > 0).reduce((a, [, v]) => a + v, 0);
  const iOwe = bal.filter(([, v]) => v < 0).reduce((a, [, v]) => a - v, 0);

  async function remind(p: Person, amount: number) {
    const text = `Hey ${p.name}, you owe me ${rupeesExact(amount)} for our split bills. Pay to my UPI ID when you can.`;
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* cancelled */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  return (
    <div className="grid gap-4">
      <div className="panel grid grid-cols-2 gap-3">
        <div><p className="text-small text-ink-2">Friends owe you</p><p className="num text-h3 font-bold text-good">{rupees(owedToMe)}</p></div>
        <div><p className="text-small text-ink-2">You owe</p><p className="num text-h3 font-bold">{rupees(iOwe)}</p></div>
      </div>

      {bal.length > 0 && (
        <ul className="grid gap-2" aria-label="Balances">
          {bal.map(([id, v]) => {
            const p = snap.people.find((x) => x.id === id)!;
            return (
              <li key={id} className="panel grid gap-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{p.name}</p>
                  <p className={`num font-bold ${v > 0 ? 'text-good' : ''}`}>{v > 0 ? `owes you ${rupeesExact(v)}` : `you owe ${rupeesExact(-v)}`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {v > 0 ? (
                    <button className="btn btn-quiet btn-sm" onClick={() => remind(p, v)}><Send size={15} /> Remind</button>
                  ) : p.upi ? (
                    <a className="btn btn-sm" href={upiLink({ pa: p.upi, pn: p.name, am: -v, tn: 'Split bills' })}>Pay {rupeesExact(-v)} by UPI</a>
                  ) : (
                    <span className="text-small text-ink-2">Add {p.name}’s UPI ID to pay from here.</span>
                  )}
                  <button
                    className="btn btn-line btn-sm"
                    onClick={async () => {
                      await settlePerson(id);
                      toast(v > 0 ? `${p.name} paid you back. ${rupeesExact(v)} is back in your free money.` : `Settled with ${p.name}`);
                    }}
                  >
                    <Check size={15} /> Mark settled
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {snap.splits.length === 0 && <Empty title="No split bills" body="Paid for pizza with friends? Split it here. Their share comes back into your free money when they pay." />}
      <button className="btn btn-quiet" onClick={() => setAdding(true)}><Plus size={18} /> Split a bill</button>

      {snap.splits.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Bills</h2>
          <ul className="panel grid gap-0 py-1">
            {[...snap.splits].sort((a, b) => b.date.localeCompare(a.date)).map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{b.title}</p>
                  <p className="text-small text-ink-2">{dayLabel(b.date)}. {b.paidBy === 'me' ? 'You paid' : `${personName(snap.people, b.paidBy)} paid`}, split between {listNames(b.shares.map((s) => `${s.who === 'me' ? 'you' : personName(snap.people, s.who)}${s.settled && s.who !== b.paidBy ? ' ✓' : ''}`))}.</p>
                </div>
                <p className="num shrink-0 font-semibold">{rupees(b.total)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <NewSplit open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function NewSplit({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { snap, now, model } = useData();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState('');
  const [paidBy, setPaidBy] = useState<Who>('me');
  const [who, setWho] = useState<Who[]>(['me']);
  const [newName, setNewName] = useState('');
  const [newUpi, setNewUpi] = useState('');
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [err, setErr] = useState('');
  const guess = title.trim() ? classify(model, title).category : 'food';
  const toggle = (w: Who) => setWho((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]));
  const amt = parseAmount(total) ?? 0;
  const each = who.length ? amt / who.length : 0;

  return (
    <Sheet open={open} onClose={onClose} title="Split a bill">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !amt) return setErr('Add what it was for and the total.');
          if (who.length < 2) return setErr('Pick at least two people, you included.');
          if (paidBy !== 'me' && !who.includes(paidBy)) return setErr('Whoever paid should be in the split.');
          if (!who.includes('me') && paidBy !== 'me') return setErr('You aren’t in this bill. Nothing to track.');
          await addSplit({ title: title.trim(), date: now, total: amt, paidBy, who, category: cat ?? (guess === 'other' ? 'food' : guess) });
          toast(`Split ${rupees(amt)} between ${who.length}`);
          setTitle(''); setTotal(''); setWho(['me']); setPaidBy('me'); setErr('');
          onClose();
        }}
      >
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <label className="field"><span>What for</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pizza night" /></label>
          <label className="field"><span>Total</span><input className="input num" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="₹1,200" /></label>
        </div>
        <div className="field">
          <span>Who’s in{who.length > 1 && amt > 0 ? ` (${rupeesExact(Math.round(each * 100) / 100)} each)` : ''}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip" aria-pressed={who.includes('me')} onClick={() => toggle('me')}>You</button>
            {snap.people.map((p) => (
              <button type="button" key={p.id} className="chip" aria-pressed={who.includes(p.id!)} onClick={() => toggle(p.id!)}>{p.name}</button>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-[1fr_1fr_auto] gap-2">
            <input className="input h-10" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Friend’s name" aria-label="New friend name" />
            <input className="input h-10" value={newUpi} onChange={(e) => setNewUpi(e.target.value)} placeholder="UPI ID (optional)" aria-label="New friend UPI ID" />
            <button
              type="button"
              className="btn btn-quiet h-10 px-3"
              aria-label="Add friend"
              onClick={async () => {
                if (!newName.trim()) return;
                if (newUpi.trim() && !isValidUpi(newUpi)) return setErr('That UPI ID doesn’t look right. It should be like name@okaxis.');
                const id = await addPerson(newName, newUpi);
                setWho((x) => [...new Set([...x, id])]);
                setNewName(''); setNewUpi(''); setErr('');
              }}
            >
              <UserPlus size={18} />
            </button>
          </div>
        </div>
        <label className="field">
          <span>Who paid</span>
          <select className="input" value={String(paidBy)} onChange={(e) => setPaidBy(e.target.value === 'me' ? 'me' : Number(e.target.value))}>
            <option value="me">You</option>
            {snap.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="field"><span>Category</span><CategoryPicker value={cat ?? (guess === 'other' ? 'food' : guess)} onChange={setCat} /></div>
        {err && <p role="alert" className="text-small font-semibold text-critical">{err}</p>}
        <button className="btn">Save split</button>
      </form>
    </Sheet>
  );
}

function listNames(names: string[]) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
