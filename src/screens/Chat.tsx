import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarRange, Send, Sparkles, Volume2 } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Header, StatusIcon } from '../components/ui';
import { Mic, VoiceLangSwitch } from '../components/Mic';
import { ask, SUGGESTIONS, type Reply, type Tone } from '../lib/chat';
import { askBuddy, buddyContext } from '../lib/buddy';
import type { BuddyTurn } from '../lib/buddyTypes';
import { canSpeak, speak, stopSpeaking, type VoiceLang } from '../lib/voice';
import { addGoal } from '../lib/actions';
import { rupees } from '../lib/money';
import type { Level } from '../lib/alerts';

type Msg =
  | { from: 'me'; text: string }
  | { from: 'app'; reply: Reply; note?: string }
  | { from: 'buddy'; text: string }
  | { from: 'typing' };

const TONE: Record<Tone, { level: Level; word: string }> = {
  yes: { level: 'good', word: 'Yes' },
  careful: { level: 'warning', word: 'Careful' },
  no: { level: 'critical', word: 'No' },
  info: { level: 'info', word: 'Info' },
};
const NOTE = {
  off: 'Buddy needs the internet for that one. Here’s what I can answer offline:',
  busy: 'Buddy is busy right now. Try again in a minute. Offline I can answer:',
  declined: 'Buddy can’t help with that. Offline I can answer:',
  bad: 'Buddy couldn’t read that question. Offline I can answer:',
};

/** The conversation as the buddy sees it: your words and its own answers, nothing else. */
function turns(msgs: Msg[]): BuddyTurn[] {
  const out: BuddyTurn[] = [];
  for (const m of msgs) {
    if (m.from === 'me') out.push({ role: 'user', text: m.text });
    else if (m.from === 'buddy') out.push({ role: 'assistant', text: m.text });
    else if (m.from === 'app' && !m.reply.fallback) out.push({ role: 'assistant', text: `${m.reply.title}. ${m.reply.text}` });
  }
  return out;
}

export default function Chat() {
  const { snap, now, pr } = useData();
  const loc = useLocation();
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [thinking, setThinking] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const live = useRef(msgs);
  live.current = msgs;

  const send = async (raw: string, voice?: VoiceLang) => {
    const text = raw.trim();
    if (!text || thinking) return;
    setQ('');
    const local = ask(text, snap, now);
    const before = live.current;
    if (!local.fallback) {
      setMsgs([...before, { from: 'me', text }, { from: 'app', reply: local }]);
      if (voice) speak(`${local.title}. ${local.text}`, voice);
      return;
    }
    // the offline brain didn't get it: ask the AI buddy, with totals only
    setMsgs([...before, { from: 'me', text }, { from: 'typing' }]);
    setThinking(true);
    const res = await askBuddy(turns([...before, { from: 'me', text }]), buddyContext(snap, pr, now));
    setThinking(false);
    setMsgs((m) => {
      const rest = m.filter((x) => x.from !== 'typing');
      return 'text' in res ? [...rest, { from: 'buddy', text: res.text }] : [...rest, { from: 'app', reply: local, note: NOTE[res.error] }];
    });
    if (voice) speak('text' in res ? res.text : NOTE[res.error], voice);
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
  useEffect(() => () => void stopSpeaking(), []);

  return (
    <div className="screen flex min-h-dvh flex-col">
      <Header title="Ask your money" back="/" />
      <div className="grid flex-1 content-start gap-3" aria-live="polite">
        {msgs.length === 0 && (
          <div className="grid gap-2 text-small text-ink-2">
            <p>Ask with an amount and the app answers from your locked money, right on your phone.</p>
            <p className="flex gap-2">
              <Sparkles size={16} className="mt-0.5 shrink-0 text-note" aria-hidden />
              <span>Anything else goes to Buddy, an AI. Ask in English or Hinglish, or tap the mic. Buddy sees your totals only, never your payments or names.</span>
            </p>
          </div>
        )}
        {msgs.map((m, i) =>
          m.from === 'me' ? (
            <p key={i} className="max-w-[80%] justify-self-end rounded-2xl rounded-br-md bg-note px-4 py-2.5 text-white">{m.text}</p>
          ) : m.from === 'typing' ? (
            <p key={i} className="buddy-typing justify-self-start rounded-2xl rounded-bl-md bg-card px-4 py-3" role="status">
              <span className="sr-only">Buddy is thinking</span>
              <i /><i /><i />
            </p>
          ) : m.from === 'buddy' ? (
            <div key={i} className="buddy-bubble grid max-w-[92%] gap-1.5 justify-self-start rounded-2xl rounded-bl-md p-4">
              <p className="flex items-center gap-1.5 text-micro font-bold text-note">
                <Sparkles size={14} aria-hidden /> Buddy
                {canSpeak() && (
                  <button className="ml-auto grid h-7 w-7 place-items-center rounded-full text-ink-2" onClick={() => speak(m.text, /[ऀ-ॿ]/.test(m.text) ? 'hi-IN' : 'en-IN')} aria-label="Read this aloud">
                    <Volume2 size={15} />
                  </button>
                )}
              </p>
              <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
            </div>
          ) : (
            <div key={i} className="grid max-w-[92%] gap-2 justify-self-start rounded-2xl rounded-bl-md bg-card p-4">
              {m.note && <p className="text-small text-ink-2">{m.note}</p>}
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
              disabled={thinking}
              onClick={(e) => {
                send(s);
                e.currentTarget.parentElement?.scrollTo({ left: 0, behavior: 'smooth' });
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex items-center gap-2">
          <VoiceLangSwitch />
          <input className="input min-w-0 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kitna bacha hai? Can I afford ₹800?" aria-label="Your question" maxLength={400} />
          <Mic label="Ask by voice" onInterim={setQ} onText={(t, lang) => send(t, lang)} onError={toast} />
          <button className="btn w-12 shrink-0 px-0" aria-label="Ask" disabled={thinking}><Send size={18} /></button>
        </form>
      </div>
    </div>
  );
}
