import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AppDB, readSnapshot } from '../src/lib/db';
import { loadDemo } from '../src/lib/demo';
import { predict } from '../src/lib/predict';
import { findNew, firstSince, parseBankSms } from '../src/lib/smsSync';
import { widgetData } from '../src/lib/widget';
import type { BankSms } from '../src/lib/native';

const at = (iso: string) => new Date(iso).getTime();
const sms = (body: string, when: string, sender = 'AD-HDFCBK'): BankSms => ({ sender, body, date: at(when) });

describe('Android: bank SMS from the inbox', () => {
  it('reads each message against the day it arrived', () => {
    const rows = parseBankSms([
      sms('Rs.80.00 debited from A/c XX1234 to VPA rapido@ybl. UPI Ref 501234567890', '2026-12-11T08:42:00'),
      sms('Rs.249.00 debited from A/c XX1234 on 09-12-26 to VPA swiggy@icici. UPI Ref 434512345678', '2026-12-09T21:05:00'),
      sms('Your OTP is 123456. Do not share it with anyone.', '2026-12-10T10:00:00'),
    ]);
    expect(rows).toHaveLength(2);
    // oldest first, the date in the text wins, the arrival time fills the gap
    expect(rows[0]).toMatchObject({ date: '2026-12-09', amount: 249, merchant: 'Swiggy', time: '21:05' });
    expect(rows[1]).toMatchObject({ date: '2026-12-11', amount: 80, merchant: 'Rapido', time: '08:42', direction: 'debit' });
  });

  it('offers only payments that are not saved yet', async () => {
    const d = new AppDB(`android${Math.random()}`);
    await d.open();
    await d.txns.add({ date: '2026-12-09', amount: 249, kind: 'spend', category: 'food', merchant: 'Swiggy', source: 'free', origin: 'sms', ref: '434512345678', createdAt: Date.now() });
    const f = await findNew(
      [
        sms('Rs.249.00 debited from A/c XX1234 on 09-12-26 to VPA swiggy@icici. UPI Ref 434512345678', '2026-12-09T21:05:00'),
        sms('Rs.80.00 debited from A/c XX1234 to VPA rapido@ybl. UPI Ref 501234567890', '2026-12-11T08:42:00'),
      ],
      d,
    );
    expect(f.rows.map((r) => r.amount)).toEqual([80]);
    expect(f.rows[0].include).toBe(true);
    expect(f.newest).toBe(at('2026-12-11T08:42:00'));
  });

  it('starts from the first of this month the first time', () => {
    expect(firstSince('2026-12-13')).toBe(new Date('2026-12-01T00:00:00').getTime());
  });
});

describe('Android: home-screen widget', () => {
  it('shows the same number as the note card', async () => {
    const d = new AppDB(`widget${Math.random()}`);
    await d.open();
    await loadDemo(d, '2026-12-13');
    const pr = predict(await readSnapshot(d), '2026-12', '2026-12-13');
    const w = widgetData(pr, '2026-12-13', new Date('2026-12-13T21:40:00'));
    expect(w.day).toBe('2026-12-13');
    expect(w.label).toBe('Safe to spend today');
    expect(w.big).toBe(`₹${new Intl.NumberFormat('en-IN').format(Math.max(0, Math.round(pr.status.leftToday)))}`);
    expect(w.line).toMatch(/free for 19 days$/);
    expect(w.time).toMatch(/^Updated 9:40\s?pm$/i);
  });

  it('turns red when today is overspent and asks to lock an unlocked month', async () => {
    const d = new AppDB(`widget${Math.random()}`);
    await d.open();
    await loadDemo(d, '2026-12-13');
    const s = await readSnapshot(d);
    const pr = predict(s, '2026-12', '2026-12-13');
    const over = { ...pr, status: { ...pr.status, leftToday: -350 } };
    expect(widgetData(over, '2026-12-13')).toMatchObject({ big: '₹0', tone: 'critical', line: '₹350 over today’s limit' });
    const open = { ...pr, status: { ...pr.status, locked: false } };
    expect(widgetData(open, '2026-12-13')).toMatchObject({ big: '₹ —', label: 'December isn’t locked yet' });
  });
});
