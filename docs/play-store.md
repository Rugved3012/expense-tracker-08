# Putting Kitna Bacha on Google Play

## What is already done in this repo
- **Upload key.** A private key for Play (`upload-key.p12`) is kept out of git. Backup: `OneDrive\Documents\Kitna Bacha upload key` on Rugved's PC. CI reads it from the repo secrets `ANDROID_UPLOAD_KEYSTORE_B64` and `ANDROID_UPLOAD_KEY_PASSWORD`.
- **The file Play wants.** Every push to `main` attaches `kitna-bacha-play-store.aab` to the [`android-latest` release](https://github.com/Rugved3012/expense-tracker-08/releases/tag/android-latest). Upload that file to Play, not the APK. Version codes go up with every CI run.
- **Privacy policy:** https://expense-tracker-08-ivory.vercel.app/privacy.html
- **No SMS permission.** Google rarely allows SMS access for budgeting apps.

## What you do in Play Console (about an hour, then a 14-day wait)
1. Make a developer account at https://play.google.com/console. It costs $25 once and needs ID verification.
2. **Create app:** name "Kitna Bacha", default language English (India), App, Free.
3. **App content:**
   - **Privacy policy:** the link above.
   - **Ads:** No.
   - **App access:** all features available without login.
   - **Target audience:** 13+ or 18+.
   - **Data safety:**
     - It collects "Financial info: other financial info" and "App activity: other user-generated content", only when the AI buddy is used. Mark them as not shared, processed ephemerally, encrypted in transit and optional.
     - No data is collected otherwise.
     - Account deletion: not applicable, because there are no accounts.
   - **Financial features:** none of the regulated kinds (no loans, payments or trading). It is a personal budgeting tool.
4. **Store listing:** short description, full description, a 512×512 icon (`public/icons/icon-512.png`), a 1024×500 feature graphic and at least 2 phone screenshots.
5. **Closed testing.** New personal accounts must run a closed test with **12+ testers for 14 days in a row** before production:
   1. Go to Test and release → Closed testing → create a track.
   2. Upload `kitna-bacha-play-store.aab`.
   3. Add testers' Gmail addresses and share the opt-in link.
6. After 14 days, apply for production access. Then promote the release to Production.
7. Keep **Play App Signing** on (the default). Google then holds the final app signing key, and a lost upload key can be reset.

## Note on existing installs
The Play version is signed by Google, not with the APK's debug key. People who installed the APK must uninstall it once before installing from Play, and that clears their data. They can export a backup first: Settings → Save backup.
