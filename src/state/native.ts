// Android only: reads new bank SMS when the app opens and keeps the home-screen widget current.
import { useEffect, useSyncExternalStore } from 'react';
import { isNative, MoneySms } from '../lib/native';
import { findNew, firstSince, type SmsFind } from '../lib/smsSync';
import { widgetData } from '../lib/widget';
import { getKV, setKV } from '../lib/db';
import type { ISODate } from '../lib/dates';
import { useData } from './data';

let found: SmsFind | null = null;
const subs = new Set<() => void>();
const setFound = (f: SmsFind | null) => {
  found = f;
  subs.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => void subs.delete(fn);
};

/** Payments found in bank SMS that are waiting for review, or null. */
export const useSmsFound = () => useSyncExternalStore(subscribe, () => found, () => found);
export const takeSmsFound = () => found;

/** Reads bank SMS since the last review. Returns null when not on Android or not allowed. */
export async function checkSms(now: ISODate, since?: number): Promise<SmsFind | null> {
  if (!isNative) return null;
  const perms = await MoneySms.checkPermissions();
  if (perms.sms !== 'granted') return null;
  const from = since ?? (await getKV<number>('sms-since', firstSince(now)));
  const { messages } = await MoneySms.readInbox({ sinceMs: from, limit: 300 });
  const f = await findNew(messages);
  setFound(f.rows.length ? f : null);
  return f;
}

/** After a review, messages up to `newest` are not offered again. */
export async function doneWithSms(newest: number) {
  if (newest > 0) await setKV('sms-since', newest);
  setFound(null);
}

export function useNativeBridge() {
  const { pr, now, onboarded } = useData();

  useEffect(() => {
    if (!isNative || !onboarded) return;
    const run = () => void checkSms(now).catch(() => {});
    run();
    const handle = MoneySms.addListener('resume', run);
    return () => void handle.then((h) => h.remove());
  }, [now, onboarded]);

  const st = pr.status;
  useEffect(() => {
    if (!isNative) return;
    MoneySms.setWidget(widgetData(pr, now)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, st.locked, st.leftToday, st.free, st.daysLeft, pr.projectedLeft]);
}
