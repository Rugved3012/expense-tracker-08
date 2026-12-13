// End-to-end check in a real browser on a phone-sized screen:
// 1. a fresh phone locks its first month with press-and-hold, and Dexie refuses to change it;
// 2. a lock changed behind the app's back (raw IndexedDB) shows the "changed" alert;
// 3. a GPay-style history screenshot is read on the device (OCR) and turned into payments.
// Run against `npm run preview` (BASE defaults to http://localhost:4173).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || 'test-results';
const TODAY = '2026-12-13';

const GPAY_HTML = `<!doctype html><html><head><style>
  body { margin: 0; width: 390px; font-family: Roboto, Arial, sans-serif; background: #fff; color: #1f1f1f; }
  h1 { font-size: 20px; font-weight: 500; padding: 18px 16px 6px; margin: 0; }
  .row { display: flex; justify-content: space-between; align-items: flex-start; padding: 14px 16px; border-bottom: 1px solid #eee; }
  .name { font-size: 16px; } .date { font-size: 13px; color: #5f6368; margin-top: 4px; }
  .amt { font-size: 16px; font-weight: 500; } .in { color: #188038; }
</style></head><body>
  <h1>Transaction history</h1>
  <div class="row"><div><div class="name">Paid to Chaayos</div><div class="date">11 Dec 2026, 5:42 pm</div></div><div class="amt">₹180</div></div>
  <div class="row"><div><div class="name">Paid to Rapido</div><div class="date">10 Dec 2026, 9:05 am</div></div><div class="amt">₹96</div></div>
  <div class="row"><div><div class="name">Received from Aman Verma</div><div class="date">9 Dec 2026, 8:15 pm</div></div><div class="amt in">+₹300</div></div>
  <div class="row"><div><div class="name">Paid to Sapna Book House</div><div class="date">8 Dec 2026, 1:20 pm</div></div><div class="amt">₹450</div></div>
</body></html>`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // A screenshot to import, made the way a phone would: a rendered history list.
  const maker = await browser.newPage({ viewport: { width: 390, height: 360 }, deviceScaleFactor: 2 });
  await maker.setContent(GPAY_HTML);
  const shotPath = path.join(OUT, 'gpay-history.png');
  await maker.screenshot({ path: shotPath });
  await maker.close();

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-IN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  // 1. Fresh phone: lock the first month.
  await page.goto(`${BASE}/?today=${TODAY}`);
  await page.click('text=Set this month’s money');
  await page.fill('input[placeholder="12,000"]', '10000');
  const hold = page.locator('[data-testid=hold-lock]');
  // a short tap must not lock
  await hold.hover();
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(200);
  check('a short tap does not lock', (await page.locator('text=₹10,000 locked').count()) === 0);
  await hold.hover();
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await page.waitForSelector('text=₹10,000 locked', { timeout: 5000 });
  check('press and hold locks the month', true);
  await page.goto(`${BASE}/`);
  await page.waitForSelector('[data-testid=left-today]');
  const left = await page.getAttribute('[data-testid=left-today]', 'data-value');
  // ₹10,000 − 10% emergency = ₹9,000 over 19 days (13–31 Dec) = ₹473
  check('safe to spend today', left.trim() === '473', `shows ${left.trim()}`);

  // 2. Change the lock behind the app's back.
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('project08');
        req.onsuccess = () => {
          const idb = req.result;
          const tx = idb.transaction('plans', 'readwrite');
          const store = tx.objectStore('plans');
          const get = store.get('2026-12');
          get.onsuccess = () => {
            store.put({ ...get.result, amount: 50000 });
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  await page.reload();
  const tamper = await page.waitForSelector('text=This month’s lock was changed outside the app', { timeout: 5000 }).then(() => true, () => false);
  check('a lock changed outside the app is flagged', tamper);
  await page.goto(`${BASE}/settings`);
  const changed = await page.waitForSelector('li:has-text("December 2026") >> text=Changed', { timeout: 5000 }).then(() => true, () => false);
  check('settings shows the broken seal', changed);

  // 3. Read a UPI screenshot on the device.
  await page.goto(`${BASE}/import/screenshot`);
  const t0 = Date.now();
  await page.setInputFiles('[data-testid=file-input]', shotPath);
  await page.waitForSelector('text=Check each payment', { timeout: 180000 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const found = await page.$$eval('main li', (lis) =>
    lis.map((li) => {
      const name = li.querySelector('input[aria-label="Paid to"]')?.value ?? '';
      const amount = li.querySelector('input[aria-label^="Amount for"]')?.value ?? '';
      const sign = li.querySelector('button[aria-label^="Money"]')?.textContent ?? '';
      return `${name} ${sign}${amount}`;
    }),
  );
  console.log('      read:', JSON.stringify(found));
  const want = ['Chaayos −180', 'Rapido −96', 'Aman Verma +300', 'Sapna Book House −450'];
  for (const w of want) check(`screenshot row: ${w}`, found.includes(w));
  check('nothing extra was read', found.length === want.length, `${found.length} rows`);
  check('screenshot read time', true, `${secs}s`);
  await page.screenshot({ path: path.join(OUT, 'e2e-screenshot-import.png') });

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
