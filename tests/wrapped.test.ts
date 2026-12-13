import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDB, readSnapshot } from '../src/lib/db';
import { addTxn, lockMonth } from '../src/lib/actions';
import { buildWrapped, hasWrapped } from '../src/lib/wrapped';
import { cardsFor } from '../src/lib/wrappedDraw';
import { loadDemo } from '../src/lib/demo';
import type { CategoryId } from '../src/lib/categories';

let d: AppDB;
let n = 0;
beforeEach(async () => {
  d = new AppDB(`w${n++}`);
  await d.open();
});

const spend = (date: string, amount: number, merchant: string, category: CategoryId = 'food', time?: string) =>
  addTxn({ date, amount, kind: 'spend', category, merchant, time, source: 'free', origin: 'manual' }, d);

describe('money wrapped', () => {
  it('counts chai breaks, top places and category shares', async () => {
    await lockMonth('2026-11', 10000, 10, d, '2026-11-01');
    for (let i = 1; i <= 6; i++) await spend(`2026-11-0${i}`, 20, 'Sharma Tapri');
    await spend('2026-11-10', 1500, 'Myntra', 'shopping');
    await spend('2026-11-11', 300, 'Rapido', 'travel');
    const w = buildWrapped(await readSnapshot(d), '2026-11', '2026-12-05');
    expect(w.partial).toBe(false);
    expect(w.spent).toBe(1920);
    expect(w.signature).toMatchObject({ kind: 'chai', name: 'Sharma Tapri', count: 6, amount: 120 });
    expect(w.top[0]).toMatchObject({ name: 'Myntra', amount: 1500, visits: 1 });
    expect(w.cats.map((c) => c.id)).toEqual(['shopping', 'travel', 'food']);
    expect(w.cats[0].share).toBeCloseTo(1500 / 1920, 5);
    expect(w.kept).toBe(1000);
    expect(hasWrapped(await readSnapshot(d), '2026-11')).toBe(true);
  });

  it('picks a personality from how the money was spent', async () => {
    for (let i = 1; i <= 10; i++) await spend(`2026-11-${String(i).padStart(2, '0')}`, 200, 'Late Night Maggi', 'food', '23:30');
    await spend('2026-11-12', 100, 'Rapido', 'travel', '10:00');
    const w = buildWrapped(await readSnapshot(d), '2026-11', '2026-12-05');
    // 95% food beats 91% after 9 pm, relative to what's typical for each
    expect(w.personality.key).toBe('night');
    expect(w.personality.line).toMatch(/91% of your payments were after 9 pm/);
  });

  it('calls an even month balanced, and a month with no lock has no gullak card', async () => {
    const cats: CategoryId[] = ['food', 'travel', 'study', 'bills', 'health'];
    for (let i = 0; i < 10; i++) await spend(`2026-11-${String(i * 2 + 2).padStart(2, '0')}`, 100, `Place ${i}`, cats[i % 5], '12:00');
    const w = buildWrapped(await readSnapshot(d), '2026-11', '2026-12-05');
    expect(w.personality.key).toBe('balanced');
    expect(cardsFor(w)).not.toContain('gullak');
    expect(cardsFor(w)).not.toContain('streak');
  });

  it('shows the demo month so far with every card', async () => {
    await loadDemo(d, '2026-12-13');
    const w = buildWrapped(await readSnapshot(d), '2026-12', '2026-12-13');
    expect(w.partial).toBe(true);
    expect(w.daysLeft).toBe(18);
    expect(w.streak.days.length).toBe(31);
    expect(w.streak.days.slice(13).every((s) => s === 'none')).toBe(true);
    expect(cardsFor(w)).toEqual(['intro', 'signature', 'top', 'cats', 'personality', 'streak', 'gullak', 'outro']);
  });
});
