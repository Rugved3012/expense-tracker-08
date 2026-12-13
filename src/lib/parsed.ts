import type { ISODate } from './dates';

/** A transaction read from an SMS, a UPI screenshot or a receipt, before you confirm it. */
export interface Parsed {
  date: ISODate;
  time?: string;
  amount: number;
  direction: 'debit' | 'credit';
  merchant: string;
  ref?: string;
  /** looks like an autopay / mandate debit */
  mandate?: boolean;
  raw: string;
}
