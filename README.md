# Kitna Bacha

> Project 08/60 in the Nikita & Rugved series. Made with ❤ by Nikita & Rugved. All projects: https://nikita-rugved.vercel.app
>
> Try it: https://kitna-bacha.vercel.app · Android app: [latest APK](https://github.com/Rugved3012/expense-tracker-08/releases/tag/android-latest)

Kitna bacha? ("How much is left?") is the question every student asks before the month ends. This app answers it.

Lock your monthly money once. The app keeps the emergency fund, goal jars and autopay money aside, then every morning gives you one number: what you can safely spend today.

![Home, chat, SMS import and autopay on a phone](docs/screens.png)

## What it does

| | |
|---|---|
| **Monthly lock** | Set the month's amount and press and hold to lock it. After that it can't be edited or deleted in the app. Each lock carries a SHA-256 seal, so a change made outside the app shows up as a warning. |
| **Emergency / medical fund** | A share of each lock (0–30%) goes into the fund. It opens instantly, but every use needs a reason and is logged. |
| **Safe to spend today** | (Free money at the start of today) ÷ (days left), rounded down. Shown on the banknote card on Home. |
| **3-month weighted prediction** | Per category: 50% last month, 30% the month before, 20% the one before that. It is blended with this month's pace and ignores one-time spends. It tells you how much you'll likely have left on the last day. |
| **"Can I afford it?" chat** | Ask "can I buy ₹1,500 shoes?", "how much on food?", "when will I run out?", "who owes me?". The answers come from your own numbers. |
| **Bank SMS import** | Paste one or many SMS from HDFC, SBI, ICICI, Axis and other banks, or share them to the app on Android. Balance lines, OTPs and offers are skipped. |
| **UPI screenshot learning** | Pick screenshots of GPay, PhonePe, Paytm or bank-app history. OCR runs on the phone (Tesseract, about 2 s per screenshot) and finds payee, amount, date and direction. Change a category once and the app remembers that merchant; a small Naive Bayes model learns from your words too. |
| **Receipt OCR** | Photo of a bill → shop, date and grand total. |
| **Quick add** | Amount, who you paid, and a category guessed from what the app has learned. |
| **Autopay mandates** | Add your UPI AutoPay mandates (Netflix, Spotify, recharge, SIP). Their money is set aside before your daily number, and each debit is posted on its date. |
| **Split bills** | Equal shares (exact to the paisa) and a running balance per friend. You can send a reminder through the share sheet or WhatsApp. When you owe someone, a button opens your UPI app with their ID and the amount filled in. |
| **Goal jars and streaks** | Jars fill automatically when you lock a month, and leftover money can be swept in at month end. Streaks count days spent inside your limit, plus badges. |
| **Alerts** | 80% of the month used, run-out date before month end, a category at 80% of its usual amount, autopay due tomorrow, money owed to you, a lock that was changed. With notifications on, the most urgent one becomes a notification once a day. |
| **Monthly report** | Where the money went (spent vs expected vs usual), each day against its limit, the last six months, top places, and a table view of every chart. |

## Works on a phone

It's an installable PWA. On Android Chrome, open the menu and choose "Add to Home screen". On iPhone Safari, tap Share and then "Add to Home Screen". It works offline, and the OCR files are cached after first use. Everything is stored on the phone in IndexedDB; nothing is uploaded. Settings → Save backup exports a JSON file.

### The Android app

`android/` is a Capacitor shell around the same web app, with three native extras:

- **Bank SMS, automatically.** With SMS permission, the app reads new payment messages from banks and UPI apps each time it opens and offers them for review. Only messages from business sender IDs (like `AD-HDFCBK`) that mention an amount and a debit or credit are read; texts from people, OTPs and offers are skipped in native code (`BankSms.java`) and never reach the app. A notification shows the amount when one arrives.
- **Home-screen widget** with today's safe-to-spend number, updated whenever the app changes it.
- **Share sheet** for backups and Wrapped images, which a WebView can't download.

GitHub Actions builds the APK on every push to `main` (release `android-latest`) and `wow` (pre-release `android-wow`). It is signed with a shared debug key so new builds install over old ones and keep your data. Google Play doesn't allow SMS permissions for apps like this, so the APK is for installing directly.

To build it yourself: Node 24, JDK 21 and the Android SDK, then `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`.

## What a web app can't do (yet)

- **Reading SMS automatically in the browser.** Browsers can't read the SMS inbox. On the web you can share an SMS to the app or paste messages in; the Android app reads them by itself.
- **Real money lock and real mandates.** Holding money or creating UPI mandates needs an RBI/NPCI-licensed partner. The app tracks and reserves money virtually; mandates are created and cancelled in your UPI app.
- **A lock that survives wiping data.** The lock is enforced in the app and sealed, but clearing the browser's site data removes it. A server-side copy tied to an account would make it permanent.

## Run it

```bash
npm install        # also copies the Tesseract OCR files into public/ocr
npm run dev        # http://localhost:5173
npm test           # unit tests: money engine, SMS and OCR parsers, learning
npm run build && npm run preview
```

Open `/?today=2026-12-13` to pin the date, which is useful with the sample data.

End-to-end check (needs Playwright with Chromium): `npm run e2e` against `npm run preview`. It locks a month on a fresh profile, tampers with the lock through raw IndexedDB, and reads a generated GPay screenshot through OCR.

## Stack

Vite, React 19, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), tesseract.js (self-hosted), vite-plugin-pwa (Workbox, share target), lucide icons, Bricolage Grotesque. Category colours come from Indian rupee notes and were checked for colour-blind separation.
