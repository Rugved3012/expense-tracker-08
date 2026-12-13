// Fine security-print lines like the ones on a rupee note.
function rosette(cx: number, cy: number, R: number, r: number, d: number, steps = 900) {
  const k = (R - r) / r;
  let p = '';
  const turns = r / gcd(R, r);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2 * turns;
    const x = cx + (R - r) * Math.cos(t) + d * Math.cos(k * t);
    const y = cy + (R - r) * Math.sin(t) - d * Math.sin(k * t);
    p += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return p;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
function waves(w: number, h: number, n: number) {
  const out: string[] = [];
  for (let j = 0; j < n; j++) {
    const y0 = (h / (n + 1)) * (j + 1);
    let p = '';
    for (let x = 0; x <= w; x += 4) {
      const y = y0 + Math.sin(x / 18 + j * 0.7) * 5 + Math.sin(x / 47 + j) * 3;
      p += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
    }
    out.push(p);
  }
  return out;
}

const W = 420;
const H = 250;
const ROSE = rosette(330, 118, 96, 31, 52);
const ROSE2 = rosette(330, 118, 70, 19, 34);
const WAVES = waves(W, H, 9);

export function Guilloche() {
  return (
    <svg className="guilloche" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="#6a4fcf" strokeWidth=".55">
        {WAVES.map((d, i) => (
          <path key={i} d={d} opacity={0.35} />
        ))}
        <path d={ROSE} opacity={0.55} />
        <path d={ROSE2} opacity={0.45} />
        <circle cx="330" cy="118" r="34" fill="#ffffff" fillOpacity=".28" stroke="none" />
      </g>
    </svg>
  );
}
