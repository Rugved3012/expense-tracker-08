const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** ₹1,23,456 style, whole rupees. */
export const rupees = (n: number) => `₹${inr0.format(Math.round(n))}`;
/** Keeps paise when present: ₹249.50 */
export const rupeesExact = (n: number) => `₹${inr2.format(n)}`;
/** Without the symbol, for big hero numbers. */
export const plain = (n: number) => inr0.format(Math.round(n));
/** Compact for chart axes: 1.2K, 3L */
export const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e7) return `${+(n / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${+(n / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${+(n / 1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
};

/** Reads "1,499", "₹ 249.50", "1.5k", "2 lakh" into rupees. */
export function parseAmount(raw: string): number | null {
  const s = raw.toLowerCase().replace(/₹|rs\.?|inr/g, ' ').replace(/(\d),(?=\d)/g, '$1');
  const m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|l)?(?![a-z])/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  const unit = m[2];
  if (unit === 'k' || unit === 'thousand') n *= 1e3;
  else if (unit) n *= 1e5;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
