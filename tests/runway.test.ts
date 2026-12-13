import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { runway } from '../src/lib/runway';
import { AppDB, readSnapshot } from '../src/lib/db';
import { lockMonth } from '../src/lib/actions';
import { ask } from '../src/lib/chat';
import type { MonthStatus } from '../src/lib/budget';
import type { Prediction } from '../src/lib/predict';

const NOW = '2026-12-13'; // 19 days left in December, today included
const status = (over: Partial<MonthStatus> = {}) => ({ month: '2026-12', free: 1900, spentToday: 0, daysLeft: 19, pace: 120, ...over }) as MonthStatus;
const pred = (projectedLeft: number, st = status()) => ({ projectedLeft, status: st }) as Prediction;

describe('what-if runway', () => {
  it('spreads a purchase made today over every day left', () => {
    const r = runway(status(), pred(500), NOW, 380, 0);
    expect(r.base).toBe(100);
    expect(r.after).toBe(80);
    expect(r.days).toHaveLength(19);
    expect(r.days[0]).toEqual({ date: NOW, limit: 80, kind: 'buy' });
    expect(r.days[18]).toEqual({ date: '2026-12-31', limit: 80, kind: 'after' });
    expect(r.projectedLeft).toBe(120);
    expect(r.verdict).toBe('fits');
    expect(r.runOut).toBeNull();
  });

  it('keeps earlier days at today’s limit when you buy later', () => {
    const r = runway(status(), pred(500), NOW, 380, 10);
    expect(r.days.slice(0, 10).every((d) => d.kind === 'before' && d.limit === 100)).toBe(true);
    expect(r.atBuy).toBe(900);
    expect(r.days[10]).toMatchObject({ date: '2026-12-23', kind: 'buy', limit: 57 });
    expect(r.days[18]).toMatchObject({ kind: 'after', limit: 57 });
    // saving from today instead keeps every day level
    expect(r.spread).toBe(80);
    expect(r.cutPerDay).toBe(20);
  });

  it('counts money spent today as part of today', () => {
    const a = runway(status(), pred(500), NOW, 380, 4);
    const b = runway(status({ free: 1850, spentToday: 50 }), pred(500), NOW, 380, 4);
    expect(b.days).toEqual(a.days);
  });

  it('says no when the money is gone by the purchase day', () => {
    const r = runway(status(), pred(500), NOW, 1000, 15);
    expect(r.verdict).toBe('no');
    expect(r.atBuy).toBe(400);
    expect(r.days[15]).toMatchObject({ kind: 'buy', limit: 0 });
    expect(r.days.slice(16).every((d) => d.kind === 'empty')).toBe(true);
    // buying it on the first day still fits
    expect(runway(status(), pred(500), NOW, 1000, 0).verdict).not.toBe('no');
  });

  it('warns when it fits the limits but not your usual pace', () => {
    const r = runway(status(), pred(200), NOW, 380, 0);
    expect(r.verdict).toBe('tight');
    expect(r.projectedLeft).toBe(-180);
    expect(r.runOut).toBe('2026-12-26'); // 1,520 left at ₹120 a day lasts 13 days
  });

  it('clamps the purchase day to the month', () => {
    const r = runway(status(), pred(500), NOW, 100, 99);
    expect(r.days[18].kind).toBe('buy');
    expect(runway(status(), pred(500), NOW, 100, -3).days[0].kind).toBe('buy');
  });

  it('chat answers about buying link to the runway', async () => {
    const d = new AppDB('runway-chat');
    await d.open();
    await lockMonth('2026-12', 10000, 10, d, '2026-12-01');
    const s = await readSnapshot(d);
    expect(ask('Can I afford ₹1,500 shoes?', s, NOW).whatIf).toEqual({ amount: 1500, item: 'Shoes' });
    expect(ask('Can I afford 700?', s, NOW).whatIf).toEqual({ amount: 700, item: '' });
    expect(ask('How much is left?', s, NOW).whatIf).toBeUndefined();
  });
});
