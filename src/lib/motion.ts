import { useEffect, useRef, useState, type RefObject } from 'react';
import { reducedMotion } from './fx';

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iPhones only send tilt after the person allows it, and only from a tap. */
export async function askForTilt() {
  const D = (window as unknown as { DeviceOrientationEvent?: OrientationPermission }).DeviceOrientationEvent;
  if (typeof D?.requestPermission === 'function') {
    try {
      await D.requestPermission();
    } catch {
      /* the person said no, or this wasn't a tap */
    }
  }
}

/**
 * Sets --tx and --ty (-1..1) on the element from the phone's tilt, or from the pointer on a computer.
 * The resting angle slowly becomes the new "flat", so holding the phone still settles the card.
 */
export function useTilt(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let base: { b: number; g: number } | null = null;
    const apply = () => {
      raf = 0;
      el.style.setProperty('--tx', tx.toFixed(3));
      el.style.setProperty('--ty', ty.toFixed(3));
    };
    const set = (x: number, y: number) => {
      tx = clamp(x);
      ty = clamp(y);
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      if (!base) base = { b: e.beta, g: e.gamma };
      base.b += (e.beta - base.b) * 0.015;
      base.g += (e.gamma - base.g) * 0.015;
      set((e.gamma - base.g) / 18, (e.beta - base.b) / 18);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const onLeave = () => set(0, 0);
    window.addEventListener('deviceorientation', onTilt);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('deviceorientation', onTilt);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref]);
}

/** Counts up to the value the first time it is shown, then follows it. */
export function useCountUp(value: number, ms = 750) {
  const first = useRef(true);
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    if (!first.current || reducedMotion()) {
      setShown(value);
      return;
    }
    first.current = false;
    const start = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const k = Math.min(1, (t - start) / ms);
      setShown(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}
