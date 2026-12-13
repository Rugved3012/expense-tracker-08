import { describe, expect, it } from 'vitest';
import { parseReceiptText, parseUpiText } from '../src/lib/ocrText';

const NOW = '2026-12-13';

describe('parseUpiText', () => {
  it('reads a GPay-style history', () => {
    const text = `Transaction history
Swiggy
12 Dec 2026, 8:15 pm
₹249
Rahul Kumar
11 Dec 2026
+₹500
Rapido
11 Dec 2026, 9:02 am
₹86`;
    const rows = parseUpiText(text, NOW);
    expect(rows.map((r) => [r.merchant, r.amount, r.direction, r.date])).toEqual([
      ['Swiggy', 249, 'debit', '2026-12-12'],
      ['Rahul Kumar', 500, 'credit', '2026-12-11'],
      ['Rapido', 86, 'debit', '2026-12-11'],
    ]);
  });

  it('reads a PhonePe-style list with OCR mistakes in the rupee sign', () => {
    const text = `Paid to
Zomato Limited %349
12 Dec · 8:40 PM Debited from XX12
Received from
Priya Sharma ₹ 300
10 Dec · 1:15 PM Credited to XX12`;
    const rows = parseUpiText(text, NOW);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ merchant: 'Zomato Limited', amount: 349, direction: 'debit', date: '2026-12-12' });
    expect(rows[1]).toMatchObject({ merchant: 'Priya Sharma', amount: 300, direction: 'credit', date: '2026-12-10' });
  });

  it('reads bank statement rows', () => {
    const text = `12/12/2026 UPI/434512345678/SWIGGY/swiggy@icici/Payment 249.00 Dr
11/12/2026 UPI/434598761234/AMAN K/aman.k@okaxis/split 300.00 Cr`;
    const rows = parseUpiText(text, NOW);
    expect(rows.map((r) => [r.merchant, r.amount, r.direction])).toEqual([
      ['SWIGGY', 249, 'debit'],
      ['AMAN K', 300, 'credit'],
    ]);
  });

  it('reads the rupee sign when OCR turns it into a 3', () => {
    // real Tesseract output for a GPay history screenshot
    const text = `Transaction history

Paid to Chaayos 3180
11 Dec 2026, 5:42 pm

Paid to Rapido 396
10 Dec 2026, 9:05 am

Received from Aman Verma +3300
9 Dec 2026, 8:15 pm

Paid to Sapna Book House F450
8 Dec 2026, 1:20 pm

Paid to Croma 31,250
7 Dec 2026, 6:00 pm`;
    const rows = parseUpiText(text, NOW);
    expect(rows.map((r) => [r.merchant, r.amount, r.direction, r.date])).toEqual([
      ['Chaayos', 180, 'debit', '2026-12-11'],
      ['Rapido', 96, 'debit', '2026-12-10'],
      ['Aman Verma', 300, 'credit', '2026-12-09'],
      ['Sapna Book House', 450, 'debit', '2026-12-08'],
      ['Croma', 1250, 'debit', '2026-12-07'],
    ]);
  });
});

describe('parseReceiptText', () => {
  it('finds the grand total, not the subtotal', () => {
    const text = `CHAAYOS
Koramangala, Bengaluru
GSTIN 29ABCDE1234F1Z5
Date: 12/12/2026 18:22
Masala Chai 2 x 99.00 198.00
Bun Maska 1 x 89.00 89.00
Sub Total 287.00
CGST 2.5% 7.18
SGST 2.5% 7.18
Grand Total 301.36`;
    const r = parseReceiptText(text, NOW)!;
    expect(r).toMatchObject({ amount: 301.36, merchant: 'CHAAYOS', date: '2026-12-12' });
  });
});
