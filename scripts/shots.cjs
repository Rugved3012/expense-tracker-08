// Visual check of every screen on a phone-sized viewport with sample data.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || 'screenshots';
const DSF = Number(process.env.DSF || 1);
const FULL = process.env.FULL !== '0';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, locale: 'en-IN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = async (name, full = FULL) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  };
  await page.goto(`${BASE}/?today=2026-12-13`);
  await page.waitForSelector('text=Lock the month');
  await shot('01-welcome');
  await page.click('text=Try it with sample data');
  await page.waitForSelector('[data-testid=left-today]');
  await shot('02-home');
  for (const [path, name] of [['/activity', '03-activity'], ['/plan/goals', '04-goals'], ['/plan/autopay', '05-autopay'], ['/plan/splits', '06-splits'], ['/plan/emergency', '07-emergency'], ['/report', '08-report'], ['/settings', '09-settings'], ['/add', '10-add']]) {
    await page.goto(`${BASE}${path}`);
    await page.waitForLoadState('networkidle');
    await shot(name);
  }
  await page.goto(`${BASE}/`);
  await page.fill('input[aria-label="Ask if you can afford something"]', 'Can I afford ₹1,500 shoes?');
  await page.click('button[aria-label=Ask]');
  await page.waitForSelector('text=Can I afford it?');
  await page.click('text=How much did I spend on food?');
  await page.click('text=When will I run out?');
  await page.fill('input[aria-label="Your question"]', 'can i buy a 25k phone');
  await page.click('form button[aria-label=Ask]');
  await shot('11-chat');
  await page.goto(`${BASE}/import/sms`);
  await page.fill('textarea', `Sent Rs.249.00 From HDFC Bank A/C *1234 To SWIGGY On 12/12/26 Ref 434512345678 Not You? Call 18002586161

Rs.199.00 debited from your A/c XX1234 towards UPI AutoPay mandate for HOTSTAR on 12-12-2026. UPI Ref 434577778888

Your A/c XX1234 is credited with Rs.500.00 on 12-12-2026 by VPA priya.s@ybl (UPI Ref No 434500001111).

Rs 60.00 debited from A/c XX1234 on 13-12-2026 to VPA gupta.photostat@okicici. UPI Ref 435511112299`);
  await page.click('text=Find payments');
  await page.waitForSelector('text=Check each payment');
  await shot('12-import-sms');
  console.log('errors:', JSON.stringify(errors));
  await browser.close();
})();
