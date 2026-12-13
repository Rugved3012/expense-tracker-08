import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getKV, readSnapshot } from '../lib/db';
import { checkSeals, runAutopay } from '../lib/actions';
import { monthOf, today } from '../lib/dates';
import { predict, type Prediction } from '../lib/predict';
import { buildAlerts, type Alert } from '../lib/alerts';
import { train, type Model } from '../lib/classifier';
import type { Snapshot } from '../lib/types';

interface Data {
  snap: Snapshot;
  now: string;
  month: string;
  pr: Prediction;
  alerts: Alert[];
  model: Model;
  tampered: string[];
  demo: boolean;
  onboarded: boolean;
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const now = today();
  const snap = useLiveQuery(() => readSnapshot(), []);
  const flags = useLiveQuery(async () => ({ demo: await getKV('demo', false), onboarded: await getKV('onboarded', false), loadingDemo: await getKV('loading-demo', false) }), []);
  const [tampered, setTampered] = useState<string[]>([]);

  useEffect(() => {
    runAutopay(db, now).catch(() => {});
  }, [now]);
  useEffect(() => {
    checkSeals().then(setTampered).catch(() => {});
  }, [snap?.plans.length]);

  const value = useMemo<Data | null>(() => {
    if (!snap || !flags) return null;
    const month = monthOf(now);
    const pr = predict(snap, month, now);
    return {
      snap,
      now,
      month,
      pr,
      alerts: buildAlerts(snap, pr, { tampered: tampered.includes(month) }, now),
      model: train(snap.txns, snap.rules),
      tampered,
      demo: !!flags.demo,
      onboarded: (!!flags.onboarded || snap.plans.length > 0) && !flags.loadingDemo,
    };
  }, [snap, flags, now, tampered]);

  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData outside DataProvider');
  return v;
}
