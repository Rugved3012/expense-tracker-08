// Turns bank SMS from the phone's inbox into payments waiting for review.
import { parseSms } from './sms';
import { toISO, type ISODate } from './dates';
import type { Parsed } from './parsed';
import type { BankSms } from './native';
import { prepareImport, type ImportRow } from './actions';
import type { AppDB } from './db';

const pad = (n: number) => String(n).padStart(2, '0');

/** Each message is read against the day it arrived: a message with no date in it happened that day. */
export function parseBankSms(messages: BankSms[]): Parsed[] {
  const out: Parsed[] = [];
  for (const m of messages) {
    const d = new Date(m.date);
    const day: ISODate = toISO(d);
    const p = parseSms(m.body, day);
    if (!p) continue;
    if (!p.time) p.time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    // UPI handles come in lower case ("rapido"): show them as names
    if (p.merchant === p.merchant.toLowerCase()) p.merchant = p.merchant.replace(/\b[a-z]/g, (c) => c.toUpperCase());
    out.push(p);
  }
  // oldest first, like a statement
  return out.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

/** The start of this month, in ms: the first read never goes further back than that. */
export const firstSince = (now: ISODate) => new Date(`${now.slice(0, 7)}-01T00:00:00`).getTime();

export interface SmsFind {
  rows: ImportRow[];
  /** arrival time of the newest message read; saved once the user has reviewed them */
  newest: number;
}

/** Payments in the messages that are not saved yet. */
export async function findNew(messages: BankSms[], d?: AppDB): Promise<SmsFind> {
  const newest = messages.reduce((a, m) => Math.max(a, m.date), 0);
  const prepared = await prepareImport(parseBankSms(messages), d);
  return { rows: prepared.filter((r) => !r.duplicate), newest };
}
