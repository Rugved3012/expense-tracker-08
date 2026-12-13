// All dates are local calendar dates as 'YYYY-MM-DD'; months are 'YYYY-MM'.
export type ISODate = string;
export type MonthKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

let override: ISODate | null = null;
/** Tests and demos can pin "today". */
export function setToday(d: ISODate | null) {
  override = d;
}

export function today(): ISODate {
  if (override) return override;
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s: ISODate) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const monthOf = (d: ISODate): MonthKey => d.slice(0, 7);
export const dayOf = (d: ISODate) => Number(d.slice(8, 10));

export function daysInMonth(m: MonthKey) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
}

export function addMonths(m: MonthKey, k: number): MonthKey {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + k, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function addDays(d: ISODate, k: number): ISODate {
  const x = fromISO(d);
  x.setDate(x.getDate() + k);
  return toISO(x);
}

export const monthStart = (m: MonthKey): ISODate => `${m}-01`;
export const monthEnd = (m: MonthKey): ISODate => `${m}-${pad(daysInMonth(m))}`;

export function diffDays(a: ISODate, b: ISODate) {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthName = (m: MonthKey, long = false) => (long ? MONTHS_LONG : MONTHS)[Number(m.slice(5, 7)) - 1];
export const monthLabel = (m: MonthKey) => `${monthName(m, true)} ${m.slice(0, 4)}`;
export const dayLabel = (d: ISODate) => `${dayOf(d)} ${monthName(monthOf(d))}`;

export function relativeDay(d: ISODate, now = today()) {
  const k = diffDays(d, now);
  if (k === 0) return 'Today';
  if (k === 1) return 'Yesterday';
  if (k === -1) return 'Tomorrow';
  const wd = fromISO(d).toLocaleDateString('en-IN', { weekday: 'short' });
  return `${wd}, ${dayLabel(d)}`;
}

export const MONTH_INDEX: Record<string, number> = Object.fromEntries(
  MONTHS.map((m, i) => [m.toLowerCase(), i + 1]).concat(MONTHS_LONG.map((m, i) => [m.toLowerCase(), i + 1])),
);

/** Builds an ISO date from loose parts; fills the year from `now`, and never returns a future date by year guess. */
export function looseDate(day: number, month: number, year?: number, now = today()): ISODate | null {
  if (!(day >= 1 && day <= 31 && month >= 1 && month <= 12)) return null;
  let y = year ?? Number(now.slice(0, 4));
  if (y < 100) y += 2000;
  let iso = `${y}-${pad(month)}-${pad(day)}`;
  if (year === undefined && iso > now) iso = `${y - 1}-${pad(month)}-${pad(day)}`;
  return iso;
}
