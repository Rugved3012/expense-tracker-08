// Fine security-print lines like the ones on a rupee note.
export function rosette(cx: number, cy: number, R: number, r: number, d: number, steps = 900) {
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
export function waves(w: number, h: number, n: number) {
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

