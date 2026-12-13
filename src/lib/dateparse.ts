import { MONTH_INDEX, addDays, looseDate, today, type ISODate } from './dates';

const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const monIdx = (s: string) => MONTH_INDEX[s.toLowerCase().slice(0, 3)];

/** Finds the first date in text: 12-12-26, 12/12/2026, 12Dec26, 12 Dec 2026, Dec 12, 2026-12-12, Today, Yesterday. */
export function findDate(text: string, now: ISODate = today()): ISODate | null {
  const t = text.toLowerCase();
  let m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return looseDate(+m[3], +m[2], +m[1], now);
  m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.,]*${MON}[a-z]*[\\s\\-/.,']*(\\d{4}|\\d{2})?(?!\\d)`));
  if (m) return looseDate(+m[1], monIdx(m[2]), m[3] ? +m[3] : undefined, now);
  m = t.match(new RegExp(`\\b${MON}[a-z]*[\\s\\-.]*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:[,\\s]+(\\d{4}))?`));
  if (m) return looseDate(+m[2], monIdx(m[1]), m[3] ? +m[3] : undefined, now);
  m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/);
  if (m) return looseDate(+m[1], +m[2], +m[3], now);
  if (/\btoday\b/.test(t)) return now;
  if (/\byesterday\b/.test(t)) return addDays(now, -1);
  return null;
}

export function findTime(text: string): string | undefined {
  const m = text.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i);
  if (!m) return undefined;
  let h = +m[1];
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || +m[2] > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}
