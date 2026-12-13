// Reads Indian bank and UPI SMS messages into transactions.
import { findDate, findTime } from './dateparse';
import { today, type ISODate } from './dates';
import type { Parsed } from './parsed';

const AMOUNT = /(?:rs\.?|inr|₹)\s*[:.]?\s*([\d,]+(?:\.\d{1,2})?)/gi;
const DEBIT = /\b(debited|debit|spent|sent|paid|withdrawn|purchase|deducted|dr\.?|transferred|payment of|txn of|used)\b/i;
const CREDIT = /\b(credited|received|deposited|refund(?:ed)?|cr\.?|added)\b/i;
const MANDATE = /\b(auto ?pay|mandate|e-?mandate|standing instruction|si\b|nach|recurring|subscription)/i;
const NOISE = /\b(otp|one time password|verification code|do not share|apply now|pre-?approved|offer|win|cashback of up ?to|due date|minimum due|statement)\b/i;

const clean = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/[.,;:\-]+$/, '')
    .trim();

function pickAmount(text: string): number | null {
  for (const m of text.matchAll(AMOUNT)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 24), m.index).toLowerCase();
    if (/(bal|balance|avl|available|limit|due)[\s.:a-z]*$/.test(before)) continue;
    const n = parseFloat(m[1].replace(/,/g, ''));
    if (n > 0) return n;
  }
  // SBI style: "debited by 350.0" with no currency word
  const bare = text.match(/\b(?:debited|credited|spent|sent|paid|withdrawn)\s+(?:by|for|of|with)\s+([\d,]+(?:\.\d{1,2})?)\b/i);
  if (bare) {
    const n = parseFloat(bare[1].replace(/,/g, ''));
    if (n > 0) return n;
  }
  return null;
}

function pickMerchant(text: string, direction: 'debit' | 'credit'): string {
  const tries: RegExp[] =
    direction === 'debit'
      ? [
          /\b(?:spent|purchase|txn)\b.*\bon\s+(?!\d)([a-z][\w .&'*-]{1,40}?)\s*(?:\.(?:\s|$)|$|\bavl\b|\bif\b|\(|,)/i,
          /\bfor\s+(?:upi\s+)?(?:auto ?pay\s+)?(?:mandate\s+)?(?:towards\s+)?([a-z][\w .&'-]{1,30}?)\s+(?:has|is|was|on|of|will|mandate|via|ref)\b/i,
          /\b(?:to|at|towards|trf to|paid to|sent to)\s+vpa\s+([\w.\-]+@[\w.]+)/i,
          /\b(?:trf to|paid to|sent to|to|at|towards)\s+([a-z][\w .&'-]{1,40}?)\s*(?:\bon\b|\bvia\b|\bref|\bupi\b|\busing\b|\bavl\b|\bfrom\b|\(|\.(?:\s|$)|$)/i,
          /\binfo:?\s*(?:upi\/)?(?:p2[am]\/)?(?:\d+\/)?([a-z][\w .&-]{1,30})/i,
          /\b([\w.\-]+@[a-z]+)\b/i,
        ]
      : [
          /\b(?:from|by)\s+vpa\s+([\w.\-]+@[\w.]+)/i,
          /\b(?:from|by)\s+([a-z][\w .&'-]{1,40}?)\s*(?:\bon\b|\bvia\b|\bref\b|\bupi\b|\(|\.(?:\s|$)|$)/i,
          /\b([\w.\-]+@[a-z]+)\b/i,
        ];
  for (const re of tries) {
    const m = text.match(re);
    if (m) {
      let v = clean(m[1]);
      if (/^(your|a\/c|ac|account|xx|card|beneficiary)\b/i.test(v)) continue;
      if (v.includes('@')) v = v.split('@')[0];
      v = v.replace(/\b(a\/c|ac)\b.*$/i, '').trim();
      if (v.length >= 2) return v;
    }
  }
  return direction === 'debit' ? 'Bank debit' : 'Money received';
}

export function parseSms(text: string, now: ISODate = today()): Parsed | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || NOISE.test(t) && !/debited|credited/i.test(t)) return null;
  const amount = pickAmount(t);
  if (!amount) return null;
  const d = t.search(DEBIT);
  const c = t.search(CREDIT);
  let direction: 'debit' | 'credit' | null = null;
  if (d >= 0 && (c < 0 || /credited to (?:vpa|beneficiary|[a-z]+@)|\band credited\b|; *[a-z .]+ credited/i.test(t) || d < c)) direction = 'debit';
  else if (c >= 0) direction = 'credit';
  if (!direction) return null;
  const ref = t.match(/\b(?:upi\s*ref(?:\s*no)?|ref(?:erence)?(?:\s*no)?|rrn|txn\s*(?:id|no)?|utr)[\s:.#-]*([a-z0-9]{6,})/i)?.[1];
  return {
    date: findDate(t, now) ?? now,
    time: findTime(t.replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, '')),
    amount,
    direction,
    merchant: pickMerchant(t, direction),
    ref,
    mandate: direction === 'debit' && MANDATE.test(t),
    raw: text.trim(),
  };
}

/** Splits pasted text into messages (blank lines, or one message per line) and parses each. */
export function parseManySms(text: string, now: ISODate = today()): Parsed[] {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const out: Parsed[] = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const perLine = lines.map((l) => parseSms(l, now));
    if (lines.length > 1 && perLine.filter(Boolean).length >= 2) out.push(...(perLine.filter(Boolean) as Parsed[]));
    else {
      const p = parseSms(b, now);
      if (p) out.push(p);
    }
  }
  return out;
}
