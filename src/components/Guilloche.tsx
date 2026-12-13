import { rosette, waves } from '../lib/guilloche';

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
