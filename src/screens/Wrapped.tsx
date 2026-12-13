import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Share2, X } from 'lucide-react';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { buildWrapped } from '../lib/wrapped';
import { CH, CW, cardAlt, cardsFor, drawCard, loadFonts } from '../lib/wrappedDraw';
import { reducedMotion } from '../lib/fx';
import { monthLabel } from '../lib/dates';
import { setKV } from '../lib/db';
import { SERIES } from '../lib/config';

const DWELL = 6500;
const ANIM = 1100;

/** Money Wrapped: the month as story cards. Tap right for next, left for back, hold to pause. */
export default function WrappedScreen() {
  const { month: param } = useParams();
  const { snap, month: current, now } = useData();
  const month = param && /^\d{4}-\d{2}$/.test(param) && param <= current ? param : current;
  const w = useMemo(() => buildWrapped(snap, month, now), [snap, month, now]);
  const cards = useMemo(() => cardsFor(w), [w]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const downAt = useRef(0);
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const kind = cards[Math.min(i, cards.length - 1)];
  const alt = cardAlt(kind, w);

  const close = () => (loc.key === 'default' ? nav('/report', { replace: true }) : nav(-1));
  const next = () => setI((k) => Math.min(cards.length - 1, k + 1));
  const prev = () => setI((k) => Math.max(0, k - 1));

  useEffect(() => {
    loadFonts().then(() => setReady(true));
    setKV(`wrapped-seen-${month}`, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [month]);

  // draw the card, animating it in
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !ready) return;
    if (reducedMotion()) {
      drawCard(ctx, kind, w, 1);
      return;
    }
    const start = performance.now();
    let raf = requestAnimationFrame(function step(ts) {
      const t = Math.min(1, (ts - start) / ANIM);
      drawCard(ctx, kind, w, t);
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [kind, w, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function share() {
    setPaused(true);
    try {
      const c = document.createElement('canvas');
      c.width = CW;
      c.height = CH;
      drawCard(c.getContext('2d')!, kind, w, 1);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
      if (!blob) throw new Error('Could not make the image.');
      const name = `project08-wrapped-${month}-${i + 1}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      const text = `${alt} ${SERIES.line}: ${SERIES.link}`;
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text });
          return;
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Image saved. Post it from your gallery.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setPaused(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d0a1c] text-white" role="dialog" aria-modal="true" aria-label={`${monthLabel(month)} wrapped`}>
      <div className="relative" style={{ width: 'min(100vw, calc((100dvh - 84px) * 9 / 16))', aspectRatio: '9 / 16' }}>
        <canvas ref={canvas} width={CW} height={CH} className="block h-full w-full sm:rounded-2xl" role="img" aria-label={alt} />
        <div className="absolute inset-x-2.5 top-2.5 flex gap-1" aria-hidden>
          {cards.map((c, k) => (
            <span key={c} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              {k < i && <span className="block h-full w-full bg-white" />}
              {k === i && reducedMotion() && <span className="block h-full w-full bg-white" />}
              {k === i && !reducedMotion() && (
                <span
                  key={`${i}-${ready}`}
                  className="wrapped-progress block h-full bg-white"
                  style={{ animationDuration: `${DWELL}ms`, animationPlayState: paused || !ready ? 'paused' : 'running' }}
                  onAnimationEnd={() => (i < cards.length - 1 ? next() : setPaused(true))}
                />
              )}
            </span>
          ))}
        </div>
        <div
          className="absolute inset-x-0 top-6 bottom-0 touch-none select-none"
          onPointerDown={() => {
            downAt.current = performance.now();
            setPaused(true);
          }}
          onPointerUp={(e) => {
            const held = performance.now() - downAt.current > 260;
            setPaused(false);
            if (held) return;
            const r = e.currentTarget.getBoundingClientRect();
            if (e.clientX - r.left < r.width * 0.3) prev();
            else next();
          }}
          onPointerCancel={() => setPaused(false)}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      <div className="flex h-[84px] w-full max-w-[460px] items-center justify-between gap-3 px-4 pb-[env(safe-area-inset-bottom)]">
        <button className="grid h-12 w-12 place-items-center rounded-full bg-white/12" onClick={close} aria-label="Close wrapped">
          <X size={22} />
        </button>
        <p className="text-small text-white/70" aria-live="polite">
          {i + 1} of {cards.length}
        </p>
        <button className="flex h-12 items-center gap-2 rounded-full bg-white px-5 font-semibold text-ink" onClick={share}>
          <Share2 size={18} /> Share
        </button>
      </div>
    </div>
  );
}
