// Draws Money Wrapped story cards on a 1080×1920 canvas: the same drawing is shown
// on screen (animated with t from 0 to 1) and saved as the image you share.
import { CAT } from './categories';
import { APP_NAME, SERIES } from './config';
import { addMonths, fromISO, monthLabel, monthName } from './dates';
import { rupees } from './money';
import { BODY, BOTTOM, TOP, band } from './gullakShape';
import { rosette, waves } from './guilloche';
import { CATEGORIES } from './categories';
import type { Wrapped } from './wrapped';

export const CW = 1080;
export const CH = 1920;
export type CardKind = 'intro' | 'signature' | 'top' | 'cats' | 'personality' | 'streak' | 'gullak' | 'outro';

const FAMILY = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const INK = '#2a1f5c';
const NOTE = '#5b3fc4';
const CREAM = '#f6e7cf';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const back = (t: number) => {
  const c = 1.7;
  const x = clamp01(t) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};
/** progress of a part that plays between a and b of the card's timeline */
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string; fontStretch?: string };

export async function loadFonts() {
  try {
    await Promise.all([
      document.fonts.load(`800 100px ${FAMILY}`),
      document.fonts.load(`500 40px ${FAMILY}`),
      document.fonts.load(`condensed 800 100px ${FAMILY}`),
    ]);
  } catch {
    /* draw with the fallback font */
  }
}

function font(ctx: Ctx, size: number, weight = 700, condensed = false) {
  ctx.font = `${weight} ${size}px ${FAMILY}`;
  if ('fontStretch' in ctx) ctx.fontStretch = condensed ? 'condensed' : 'normal';
  if ('letterSpacing' in ctx) ctx.letterSpacing = condensed ? `${-size * 0.02}px` : '0px';
}

function lines(ctx: Ctx, text: string, maxW: number) {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Draws wrapped text and returns the y below it. */
function para(ctx: Ctx, text: string, x: number, y: number, maxW: number, lh: number) {
  const ls = lines(ctx, text, maxW);
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + (ls.length - 1) * lh;
}

/** Fades and lifts text in as its part of the timeline plays. */
function enter(ctx: Ctx, p: number, draw: (dy: number) => void) {
  const e = ease(p);
  ctx.save();
  ctx.globalAlpha *= e;
  draw((1 - e) * 50);
  ctx.restore();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), h, Math.min(r, h / 2, Math.max(0, w) / 2));
}

function frame(ctx: Ctx, w: Wrapped, ink: string) {
  ctx.save();
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.8;
  ctx.textAlign = 'left';
  font(ctx, 34, 700);
  ctx.fillText(`${APP_NAME} Wrapped`, 80, 140);
  ctx.textAlign = 'right';
  font(ctx, 34, 700, true);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText(SERIES.number, 1000, 140);
  font(ctx, 30, 600);
  ctx.globalAlpha = 0.7;
  ctx.textAlign = 'left';
  ctx.fillText(SERIES.link.replace(/^https?:\/\//, ''), 80, 1840);
  ctx.textAlign = 'right';
  ctx.fillText(monthLabel(w.month), 1000, 1840);
  ctx.restore();
}

function lavender(ctx: Ctx) {
  const g = ctx.createLinearGradient(0, 0, CW, CH);
  g.addColorStop(0, '#dcd2fb');
  g.addColorStop(0.55, '#bba9f3');
  g.addColorStop(1, '#a28be9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CW, CH);
  ctx.save();
  ctx.strokeStyle = '#6a4fcf';
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.12;
  for (const d of waves(CW, CH, 26)) ctx.stroke(new Path2D(d));
  ctx.globalAlpha = 0.28;
  ctx.stroke(new Path2D(rosette(820, 560, 420, 135, 230, 1800)));
  ctx.globalAlpha = 0.2;
  ctx.stroke(new Path2D(rosette(820, 560, 300, 75, 150, 1500)));
  ctx.restore();
}

function solid(ctx: Ctx, top: string, bottom: string) {
  const g = ctx.createLinearGradient(0, 0, 0, CH);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CW, CH);
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
  return `rgb(${c.join(',')})`;
}

export function cardsFor(w: Wrapped): CardKind[] {
  const out: CardKind[] = ['intro'];
  if (w.signature) out.push('signature');
  if (w.top.length) out.push('top');
  if (w.cats.length) out.push('cats');
  out.push('personality');
  if (w.streak.days.some((d) => d !== 'none')) out.push('streak');
  if (w.locked) out.push('gullak');
  out.push('outro');
  return out;
}

const pctOf = (v: number) => `${Math.round(v * 100)}%`;

/** What the card says, for screen readers and the share text. */
export function cardAlt(kind: CardKind, w: Wrapped): string {
  const m = monthName(w.month, true);
  switch (kind) {
    case 'intro':
      return `${m}${w.partial ? ' so far' : ''}: you spent ${rupees(w.spent)} across ${w.count} payments${w.kept ? ` and kept ${rupees(w.kept)} aside` : ''}.`;
    case 'signature':
      return w.signature!.kind === 'chai'
        ? `${w.signature!.count} chai breaks, ${rupees(w.signature!.amount)} in all, mostly at ${w.signature!.name}.`
        : `${w.signature!.count} visits to ${w.signature!.name}, ${rupees(w.signature!.amount)} in all.`;
    case 'top':
      return `Your top place was ${w.top[0].name}: ${rupees(w.top[0].amount)} across ${w.top[0].visits} visits.`;
    case 'cats':
      return `Where it went: ${w.cats.map((c) => `${CAT[c.id].name} ${pctOf(c.share)}`).join(', ')}.`;
    case 'personality':
      return `Your money personality: ${w.personality.title}. ${w.personality.line}`;
    case 'streak':
      return `Your best streak was ${w.streak.best} days in a row inside your daily limit. ${w.streak.inside} days inside, ${w.streak.over} over, ${w.streak.noSpend} with no spending.`;
    case 'gullak':
      return `${rupees(w.kept)} went into your gullak. Emergency fund: ${rupees(w.emergency)}.`;
    case 'outro':
      return w.partial ? `${w.daysLeft} days to go in ${m}.` : `${monthName(addMonths(w.month, 1), true)} starts fresh.`;
  }
}

export function drawCard(ctx: Ctx, kind: CardKind, w: Wrapped, t: number) {
  ctx.save();
  ctx.clearRect(0, 0, CW, CH);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  DRAW[kind](ctx, w, t);
  ctx.restore();
}

const DRAW: Record<CardKind, (ctx: Ctx, w: Wrapped, t: number) => void> = {
  intro(ctx, w, t) {
    lavender(ctx);
    frame(ctx, w, INK);
    ctx.fillStyle = INK;
    enter(ctx, seg(t, 0, 0.45), (dy) => {
      font(ctx, 190, 800, true);
      ctx.fillText(monthName(w.month, true), 80, 560 + dy);
      ctx.fillStyle = NOTE;
      ctx.fillText(w.partial ? 'so far.' : 'wrapped.', 80, 740 + dy);
    });
    ctx.fillStyle = INK;
    enter(ctx, seg(t, 0.2, 0.6), (dy) => {
      font(ctx, 46, 600);
      ctx.fillText('You spent', 80, 1060 + dy);
      font(ctx, 180, 800, true);
      ctx.fillText(rupees(w.spent * ease(seg(t, 0.2, 0.95))), 80, 1220 + dy);
      font(ctx, 44, 500);
      ctx.fillText(`across ${w.count} payments`, 80, 1290 + dy);
    });
    if (w.kept > 0) {
      enter(ctx, seg(t, 0.45, 0.85), (dy) => {
        font(ctx, 46, 600);
        ctx.fillText('and kept aside', 80, 1470 + dy);
        ctx.fillStyle = NOTE;
        font(ctx, 120, 800, true);
        ctx.fillText(rupees(w.kept * ease(seg(t, 0.45, 1))), 80, 1590 + dy);
        ctx.fillStyle = INK;
        font(ctx, 42, 500);
        ctx.fillText('into your emergency fund and goal jars', 80, 1655 + dy);
      });
    }
  },

  signature(ctx, w, t) {
    const s = w.signature!;
    const chai = s.kind === 'chai';
    if (chai) solid(ctx, '#4a2412', '#2b1209');
    else solid(ctx, '#13A08C', '#0b6156');
    const fg = chai ? CREAM : '#ffffff';
    const accent = chai ? '#f2b631' : '#ffffff';
    frame(ctx, w, fg);
    ctx.fillStyle = fg;
    enter(ctx, seg(t, 0, 0.4), (dy) => {
      font(ctx, 52, 600);
      ctx.fillText(chai ? 'Your signature move' : 'Your regular', 80, 400 + dy);
    });
    ctx.fillStyle = accent;
    font(ctx, 340, 800, true);
    ctx.fillText(String(Math.round(s.count * ease(seg(t, 0.05, 0.8)))), 64, 700);
    ctx.fillStyle = fg;
    enter(ctx, seg(t, 0.15, 0.55), (dy) => {
      font(ctx, chai ? 120 : 96, 800, true);
      const y = para(ctx, chai ? 'chai breaks' : `visits to ${s.name}`, 80, 830 + dy, 920, 104);
      font(ctx, 46, 500);
      ctx.globalAlpha *= 0.85;
      para(ctx, chai ? `${rupees(s.amount)} in all, mostly at ${s.name}.` : `${rupees(s.amount)} in all.`, 80, y + 80, 920, 62);
    });
    // one mark per visit
    const shown = Math.min(s.count, 60);
    const visible = shown * ease(seg(t, 0.25, 0.95));
    // fewer visits get bigger marks, so the card never looks empty
    const cols = shown <= 8 ? 4 : shown <= 24 ? 6 : 10;
    const cell = 840 / cols;
    const k = cell / 84;
    const x0 = (CW - cols * cell) / 2;
    const y0 = 1100;
    for (let i = 0; i < shown; i++) {
      const a = clamp01(visible - i);
      if (a <= 0) break;
      const x = x0 + (i % cols) * cell;
      const y = y0 + Math.floor(i / cols) * cell;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;
      if (chai) {
        ctx.translate(x, y);
        ctx.scale(k, k);
        roundRect(ctx, 14, 22, 44, 46, 10);
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(60, 44, 11, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x + cell / 2, y + cell / 2, 26 * k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (s.count > 60) {
      ctx.fillStyle = fg;
      font(ctx, 40, 600);
      ctx.fillText(`and ${s.count - 60} more`, x0, y0 + 6 * cell + 50);
    }
  },

  top(ctx, w, t) {
    solid(ctx, '#d9488f', '#8f1f55');
    frame(ctx, w, '#ffffff');
    ctx.fillStyle = '#ffffff';
    const first = w.top[0];
    let y = 0;
    enter(ctx, seg(t, 0, 0.45), (dy) => {
      font(ctx, 52, 600);
      ctx.fillText('Your top place', 80, 400 + dy);
      font(ctx, 160, 800, true);
      y = para(ctx, first.name, 80, 580 + dy, 920, 150);
      font(ctx, 54, 600);
      ctx.fillText(`${rupees(first.amount)} across ${first.visits} ${first.visits === 1 ? 'visit' : 'visits'}`, 80, y + 100);
    });
    const rest = w.top.slice(1);
    const max = first.amount;
    rest.forEach((p, i) => {
      const ry = 1080 + i * 160;
      const k = seg(t, 0.3 + i * 0.1, 0.75 + i * 0.07);
      enter(ctx, k, (dy) => {
        font(ctx, 46, 600);
        ctx.fillText(`${i + 2}. ${p.name}`, 80, ry + dy);
        ctx.textAlign = 'right';
        font(ctx, 46, 700);
        ctx.fillText(rupees(p.amount), 1000, ry + dy);
        ctx.textAlign = 'left';
      });
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      roundRect(ctx, 80, ry + 30, 920, 22, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      roundRect(ctx, 80, ry + 30, (920 * p.amount * ease(k)) / max, 22, 11);
      ctx.fill();
      ctx.restore();
    });
  },

  cats(ctx, w, t) {
    solid(ctx, '#f7f5fc', '#ebe6fd');
    frame(ctx, w, INK);
    ctx.fillStyle = INK;
    const top = w.cats[0];
    enter(ctx, seg(t, 0, 0.4), (dy) => {
      font(ctx, 150, 800, true);
      ctx.fillText('Where it went', 80, 400 + dy);
      font(ctx, 54, 600);
      ctx.fillStyle = NOTE;
      ctx.fillText(`${CAT[top.id].name} took ${pctOf(top.share)}`, 80, 490 + dy);
    });
    const rows = w.cats.slice(0, 8);
    const max = top.share;
    rows.forEach((c, i) => {
      const ry = 660 + i * 136;
      const k = seg(t, 0.15 + i * 0.06, 0.6 + i * 0.05);
      ctx.fillStyle = INK;
      enter(ctx, k, (dy) => {
        font(ctx, 44, 600);
        ctx.fillText(`${CAT[c.id].emoji}  ${CAT[c.id].name}`, 80, ry + dy);
        ctx.textAlign = 'right';
        font(ctx, 44, 700);
        ctx.fillText(`${rupees(c.amount)}  ${pctOf(c.share)}`, 1000, ry + dy);
        ctx.textAlign = 'left';
      });
      ctx.fillStyle = CAT[c.id].color;
      roundRect(ctx, 80, ry + 24, (920 * c.share * ease(k)) / max, 40, 10);
      ctx.fill();
    });
    ctx.fillStyle = '#5e5873';
    font(ctx, 40, 500);
    ctx.fillText(`${w.count} payments in all`, 80, 1760);
  },

  personality(ctx, w, t) {
    const p = w.personality;
    solid(ctx, p.color, shade(p.color, 0.55));
    frame(ctx, w, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    enter(ctx, seg(t, 0, 0.35), (dy) => {
      font(ctx, 52, 600);
      ctx.fillText('Your money personality', CW / 2, 420 + dy);
    });
    const pop = back(seg(t, 0.1, 0.6));
    ctx.save();
    ctx.translate(CW / 2, 760);
    ctx.scale(Math.max(0.01, pop), Math.max(0.01, pop));
    ctx.font = `300px ${FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(p.emoji, 0, 0);
    ctx.restore();
    enter(ctx, seg(t, 0.35, 0.75), (dy) => {
      font(ctx, 140, 800, true);
      const y = para(ctx, p.title, CW / 2, 1130 + dy, 920, 136);
      font(ctx, 52, 500);
      ctx.globalAlpha *= 0.92;
      para(ctx, p.line, CW / 2, y + 110, 860, 72);
    });
  },

  streak(ctx, w, t) {
    solid(ctx, '#2b2350', '#15112b');
    frame(ctx, w, '#ffffff');
    ctx.fillStyle = '#ffffff';
    enter(ctx, seg(t, 0, 0.35), (dy) => {
      font(ctx, 52, 600);
      ctx.fillText('Your best streak', 80, 380 + dy);
    });
    font(ctx, 300, 800, true);
    ctx.fillStyle = '#ffcf5a';
    const n = String(Math.round(w.streak.best * ease(seg(t, 0.05, 0.7))));
    ctx.fillText(n, 64, 640);
    const nw = ctx.measureText(n).width;
    ctx.fillStyle = '#ffffff';
    font(ctx, 110, 800, true);
    ctx.fillText(w.streak.best === 1 ? 'day' : 'days', 64 + nw + 30, 640);
    font(ctx, 48, 500);
    ctx.globalAlpha = 0.85;
    ctx.fillText('in a row inside your daily limit', 80, 730);
    ctx.globalAlpha = 1;

    const first = (fromISO(`${w.month}-01`).getDay() + 6) % 7;
    const cell = 100;
    const gap = 14;
    const x0 = (CW - (7 * cell + 6 * gap)) / 2;
    const y0 = 900;
    font(ctx, 32, 600);
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.6;
    'MTWTFSS'.split('').forEach((d, i) => ctx.fillText(d, x0 + i * (cell + gap) + cell / 2, y0 - 24));
    ctx.globalAlpha = 1;
    const COL = { in: '#3ccf8e', over: '#ff8a6b', none: 'rgba(255,255,255,.1)' };
    w.streak.days.forEach((s, i) => {
      const pos = first + i;
      const x = x0 + (pos % 7) * (cell + gap);
      const y = y0 + Math.floor(pos / 7) * (cell + gap);
      const a = seg(t, 0.15 + (i / w.streak.days.length) * 0.6, 0.25 + (i / w.streak.days.length) * 0.6);
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.75 * a;
      ctx.fillStyle = COL[s];
      roundRect(ctx, x, y, cell, cell, 22);
      ctx.fill();
      ctx.fillStyle = s === 'none' ? 'rgba(255,255,255,.45)' : '#15112b';
      font(ctx, 34, 700);
      ctx.fillText(String(i + 1), x + cell / 2, y + cell / 2 + 12);
      ctx.restore();
    });
    ctx.textAlign = 'left';
    const ly = 1690;
    font(ctx, 38, 600);
    [
      [COL.in, `${w.streak.inside} inside`],
      [COL.over, `${w.streak.over} over`],
    ].forEach(([c, label], i) => {
      const x = 80 + i * 330;
      ctx.fillStyle = c;
      roundRect(ctx, x, ly - 30, 34, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, x + 50, ly);
    });
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(`${w.streak.noSpend} no-spend ${w.streak.noSpend === 1 ? 'day' : 'days'}`, 1000, ly);
  },

  gullak(ctx, w, t) {
    solid(ctx, '#5a220d', '#2e0f04');
    frame(ctx, w, CREAM);
    ctx.fillStyle = CREAM;
    enter(ctx, seg(t, 0, 0.35), (dy) => {
      font(ctx, 52, 600);
      ctx.fillText('Into your gullak', 80, 380 + dy);
    });
    font(ctx, 190, 800, true);
    ctx.fillStyle = '#f6c142';
    ctx.fillText(rupees(w.kept * ease(seg(t, 0.05, 0.8))), 72, 560);
    drawGullak(ctx, 200, 610, 3.4, Math.min(1, w.locked ? w.kept / w.locked : 0) * ease(seg(t, 0.15, 0.9)));
    ctx.fillStyle = CREAM;
    font(ctx, 50, 600);
    ctx.fillText(`Emergency fund: ${rupees(w.emergency)}`, 80, 1380);
    w.goals.slice(0, 3).forEach((g, i) => {
      const y = 1490 + i * 110;
      font(ctx, 44, 600);
      ctx.fillStyle = CREAM;
      ctx.fillText(`${g.emoji}  ${g.name}`, 80, y);
      ctx.textAlign = 'right';
      ctx.fillText(pctOf(g.pct), 1000, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(246,231,207,.18)';
      roundRect(ctx, 80, y + 22, 920, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#f6c142';
      roundRect(ctx, 80, y + 22, 920 * g.pct * ease(seg(t, 0.3 + i * 0.1, 0.9)), 18, 9);
      ctx.fill();
    });
  },

  outro(ctx, w, t) {
    lavender(ctx);
    frame(ctx, w, INK);
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = NOTE;
    ctx.textAlign = 'center';
    font(ctx, 330, 800, true);
    ctx.fillText(SERIES.number, CW / 2, 1560);
    ctx.restore();
    ctx.fillStyle = INK;
    enter(ctx, seg(t, 0, 0.5), (dy) => {
      font(ctx, 170, 800, true);
      const y = para(ctx, w.partial ? `${w.daysLeft} days to go.` : `${monthName(addMonths(w.month, 1), true)} starts fresh.`, 80, 620 + dy, 920, 165);
      font(ctx, 56, 600);
      ctx.fillStyle = NOTE;
      para(ctx, w.partial ? 'Spend what’s safe each day and the gullak keeps filling.' : 'Lock it. Spend what’s safe. Repeat.', 80, y + 130, 900, 74);
    });
  },
};

/** The gullak again, drawn with the same outline as on screen. */
function drawGullak(ctx: Ctx, x: number, y: number, s: number, fill: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(100, 187, 62, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = new Path2D(BODY);
  const clay = ctx.createRadialGradient(72, 70, 4, 90, 100, 120);
  clay.addColorStop(0, '#e7956a');
  clay.addColorStop(0.45, '#c4673a');
  clay.addColorStop(1, '#8a3a19');
  ctx.fillStyle = clay;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  const level = BOTTOM - fill * (BOTTOM - TOP);
  const gold = ctx.createLinearGradient(0, level, 0, 200);
  gold.addColorStop(0, '#ffe08a');
  gold.addColorStop(0.5, '#f2b631');
  gold.addColorStop(1, '#c98612');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(0, level);
  for (let i = 0; i <= 8; i++) ctx.quadraticCurveTo(i * 25 + 12.5, level - (i % 2 ? -3 : 3), i * 25 + 25, level);
  ctx.lineTo(200, 200);
  ctx.lineTo(0, 200);
  ctx.fill();
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 15;
  ctx.globalAlpha = 0.93;
  ctx.stroke(new Path2D('M 10 104 Q 100 128 190 104'));
  ctx.globalAlpha = 1;
  CATEGORIES.forEach((c, i) => {
    const [px, py] = band((i + 1) / (CATEGORIES.length + 1));
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,255,.17)';
  ctx.beginPath();
  ctx.ellipse(58, 84, 16, 30, (-28 * Math.PI) / 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#a9481f';
  ctx.fill(new Path2D('M 82 47 L 85 32 L 115 32 L 118 47 Z'));
  ctx.fillStyle = clay;
  ctx.fill(new Path2D('M 84 33 Q 100 15 116 33 Z'));
  ctx.fillStyle = '#b85a2c';
  ctx.beginPath();
  ctx.arc(100, 17, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(140, 62);
  ctx.rotate((16 * Math.PI) / 180);
  ctx.fillStyle = '#3a1406';
  roundRect(ctx, -13, -3, 26, 5.5, 2.75);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}
