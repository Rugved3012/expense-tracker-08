import { describe, expect, it } from 'vitest';
import { parseManySms, parseSms } from '../src/lib/sms';

const NOW = '2026-12-13';

describe('parseSms', () => {
  it('reads an HDFC UPI debit', () => {
    const p = parseSms('Sent Rs.249.00 From HDFC Bank A/C *1234 To SWIGGY On 12/12/26 Ref 434512345678 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808', NOW)!;
    expect(p).toMatchObject({ amount: 249, direction: 'debit', date: '2026-12-12', ref: '434512345678' });
    expect(p.merchant.toLowerCase()).toContain('swiggy');
  });

  it('reads an SBI debit with a VPA and ignores the balance', () => {
    const p = parseSms('Dear UPI user A/C X5678 debited by 350.0 on date 11Dec26 trf to ZOMATO Refno 434598761234. If not u? call 1800111109. -SBI', NOW)!;
    expect(p).toMatchObject({ amount: 350, direction: 'debit', date: '2026-12-11', merchant: 'ZOMATO', ref: '434598761234' });
    const q = parseSms('Rs 120.00 debited from A/c XX1234 on 10-12-2026 to VPA rapido.bike@axisbank. Avl Bal Rs 5,432.10. UPI Ref 435511112222', NOW)!;
    expect(q).toMatchObject({ amount: 120, direction: 'debit', date: '2026-12-10', merchant: 'rapido.bike' });
  });

  it('reads an ICICI card spend', () => {
    const p = parseSms('INR 1,499.00 spent using ICICI Bank Card XX9012 on 09-Dec-26 on MYNTRA. Avl Limit: INR 45,000.00. If not you, call 1800 2662/SMS BLOCK 9012 to 9215676766.', NOW)!;
    expect(p).toMatchObject({ amount: 1499, direction: 'debit', date: '2026-12-09' });
    expect(p.merchant.toLowerCase()).toContain('myntra');
  });

  it('reads a credit', () => {
    const p = parseSms('Your A/c XX1234 is credited with Rs.500.00 on 08-12-2026 by VPA aman.k@okaxis (UPI Ref No 434500001111).', NOW)!;
    expect(p).toMatchObject({ amount: 500, direction: 'credit', merchant: 'aman.k' });
  });

  it('spots an autopay mandate', () => {
    const p = parseSms('Rs.199.00 debited from your A/c XX1234 towards UPI AutoPay mandate for NETFLIX on 05-12-2026. UPI Ref 434577778888', NOW)!;
    expect(p.mandate).toBe(true);
    expect(p.merchant.toLowerCase()).toContain('netflix');
  });

  it('skips OTPs and offers', () => {
    expect(parseSms('123456 is your OTP for a transaction of Rs 2,000 at AMAZON. Do not share it.', NOW)).toBeNull();
    expect(parseSms('Get a pre-approved loan of Rs 2,00,000. Apply now!', NOW)).toBeNull();
  });

  it('splits several pasted messages', () => {
    const many = parseManySms(
      'Rs 80.00 debited from A/c XX1234 on 12-12-2026 to VPA chaayos@icici. UPI Ref 1111222233\n\nINR 1,499.00 spent using ICICI Bank Card XX9012 on 09-Dec-26 on MYNTRA.\nRs 60 debited from A/c XX1234 on 12-12-2026 to VPA metro@sbi. UPI Ref 999988887777',
      NOW,
    );
    expect(many.map((p) => p.amount)).toEqual([80, 1499, 60]);
  });
});
