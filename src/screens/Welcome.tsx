import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, MessageSquareText, Sparkles, Users } from 'lucide-react';
import { LockMonth } from '../components/LockMonth';
import { APP_NAME, SERIES } from '../lib/config';
import { MadeBy } from '../components/MadeBy';
import { loadDemo } from '../lib/demo';
import { setKV } from '../lib/db';
import { Guilloche } from '../components/Guilloche';

export default function Welcome() {
  const [step, setStep] = useState<0 | 1>(0);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  if (step === 1) {
    return (
      <div className="screen grid gap-4 pb-10">
        <h1 className="text-h2 font-bold">How much for this month?</h1>
        <p className="text-ink-2">Pocket money, salary or what’s left after fees: choose the amount you’ll live on this month.</p>
        <LockMonth
          onDone={async () => {
            await setKV('onboarded', true);
            nav('/', { replace: true });
          }}
        />
      </div>
    );
  }

  return (
    <div className="screen grid gap-6 pb-10">
      <p className="text-small font-semibold text-ink-2">{APP_NAME}</p>
      <div className="note-card px-5 py-6">
        <Guilloche />
        <div className="relative grid gap-3">
          <p className="serial text-micro opacity-75">{SERIES.number}</p>
          <h1 className="text-[40px] leading-[1.02] font-bold tracking-tight">Lock the month. Spend what’s safe today.</h1>
          <p className="max-w-[32ch] text-small">Set your monthly money once. Keep an emergency fund aside. Every morning you get one number: what you can spend today.</p>
        </div>
      </div>
      <ul className="grid gap-4">
        {[
          { Icon: Lock, t: 'A lock that holds', d: 'The month’s amount can’t be changed after you lock it.' },
          { Icon: MessageSquareText, t: 'Reads your bank SMS and UPI screenshots', d: 'It learns your merchants. Fix a category once, it remembers.' },
          { Icon: Sparkles, t: 'Ask before you buy', d: '“Can I afford ₹1,500 shoes?” gets an honest answer from your numbers.' },
          { Icon: Users, t: 'Splits, goal jars and autopay', d: 'Settle with friends over UPI, save for a trip, keep Netflix money aside.' },
        ].map(({ Icon, t, d }) => (
          <li key={t} className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-note-3 text-note">
              <Icon size={20} />
            </span>
            <span>
              <span className="block font-semibold">{t}</span>
              <span className="block text-small text-ink-2">{d}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="grid gap-2">
        <button className="btn h-14 text-lead" onClick={() => setStep(1)}>Set this month’s money</button>
        <button
          className="btn btn-line"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await loadDemo();
            nav('/', { replace: true });
          }}
        >
          {busy ? 'Loading sample data…' : 'Try it with sample data'}
        </button>
      </div>
      <p className="text-micro text-ink-2">Your data stays on this phone. Nothing is uploaded.</p>
      <MadeBy className="justify-self-center" />
    </div>
  );
}
