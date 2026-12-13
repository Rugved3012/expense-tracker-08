import { useEffect, useId, useState } from 'react';
import { CATEGORIES } from '../lib/categories';
import { onFx, takeFx, type Fx } from '../lib/fx';

// A terracotta gullak (clay money pot). The gold level shows how full it is.
// Effects: a coin drops in, coins rain in, it wobbles, or it cracks open and spills.

const BODY = 'M 80 46 C 42 52, 16 82, 16 116 C 16 154, 54 180, 100 180 C 146 180, 184 154, 184 116 C 184 82, 158 52, 120 46 Z';
const CRACK = '100,46 92,70 106,92 94,118 108,142 98,180';
const LEFT = `0,0 100,0 ${CRACK} 98,200 0,200`;
const RIGHT = `100,0 200,0 200,200 98,200 ${CRACK.split(' ').reverse().join(' ')}`;
const TOP = 52;
const BOTTOM = 180;

// points along the painted band (a quadratic curve), one dot per category colour
const band = (t: number, dy = 0) => {
  const [x0, y0, x1, y1, x2, y2] = [10, 104 + dy, 100, 128 + dy, 190, 104 + dy];
  const u = 1 - t;
  return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
};
const DOTS = CATEGORIES.map((c, i) => ({ c: c.color, p: band((i + 1) / (CATEGORIES.length + 1)) }));
const SCALLOPS = Array.from({ length: 21 }, (_, i) => band((i + 0.5) / 21, -15));

const DURATION: Record<Fx, number> = { coin: 1000, rain: 1600, wobble: 1100, crack: 2300 };

export function Gullak({ fill, size = 120, label, listen = true }: { fill: number; size?: number; label: string; listen?: boolean }) {
  const raw = useId();
  const id = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  const [fx, setFx] = useState<{ kind: Fx; n: number } | null>(null);

  useEffect(() => {
    if (!listen) return;
    const play = (kind: Fx) => setFx((f) => ({ kind, n: (f?.n ?? 0) + 1 }));
    const queued = takeFx();
    // give the screen a moment to settle before the coin lands
    const t = queued ? window.setTimeout(() => play(queued), 350) : undefined;
    const off = onFx(play);
    return () => {
      off();
      if (t) window.clearTimeout(t);
    };
  }, [listen]);

  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(() => setFx(null), DURATION[fx.kind]);
    return () => window.clearTimeout(t);
  }, [fx]);

  const level = BOTTOM - Math.max(0, Math.min(1, fill)) * (BOTTOM - TOP);
  const wave = `M -50 ${level} ${Array.from({ length: 7 }, () => 'q 12.5 -4 25 0 t 25 0').join(' ')} V 200 H -50 Z`;
  const cracking = fx?.kind === 'crack';

  const art = (
    <>
      <path d={BODY} fill={`url(#${id}-clay)`} />
      <g clipPath={`url(#${id}-body)`}>
        <path className="g-wave" d={wave} fill={`url(#${id}-gold)`} opacity=".95" />
        <path className="g-wave" d={wave} fill={`url(#${id}-coins)`} />
        <path d="M 10 104 Q 100 128 190 104" stroke="#f6e7cf" strokeWidth="15" fill="none" opacity=".93" />
        <path d="M 10 96 Q 100 120 190 96" stroke="#5a220d" strokeWidth="1.6" fill="none" opacity=".7" />
        <path d="M 10 112 Q 100 136 190 112" stroke="#5a220d" strokeWidth="1.6" fill="none" opacity=".7" />
        {DOTS.map((d, i) => <circle key={i} cx={d.p[0]} cy={d.p[1]} r="3.4" fill={d.c} />)}
        {SCALLOPS.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="1.5" fill="#f6e7cf" opacity=".8" />)}
        <ellipse cx="58" cy="84" rx="16" ry="30" transform="rotate(-28 58 84)" fill="#fff" opacity=".17" />
      </g>
      <path d="M 82 47 L 85 32 L 115 32 L 118 47 Z" fill="#a9481f" />
      <path d="M 84 33 Q 100 15 116 33 Z" fill={`url(#${id}-clay)`} />
      <circle cx="100" cy="17" r="6" fill="#b85a2c" />
      <circle cx="98" cy="15" r="2" fill="#fff" opacity=".25" />
      <g transform="rotate(16 140 62)">
        <rect x="127" y="59" width="26" height="5.5" rx="2.75" fill="#3a1406" />
        <path d="M 129 66 H 151" stroke="#fff" strokeOpacity=".22" strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </>
  );

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={`gullak ${fx ? `fx-${fx.kind}` : ''}`}
      key={fx ? `${fx.kind}${fx.n}` : 'still'}
      role="img"
      aria-label={label}
    >
      <defs>
        <radialGradient id={`${id}-clay`} cx="36%" cy="30%" r="75%">
          <stop offset="0" stopColor="#e7956a" />
          <stop offset=".45" stopColor="#c4673a" />
          <stop offset="1" stopColor="#8a3a19" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset=".5" stopColor="#f2b631" />
          <stop offset="1" stopColor="#c98612" />
        </linearGradient>
        <pattern id={`${id}-coins`} width="22" height="13" patternUnits="userSpaceOnUse">
          <ellipse cx="11" cy="6.5" rx="7" ry="4.2" fill="none" stroke="#a86a08" strokeWidth="1.1" opacity=".45" />
        </pattern>
        <clipPath id={`${id}-body`}>
          <path d={BODY} />
        </clipPath>
        <clipPath id={`${id}-left`}>
          <polygon points={LEFT} />
        </clipPath>
        <clipPath id={`${id}-right`}>
          <polygon points={RIGHT} />
        </clipPath>
      </defs>

      <ellipse cx="100" cy="187" rx="62" ry="7" fill="#3c1405" opacity=".16" />

      {cracking ? (
        <>
          <g className="g-half g-half-l" clipPath={`url(#${id}-left)`}>{art}</g>
          <g className="g-half g-half-r" clipPath={`url(#${id}-right)`}>{art}</g>
          {[-34, -16, 2, 18, 36].map((dx, i) => (
            <g key={i} className="g-spill" style={{ ['--dx' as string]: `${dx}px`, animationDelay: `${0.3 + i * 0.07}s` }}>
              <circle cx="100" cy="128" r="7" fill="#f2b631" stroke="#a86a08" strokeWidth="1.2" />
            </g>
          ))}
        </>
      ) : (
        <g className="g-pot">{art}</g>
      )}

      {[0, 1, 2].map((i) => (
        <g key={i} className={`g-coin c${i}`}>
          <circle cx="140" cy="50" r="10" fill="#f6c142" stroke="#a86a08" strokeWidth="1.5" />
          <text x="140" y="54.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#8a5300">₹</text>
        </g>
      ))}
    </svg>
  );
}
