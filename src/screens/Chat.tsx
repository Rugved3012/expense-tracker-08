import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarRange, Send } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Header, StatusIcon } from '../components/ui';
import { ask, SUGGESTIONS, type Reply, type Tone } from '../lib/chat';
import { addGoal } from '../lib/actions';
import { rupees } from '../lib/money';
import type { Level } from '../lib/alerts';

type Msg = { from: 'me'; text: string } | { from: 'app'; reply: Reply };
const TONE: Record<Tone, { level: Level; word: string }> = {
  yes: { level: 'good', word: 'Yes' },
  careful: { level: 'warning', word: 'Careful' },
  no: { level: 'critical', word: 'No' },
  info: { level: 'info', word: 'Info' },
};

export default function Chat() {
  const { snap, now } = useData();
  const loc = useLocation();
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  const send = (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { from: 'me', text }, { from: 'app', reply: ask(text, snap, now) }]);
    setQ('');
  };
  useEffect(() => {
    const first = (loc.state as { q?: string } | null)?.q;
    if (first && !asked.current) {
      asked.current = true;
      send(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs.length]);

  return (
    <div className="screen flex min-h-dvh flex-col">
      <Header title="Can I afford it?" back="/" />
      <div className="grid flex-1 content-start gap-3" aria-live="polite">
        {msgs.length === 0 && <p className="text-small text-ink-2">Ask with an amount. Answers come from your locked money, your usual spending and what’s already set aside.</p>}
        {msgs.map((m, i) =>
          m.from === 'me' ? (
            <p key={i} className="max-w-[80%] justify-self-end rounded-2xl rounded-br-md bg-note px-4 py-2.5 text-white">{m.text}</p>
          ) : (
            <div key={i} className="grid max-w-[92%] gap-2 justify-self-start rounded-2xl rounded-bl-md bg-card p-4">
              <p className="flex items-center gap-2 font-bold">
                <StatusIcon level={TONE[m.reply.tone].level} />
                <span className="sr-only">{TONE[m.reply.tone].word}:</span>
                {m.reply.title}
              </p>
              <p className="text-small leading-relaxed">{m.reply.text}</p>
              {m.reply.facts && (
                <dl className="grid gap-1 rounded-xl bg-paper p-3 text-small">
                  {m.reply.facts.map((f) => (
                    <div key={f.label} className="flex justify-between"><dt className="text-ink-2">{f.label}</dt><dd className="num font-semibold">{f.value}</dd></div>
                  ))}
                </dl>
              )}
              {m.reply.goalIdea && (
                <button
                  className="btn btn-quiet btn-sm justify-self-start"
                  onClick={async () => {
                    const g = m.reply.goalIdea!;
                    await addGoal({ name: g.name, emoji: '🎯', target: g.target, monthly: g.monthly });
                    toast(`Goal jar “${g.name}” made: ${rupees(g.monthly)} a month`);
                  }}
                >
                  Save for it: {rupees(m.reply.goalIdea.monthly)} a month
                </button>
              )}
              {m.reply.whatIf && (
                <Link
                  to={`/runway?amt=${m.reply.whatIf.amount}${m.reply.whatIf.item ? `&what=${encodeURIComponent(m.reply.whatIf.item)}` : ''}`}
                  className="btn btn-line btn-sm justify-self-start gap-1.5"
                >
                  <CalendarRange size={16} aria-hidden /> Plan when to buy it
                </Link>
              )}
            </div>
          ),
        )}
        <div ref={end} />
      </div>
      <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] mt-4 grid gap-2 bg-paper pt-2 shadow-[0_48px_0_0_var(--color-paper)]">
        <div className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              className="chip"
              onClick={(e) => {
                send(s);
                e.currentTarget.parentElement?.scrollTo({ left: 0, behavior: 'smooth' });
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex gap-2">
          <input className="input flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Can I afford ₹800 headphones?" aria-label="Your question" />
          <button className="btn w-12 px-0" aria-label="Ask"><Send size={18} /></button>
        </form>
      </div>
    </div>
  );
}
