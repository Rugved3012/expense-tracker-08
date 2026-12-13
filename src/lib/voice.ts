// Voice in and out with the browser's own speech engines (Chrome on Android, Safari on iPhone).
// Nothing is recorded by the app; the browser's speech service turns speech into text.

export type VoiceLang = 'en-IN' | 'hi-IN';

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const Ctor = (): RecognitionCtor | undefined =>
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

export const canListen = () => !!Ctor();
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const KEY = 'p08-voice-lang';
export const getVoiceLang = (): VoiceLang => (typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'hi-IN' ? 'hi-IN' : 'en-IN');
export const setVoiceLang = (l: VoiceLang) => localStorage.setItem(KEY, l);

export interface ListenHandlers {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (reason: 'denied' | 'nothing' | 'failed') => void;
  onEnd?: () => void;
}

/** Listens for one phrase. Returns a function that stops listening. */
export function listen(lang: VoiceLang, h: ListenHandlers): () => void {
  const C = Ctor();
  if (!C) {
    h.onError?.('failed');
    h.onEnd?.();
    return () => {};
  }
  const rec = new C();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let final = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) final += r[0].transcript;
      else interim += r[0].transcript;
    }
    if (interim) h.onInterim?.((final + interim).trim());
  };
  rec.onerror = (e) => h.onError?.(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'nothing' : 'failed');
  rec.onend = () => {
    if (final.trim()) h.onFinal(final.trim());
    h.onEnd?.();
  };
  rec.start();
  return () => rec.stop();
}

/** Reads text aloud in the chosen language. */
export function speak(text: string, lang: VoiceLang) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/₹/g, ' rupees ').replace(/•/g, ''));
  u.lang = lang;
  const voice = synth.getVoices().find((v) => v.lang === lang) ?? synth.getVoices().find((v) => v.lang.startsWith(lang.slice(0, 2)));
  if (voice) u.voice = voice;
  u.rate = 1.02;
  synth.speak(u);
}

export const stopSpeaking = () => canSpeak() && window.speechSynthesis.cancel();
