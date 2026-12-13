// The monthly lock is sealed with a SHA-256 hash. If someone edits the stored
// plan outside the app, the seal no longer matches and the app says so.
import type { MonthPlan } from './types';

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const payload = (p: Omit<MonthPlan, 'seal'>, salt: string) =>
  [p.month, p.amount, p.emergencyPct, p.emergencyAmount, p.lockedAt, salt].join('|');

export const makeSeal = (p: Omit<MonthPlan, 'seal'>, salt: string) => sha256(payload(p, salt));

export async function verifySeal(p: MonthPlan, salt: string) {
  return (await makeSeal(p, salt)) === p.seal;
}
