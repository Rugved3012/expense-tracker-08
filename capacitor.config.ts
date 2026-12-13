import type { CapacitorConfig } from '@capacitor/cli';

// The Android app wraps the same web app. The APK is built by .github/workflows/android.yml.
const config: CapacitorConfig = {
  appId: 'com.rugved.project08',
  appName: 'Kitna Bacha',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
