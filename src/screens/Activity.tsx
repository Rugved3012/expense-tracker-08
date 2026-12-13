import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, Trash2 } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { CatDot, CategoryPicker, Empty, Header, Sheet, Toggle } from '../components/ui';
import { TxnRow } from '../components/TxnRow';
import { CATEGORIES, type CategoryId } from '../lib/categories';
import { addMonths, monthLabel, monthOf, relativeDay } from '../lib/dates';
import { parseAmount, rupees } from '../lib/money';
import { deleteTxn, setCategory, updateTxn } from '../lib/actions';
import type { Txn } from '../lib/types';

export default function Activity() {
  const { snap, month, now } = useData();
  const [params, setParams] = useSearchParams();
  const [m, setM] = useState(month);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [editing, setEditing] = useState<Txn | null>(null);

  useEffect(() => {
    const id = Number(params.get('open'));
    if (id) {
      const t = snap.txns.find((x) => x.id === id);
      if (t) {
        setM(monthOf(t.date));
        setEditing(t);
      }
      setParams({}, { replace: true });
    }
  }, [params, snap.txns, setParams]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return snap.txns
      .filter((t) => monthOf(t.date) === m && t.date <= now)
      .filter((t) => !cat || t.category === cat)
      .filter((t) => !needle || `${t.merchant} ${t.note ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => (b.date + (b.time ?? '') + b.createdAt).localeCompare(a.date + (a.time ?? '') + a.createdAt));
  }, [snap.txns, m, q, cat, now]);

  const days = useMemo(() => {
    const g = new Map<string, Txn[]>();
    for (const t of list) g.set(t.date, [...(g.get(t.date) ?? []), t]);
    return [...g.entries()];
  }, [list]);

  const total = list.filter((t) => t.kind === 'spend').reduce((a, t) => a + t.amount, 0);

  return (
    <div className="screen">
      <Header title="Activity" />
      <div className="mb-3 flex items-center justify-between rounded-2xl bg-card p-1">
        <button className="grid h-10 w-10 place-items-center rounded-xl" aria-label="Previous month" onClick={() => setM(addMonths(m, -1))}><ChevronLeft /></button>
        <p className="font-semibold">{monthLabel(m)} <span className="num font-normal text-ink-2">({rupees(total)} spent)</span></p>
        <button className="grid h-10 w-10 place-items-center rounded-xl disabled:opacity-30" aria-label="Next month" disabled={m >= month} onClick={() => setM(addMonths(m, 1))}><ChevronRight /></button>
      </div>
      <label className="mb-3 flex items-center gap-2 rounded-2xl bg-card px-3 shadow-[inset_0_0_0_1.5px_var(--color-line)]">
        <Search size={18} className="text-ink-3" />
        <input className="h-11 flex-1 bg-transparent outline-none" placeholder="Search merchants and notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </label>
      <div className="-mx-[18px] mb-4 flex gap-2 overflow-x-auto px-[18px] pb-1" role="group" aria-label="Filter by category">
        <button className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
            <CatDot id={c.id} /> {c.short}
          </button>
        ))}
      </div>

      {days.length === 0 ? (
        <Empty title="No payments here" body="Add one with the + button, or import your bank SMS and UPI screenshots." />
      ) : (
        <div className="grid gap-4">
          {days.map(([d, ts]) => (
            <section key={d}>
              <div className="mb-1 flex justify-between text-small font-semibold text-ink-2">
                <h2>{relativeDay(d, now)}</h2>
                <span className="num">{rupees(ts.filter((t) => t.kind === 'spend' || t.kind === 'lend').reduce((a, t) => a + t.amount, 0))}</span>
              </div>
              <div className="panel py-1">
                {ts.map((t) => <TxnRow key={t.id} t={t} onClick={() => setEditing(t)} />)}
              </div>
            </section>
          ))}
        </div>
      )}
      <EditSheet t={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function EditSheet({ t, onClose }: { t: Txn | null; onClose: () => void }) {
  const toast = useToast();
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCat] = useState<CategoryId>('food');
  const [oneTime, setOneTime] = useState(false);
  useEffect(() => {
    if (t) {
      setMerchant(t.merchant);
      setAmount(String(t.amount));
      setCat(t.category);
      setOneTime(!!t.oneTime);
    }
  }, [t]);
  if (!t) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const locked = t.origin === 'autopay' || t.origin === 'split' || t.origin === 'emergency' || t.origin === 'goal';

  return (
    <Sheet open={!!t} onClose={onClose} title="Payment">
      <div className="grid gap-4">
        <label className="field">
          <span>Paid to</span>
          <input className="input" value={merchant} onChange={(e) => setMerchant(e.target.value)} disabled={locked} />
        </label>
        <label className="field">
          <span>Amount</span>
          <input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={locked} />
        </label>
        {t.kind === 'spend' && (
          <div className="field">
            <span>Category (the app remembers this merchant)</span>
            <CategoryPicker value={category} onChange={setCat} />
          </div>
        )}
        {t.kind === 'spend' && t.source === 'free' && <Toggle checked={oneTime} onChange={setOneTime} label="One-time spend" hint="Left out of predictions." />}
        {locked && <p className="text-small text-ink-2">This entry was made by {t.origin === 'autopay' ? 'autopay' : t.origin === 'split' ? 'a split bill' : t.origin === 'goal' ? 'a goal jar' : 'the emergency fund'}. Only its category can change.</p>}
        <div className="flex gap-2">
          <button
            className="btn flex-1"
            onClick={async () => {
              const amt = parseAmount(amount);
              if (category !== t.category) await setCategory(t.id!, category);
              await updateTxn(t.id!, { merchant: merchant.trim() || t.merchant, amount: locked ? t.amount : amt ?? t.amount, oneTime });
              toast('Saved');
              onClose();
            }}
          >
            Save changes
          </button>
          {!locked && (
            <button
              className="btn btn-line"
              aria-label="Delete payment"
              onClick={async () => {
                if (!confirm('Delete this payment?')) return;
                await deleteTxn(t.id!);
                toast('Deleted');
                onClose();
              }}
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
