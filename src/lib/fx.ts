// Small moments of feedback: a coin dropping into the gullak, a wobble, a buzz.
// An effect can be queued on one screen and played by the gullak on the next.

export type Fx = 'coin' | 'rain' | 'wobble' | 'crack';

const EVENT = 'p08-fx';
let pending: Fx | null = null;

/** Play now if a gullak is on screen, otherwise when the next one appears. */
export function queueFx(fx: Fx) {
  pending = fx;
  window.dispatchEvent(new CustomEvent<Fx>(EVENT, { detail: fx }));
}

/** Takes the queued effect, if any. */
export function takeFx(): Fx | null {
  const f = pending;
  pending = null;
  return f;
}

export function onFx(fn: (fx: Fx) => void) {
  const h = (e: Event) => {
    pending = null;
    fn((e as CustomEvent<Fx>).detail);
  };
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A short buzz on phones that support it (Android). iPhones ignore it. */
export function buzz(pattern: number | number[]) {
  try {
    if (!reducedMotion()) navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}
