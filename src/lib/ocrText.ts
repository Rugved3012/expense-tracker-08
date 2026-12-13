// Turns OCR text from UPI app screenshots, bank statements and shop receipts
// into transactions. OCR is messy, so every result goes to a review screen.
import { findDate, findTime } from './dateparse';
import { today, type ISODate } from './dates';
import type { Parsed } from './parsed';

// OCR often reads ₹ as %, ?, Z, X, F or & (and as 3 or 2, handled on payee rows below). "Rs" and "INR" also appear.
const CUR = '(?:₹|rs\\.?|inr|[%?¥zZxX&F€])';
// The symbol must not follow a letter, so masked accounts like "XX12" are not read as ₹12.
const AMT_WITH_SYMBOL = new RegExp(`([+-])?\\s*(?<![A-Za-z*])${CUR}\\s?([\\d,]+(?:\\.\\d{1,2})?)\\b`, 'i');
const SIGNED_AMT = /(?:^|\s)([+-])\s?([\d,]+(?:\.\d{2})?)\s*$/;
const STATEMENT_AMT = /([\d,]+\.\d{2})\s*(dr|cr)?\s*$/i;
// GPay-style rows ("Paid to Chaayos ₹180") often come back as "Paid to Chaayos 3180": Tesseract's English
// model has no ₹, so it reads the sign as a 3 (sometimes a 2). UPI apps always print the ₹ on these rows,
// so on a payee row a bare number that starts with 3 or 2 is the sign plus the amount.
const PAYEE_LINE = /^(paid to|sent to|received from|money sent to|money received from|paid by|refund from|cashback from)\b/i;
const MISREAD_AMT = /\s([+-])?\s?[23]((?:\d[\d,]*)?\d(?:\.\d{1,2})?)\s*$/;
const GROUPED = /^(?:\d{1,3}|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;

const LABEL_ONLY = /^(paid to|paid|sent to|to|received from|from|debited from|credited to|completed|successful|success|pending|failed|split|refund|transaction successful|payment successful|banking name.*|upi transaction id.*|google transaction id.*)$/i;
const NOT_A_NAME = /^(today|yesterday|this month|last month|all|history|transactions?|payments?|search|filter|\d{1,2}[:.]\d{2}.*|[a-z]{3,9} \d{4}|xx\d+|.*debited from.*|.*credited to.*)$/i;

const num = (s: string) => parseFloat(s.replace(/,/g, ''));

function cleanName(s: string) {
  return s
    .replace(/^(paid to|sent to|received from|money sent to|money received from|to|from)\s+/i, '')
    .replace(/\b(debited from|credited to)\b.*$/i, '')
    .replace(/[|•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[^\w)&.' -]+$/g, '')
    .trim();
}

function lineAmount(line: string): { amount: number; sign?: '+' | '-'; rest: string; statement?: 'dr' | 'cr' } | null {
  let m = line.match(AMT_WITH_SYMBOL);
  if (m && num(m[2]) > 0) {
    return { amount: num(m[2]), sign: m[1] as '+' | '-' | undefined, rest: line.slice(0, m.index).trim() };
  }
  m = PAYEE_LINE.test(line) ? line.match(MISREAD_AMT) : null;
  if (m && (GROUPED.test(m[2]) || /^\d+(?:\.\d{1,2})?$/.test(m[2])) && num(m[2]) > 0) {
    return { amount: num(m[2]), sign: m[1] as '+' | '-' | undefined, rest: line.slice(0, m.index).trim() };
  }
  m = line.match(SIGNED_AMT);
  if (m && num(m[2]) > 0) return { amount: num(m[2]), sign: m[1] as '+' | '-', rest: line.slice(0, m.index).trim() };
  m = line.match(STATEMENT_AMT);
  if (m && num(m[1]) > 0 && /upi|imps|neft|pos|atm|\//i.test(line)) {
    return { amount: num(m[1]), rest: line.slice(0, m.index).trim(), statement: m[2]?.toLowerCase() as 'dr' | 'cr' };
  }
  return null;
}

/** Bank statement narration: "UPI/412345678901/SWIGGY/swiggy@icici/Payment" -> "SWIGGY" */
function narrationName(text: string): string | null {
  const at = text.search(/\b(upi|imps|neft|pos|ach|nach)\//i);
  if (at < 0) return null;
  const parts = text.slice(at).split('/').map((p) => p.trim());
  for (const p of parts) {
    if (/^(upi|imps|neft|pos|dr|cr|p2m|p2a|mb|ib|\d+|.*@.*)$/i.test(p)) continue;
    if (/[a-z]{3,}/i.test(p)) return p.replace(/\s*\d{6,}.*$/, '').trim();
  }
  return null;
}

/** Reads a UPI app history screenshot (GPay, PhonePe, Paytm, BHIM) or a bank statement. */
export function parseUpiText(text: string, now: ISODate = today()): Parsed[] {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);
  const out: Parsed[] = [];
  let lastDate: ISODate | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineDate = findDate(line, now);
    const a = lineAmount(line);
    if (!a) {
      if (lineDate && line.length < 40) lastDate = lineDate;
      continue;
    }
    // Name: text before the amount on this line, else the closest line above that looks like a name.
    let name = cleanName(narrationName(a.rest) ?? a.rest.replace(/\b\d{1,2}[ -/][a-z]{3,9}[^a-z]*\d{0,4}\b.*$/i, ''));
    let context = line;
    if (!name || name.length < 2 || NOT_A_NAME.test(name)) {
      for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
        const prev = lines[k];
        context = `${prev} ${context}`;
        if (lineAmount(prev)) break;
        const n = cleanName(prev);
        if (n.length >= 2 && !LABEL_ONLY.test(prev) && !NOT_A_NAME.test(n) && !findDate(prev, now)) {
          name = n;
          break;
        }
      }
    }
    if (!name || name.length < 2) continue;
    // The label just above the name ("Paid to", "Received from") tells the direction in PhonePe-style lists.
    let labelAbove = '';
    for (let k = i - 1; k >= Math.max(0, i - 4); k--) {
      if (lineAmount(lines[k])) break;
      if (LABEL_ONLY.test(lines[k])) {
        labelAbove = lines[k];
        break;
      }
    }
    // Look a little below too, for the date and words like "Debited from", stopping at the next item.
    const belowLines: string[] = [];
    for (let k = i + 1; k < Math.min(lines.length, i + 3); k++) {
      if (lineAmount(lines[k]) || LABEL_ONLY.test(lines[k])) break;
      if (!findDate(lines[k], now) && !/debited|credited|completed|successful|pending/i.test(lines[k])) break;
      belowLines.push(lines[k]);
    }
    const below = belowLines.join(' ');
    const around = `${labelAbove} ${context} ${below}`;
    const date = lineDate ?? findDate(context, now) ?? findDate(below, now) ?? lastDate ?? now;
    const debitWords = /\b(paid to|sent to|debited|paid)\b/i.test(around);
    const credit =
      a.sign === '+' ||
      a.statement === 'cr' ||
      (a.sign !== '-' && a.statement !== 'dr' && !debitWords && /\b(received|credited|refund|cashback|added)\b/i.test(around));
    out.push({
      date,
      time: findTime(around),
      amount: a.amount,
      direction: credit ? 'credit' : 'debit',
      merchant: name.slice(0, 40),
      ref: around.match(/\b(?:upi|ref|utr|transaction)\s*(?:id|no|ref)?[\s:#.]*(\d{9,})/i)?.[1],
      mandate: /autopay|mandate/i.test(around),
      raw: around.trim(),
    });
  }
  return out;
}

const TOTAL_LINE = /\b(grand\s*total|net\s*(?:amount|payable|total)|total\s*(?:amount|payable|due|amt)?|amount\s*(?:paid|payable|due)|to\s*pay|bill\s*amount|payable)\b/i;
const SKIP_HEADER = /^(tax invoice|invoice|bill|receipt|cash memo|retail invoice|gstin.*|gst.*|phone.*|ph.*|tel.*|mob.*|date.*|order.*|table.*|\d+.*)$/i;

/** Reads a shop receipt: merchant name, date and the total. */
export function parseReceiptText(text: string, now: ISODate = today()): Parsed | null {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const amountIn = (l: string) => {
    const ms = [...l.matchAll(/([\d,]+\.\d{1,2}|[\d,]{2,})(?!\s*%)/g)].map((m) => num(m[1])).filter((n) => n > 0);
    return ms.length ? ms[ms.length - 1] : null;
  };
  let total: number | null = null;
  for (const l of lines) {
    if (TOTAL_LINE.test(l) && !/sub\s*total|total\s*(qty|items?|quantity)|savings|discount/i.test(l)) {
      const v = amountIn(l);
      if (v !== null) total = v; // keep the last one: grand total sits below sub-totals
    }
  }
  if (total === null) {
    const all = lines.flatMap((l) => [...l.matchAll(/([\d,]+\.\d{2})/g)].map((m) => num(m[1])));
    if (all.length) total = Math.max(...all);
  }
  if (!total) return null;
  const merchant =
    lines.find((l) => /[a-z]{3,}/i.test(l) && !SKIP_HEADER.test(l) && !TOTAL_LINE.test(l) && l.length <= 40) ?? 'Receipt';
  return {
    date: findDate(text, now) ?? now,
    time: findTime(text),
    amount: total,
    direction: 'debit',
    merchant: cleanName(merchant).slice(0, 40),
    raw: text.trim().slice(0, 600),
  };
}
