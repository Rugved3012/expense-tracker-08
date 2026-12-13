import { useEffect, useRef, useState } from 'react';
import { Mic as MicIcon, Square } from 'lucide-react';
import { canListen, getVoiceLang, listen, setVoiceLang, type VoiceLang } from '../lib/voice';
import { buzz } from '../lib/fx';

/** A mic button that listens for one phrase. Hidden where the browser has no speech recognition. */
export function Mic({
  onText,
  onInterim,
  onError,
  label,
  className = '',
}: {
  onText: (text: string, lang: VoiceLang) => void;
  onInterim?: (text: string) => void;
  onError?: (message: string) => void;
  label: string;
  className?: string;
}) {
  const [on, setOn] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  if (!canListen()) return null;

  const start = () => {
    if (on) {
      stop.current?.();
      return;
    }
    const lang = getVoiceLang();
    buzz(10);
    setOn(true);
    stop.current = listen(lang, {
      onInterim,
      onFinal: (t) => onText(t, lang),
      onError: (r) =>
        onError?.(
          r === 'denied'
            ? 'Allow the microphone for this site in your browser settings, then try again.'
            : r === 'nothing'
              ? 'Didn’t catch that. Tap the mic and speak after the buzz.'
              : 'Voice didn’t work this time. Type it instead.',
        ),
      onEnd: () => {
        setOn(false);
        stop.current = null;
      },
    });
  };

  return (
    <button
      type="button"
      onClick={start}
      className={`mic ${on ? 'on' : ''} ${className}`}
      aria-label={on ? 'Stop listening' : label}
      aria-pressed={on}
    >
      {on ? <Square size={16} fill="currentColor" aria-hidden /> : <MicIcon size={19} aria-hidden />}
    </button>
  );
}

/** EN / हिं switch for what language the mic listens for. */
export function VoiceLangSwitch() {
  const [lang, setLang] = useState<VoiceLang>(getVoiceLang);
  if (!canListen()) return null;
  const next: VoiceLang = lang === 'en-IN' ? 'hi-IN' : 'en-IN';
  return (
    <button
      type="button"
      className="chip shrink-0"
      onClick={() => {
        setVoiceLang(next);
        setLang(next);
      }}
      aria-label={`Voice language: ${lang === 'en-IN' ? 'English' : 'Hindi'}. Switch to ${next === 'en-IN' ? 'English' : 'Hindi'}`}
    >
      {lang === 'en-IN' ? 'EN' : 'हिं'}
    </button>
  );
}
