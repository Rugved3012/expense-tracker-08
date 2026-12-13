import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ImagePlus, MessageSquareText, Repeat } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { CatDot, Header, Toggle } from '../components/ui';
import { commitImport, prepareImport, type ImportRow } from '../lib/actions';
import { parseManySms } from '../lib/sms';
import { parseReceiptText, parseUpiText } from '../lib/ocrText';
import { readImage } from '../lib/ocr';
import { CATEGORIES, type CategoryId } from '../lib/categories';
import { dayLabel } from '../lib/dates';
import { parseAmount, rupeesExact } from '../lib/money';
import type { Origin } from '../lib/types';
import type { Parsed } from '../lib/parsed';
import { isNative, MoneySms } from '../lib/native';
import { checkSms, doneWithSms, takeSmsFound } from '../state/native';

type Kind = 'sms' | 'screenshot' | 'receipt';
const TITLES: Record<Kind, string> = { sms: isNative ? 'Bank SMS' : 'Paste bank SMS', screenshot: 'Read UPI screenshots', receipt: 'Read a receipt' };

export default function Import() {
  const { kind = 'sms' } = useParams<{ kind: Kind }>();
  const { now, model } = useData();
  const nav = useNavigate();
  const toast = useToast();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [err, setErr] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [smsNewest, setSmsNewest] = useState(0);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Text or images shared into the app from another app, or bank SMS the Android app found
  useEffect(() => {
    const found = kind === 'sms' ? takeSmsFound() : null;
    if (found) {
      setRows(found.rows);
      setSmsNewest(found.newest);
    }
    const shared = sessionStorage.getItem('shared-text');
    if (kind === 'sms' && shared) {
      sessionStorage.removeItem('shared-text');
      setText(shared);
      review(parseManySms(shared, now), 'sms');
    }
    const files = (window as unknown as { __sharedFiles?: File[] }).__sharedFiles;
    if (kind === 'screenshot' && files?.length) {
      (window as unknown as { __sharedFiles?: File[] }).__sharedFiles = undefined;
      readFiles(files);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  async function review(parsed: Parsed[], _origin: Origin) {
    setErr('');
    if (!parsed.length) {
      setErr(
        kind === 'sms'
          ? 'No payments found. Paste the full bank message, including the amount and the word debited or credited.'
          : 'No payments found in that image. Try a sharper screenshot of the transaction list, or add it by hand.',
      );
      setRows(null);
      return;
    }
    setRows(await prepareImport(parsed));
  }

  async function readFiles(files: FileList | File[]) {
    setErr('');
    const list = [...files];
    const found: Parsed[] = [];
    let all = '';
    for (let i = 0; i < list.length; i++) {
      setProgress({ p: 0, label: `Reading image ${i + 1} of ${list.length}` });
      try {
        const t = await readImage(list[i], (p, status) =>
          setProgress({ p, label: status === 'recognizing text' ? `Reading image ${i + 1} of ${list.length}` : 'Getting the reader ready (first time only)' }),
        );
        all += `${t}\n`;
        if (kind === 'receipt') {
          const r = parseReceiptText(t, now);
          if (r) found.push(r);
        } else found.push(...parseUpiText(t, now));
      } catch {
        setErr('Couldn’t read that image. Try again, or add the spend by hand.');
      }
    }
    setOcrText(all.trim());
    setProgress(null);
    await review(found, kind === 'receipt' ? 'receipt' : 'screenshot');
  }

  const update = (i: number, patch: Partial<ImportRow>) => setRows((r) => r && r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const chosen = rows?.filter((r) => r.include && r.amount > 0).length ?? 0;

  async function readInbox() {
    setErr('');
    setReading(true);
    try {
      let p = await MoneySms.checkPermissions();
      if (p.sms !== 'granted') p = await MoneySms.requestPermissions({ permissions: ['sms', 'notifications'] });
      if (p.sms !== 'granted') return setErr('SMS access is off. Allow it in Android settings, under Apps, Kitna Bacha, Permissions, or paste messages below.');
      const f = await checkSms(now);
      if (!f?.rows.length) return setErr('No new bank payments in your SMS since your last check.');
      setRows(f.rows);
      setSmsNewest(f.newest);
    } catch {
      setErr('Couldn’t read your messages. Paste them below instead.');
    } finally {
      setReading(false);
    }
  }

  async function save() {
    if (!rows) return;
    const res = await commitImport(rows, kind === 'sms' ? 'sms' : kind === 'receipt' ? 'receipt' : 'screenshot');
    if (smsNewest) await doneWithSms(smsNewest);
    toast(`Added ${res.added} ${res.added === 1 ? 'payment' : 'payments'}${res.learned ? `. Learned ${res.learned} new ${res.learned === 1 ? 'merchant' : 'merchants'}` : ''}`);
    nav('/activity');
  }

  return (
    <div className="screen">
      <Header title={TITLES[kind]} back="/add" />

      {!rows && kind === 'sms' && (
        <div className="grid gap-3">
          {isNative && (
            <>
              <button className="btn h-14" disabled={reading} onClick={readInbox}>
                <MessageSquareText size={20} /> {reading ? 'Reading…' : 'Read my bank SMS'}
              </button>
              <p className="text-small text-ink-2">Only payment messages from banks and UPI apps are read. Or paste messages yourself:</p>
            </>
          )}
          {!isNative && (
            <p className="text-small text-ink-2">
              Copy messages from your bank (HDFC, SBI, ICICI, Axis and others) and paste them here. Several at once is fine. On Android you can also select an SMS, tap Share and pick this app.
            </p>
          )}
          <textarea className="input min-h-48" value={text} onChange={(e) => setText(e.target.value)} placeholder="Rs.249.00 debited from A/c XX1234 on 12-12-26 to VPA swiggy@icici. UPI Ref 434512345678" aria-label="Bank SMS text" />
          <button className="btn" disabled={!text.trim()} onClick={() => review(parseManySms(text, now), 'sms')}>Find payments</button>
        </div>
      )}

      {!rows && kind !== 'sms' && (
        <div className="grid gap-3">
          <p className="text-small text-ink-2">
            {kind === 'screenshot'
              ? 'Take a screenshot of your history in GPay, PhonePe, Paytm or your bank app, then pick it here. You can pick several. Everything is read on your phone.'
              : 'Take a clear photo of the bill. The app finds the shop name, the date and the total.'}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple={kind === 'screenshot'}
            {...(kind === 'receipt' ? { capture: 'environment' } : {})}
            className="sr-only"
            onChange={(e) => e.target.files?.length && readFiles(e.target.files)}
            data-testid="file-input"
          />
          <button className="btn h-14" disabled={!!progress} onClick={() => fileRef.current?.click()}>
            <ImagePlus size={20} />
            {kind === 'screenshot' ? 'Choose screenshots' : 'Take or choose a photo'}
          </button>
          {progress && (
            <div className="panel grid gap-2" aria-live="polite">
              <p className="text-small font-semibold">{progress.label}</p>
              <div className="h-2 overflow-hidden rounded-full bg-note-3">
                <div className="h-full rounded-full bg-note transition-[width]" style={{ width: `${Math.round(progress.p * 100)}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {err && <p role="alert" className="mt-4 rounded-xl bg-critical-bg p-3 text-small font-semibold text-critical">{err}</p>}

      {rows && (
        <div className="grid gap-4">
          <p className="text-small text-ink-2">
            Check each payment. Tap a name, amount or category to fix it: the app remembers categories for next time.
            {model.learnedCount > 0 && ` It already knows ${model.learnedCount} of your merchants.`}
          </p>
          <ul className="grid gap-3">
            {rows.map((r, i) => (
              <li key={i} className={`panel grid gap-3 ${r.include ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => update(i, { include: !r.include })}
                    aria-pressed={r.include}
                    aria-label={r.include ? 'Included. Tap to skip' : 'Skipped. Tap to include'}
                    className={`mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${r.include ? 'bg-note text-white' : 'shadow-[inset_0_0_0_2px_var(--color-line)]'}`}
                  >
                    {r.include && <Check size={18} strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <input className="w-full bg-transparent font-semibold outline-none" value={r.merchant} onChange={(e) => update(i, { merchant: e.target.value })} aria-label="Paid to" />
                    <p className="text-small text-ink-2">
                      {dayLabel(r.date)}
                      {r.time ? `, ${r.time}` : ''}
                      {r.duplicate && <b className="text-warning"> Already saved</b>}
                    </p>
                  </div>
                  <div className={`num flex shrink-0 items-center font-bold ${r.direction === 'credit' ? 'text-good' : ''}`}>
                    <button
                      className="grid h-8 w-6 place-items-center rounded-md hover:bg-paper"
                      onClick={() => update(i, { direction: r.direction === 'credit' ? 'debit' : 'credit' })}
                      aria-label={r.direction === 'credit' ? 'Money in. Tap to change to money out' : 'Money out. Tap to change to money in'}
                    >
                      {r.direction === 'credit' ? '+' : '−'}
                    </button>
                    <span aria-hidden>₹</span>
                    <AmountInput value={r.amount} onChange={(amount) => update(i, { amount })} label={`Amount for ${r.merchant || 'this payment'}`} />
                  </div>
                </div>
                {r.direction === 'debit' ? (
                  <label className="flex items-center gap-2 text-small">
                    <CatDot id={r.category} />
                    <select className="h-9 flex-1 rounded-lg bg-paper px-2" value={r.category} onChange={(e) => update(i, { category: e.target.value as CategoryId })} aria-label="Category">
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="text-small text-ink-2">Money received. Saved outside your lock.</p>
                )}
                {r.direction === 'debit' && r.mandate && (
                  <div className="rounded-xl bg-note-3 px-3">
                    <Toggle checked={!!r.saveAsAutopay} onChange={(v) => update(i, { saveAsAutopay: v })} label="This looks like autopay" hint="Save it as a monthly autopay so the money is kept aside next time." />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="sticky bottom-[calc(92px+env(safe-area-inset-bottom))] grid gap-2">
            <button className="btn h-14 text-lead shadow-lg" disabled={!chosen} onClick={save}>
              Add {chosen} {chosen === 1 ? 'payment' : 'payments'}
            </button>
          </div>
          <button className="btn btn-line btn-sm justify-self-start" onClick={() => setRows(null)}>
            <Repeat size={16} /> Start again
          </button>
          {ocrText && (
            <details className="text-small text-ink-2">
              <summary className="cursor-pointer font-semibold">Text the app read</summary>
              <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-card p-3 text-micro whitespace-pre-wrap">{ocrText}</pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

/** A small amount field that grows with what's typed, so the ₹ sits right next to the number. */
function AmountInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState(() => rupeesExact(value).replace('₹', ''));
  return (
    <input
      className="min-w-0 border-b border-dashed border-ink-3 bg-transparent text-right outline-none focus:border-note"
      style={{ width: `${Math.max(2, text.length) + 0.4}ch` }}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseAmount(e.target.value) ?? 0);
      }}
      aria-label={label}
    />
  );
}
