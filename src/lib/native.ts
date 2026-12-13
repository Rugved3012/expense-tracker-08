// The bridge to the Android shell (android/app/src/main/java/com/rugved/project08/MoneySmsPlugin.java).
// On the web none of this runs: every caller checks isNative first.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();

export interface BankSms {
  sender: string;
  body: string;
  /** when it arrived, in ms */
  date: number;
}

export interface WidgetData {
  /** the day the numbers are for (yyyy-mm-dd); the widget asks to be opened once it is out of date */
  day: string;
  big: string;
  label: string;
  line: string;
  tone: 'good' | 'warning' | 'serious' | 'critical';
  time: string;
}

type Perm = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
export interface Perms {
  sms: Perm;
  notifications: Perm;
}

interface MoneySmsPlugin {
  checkPermissions(): Promise<Perms>;
  requestPermissions(o?: { permissions: (keyof Perms)[] }): Promise<Perms>;
  readInbox(o: { sinceMs: number; limit?: number }): Promise<{ messages: BankSms[] }>;
  setListening(o: { on: boolean }): Promise<void>;
  setWidget(o: WidgetData): Promise<void>;
  pinWidget(): Promise<{ supported: boolean; placed: number }>;
  shareFile(o: { name: string; base64: string; mime: string; text?: string }): Promise<void>;
  addListener(event: 'resume', fn: () => void): Promise<PluginListenerHandle>;
}

export const MoneySms = registerPlugin<MoneySmsPlugin>('MoneySms');

/** Where the APK is published (see .github/workflows/android.yml). */
export const APK_PAGE = 'https://github.com/Rugved3012/expense-tracker-08/releases/tag/android-latest';

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * Saves a file the way the platform allows: the Android share sheet in the app,
 * otherwise the browser share sheet (when it takes files) or a download.
 * Returns how it went, so the caller can say the right thing.
 */
export async function saveFile(blob: Blob, name: string, text?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNative) {
    await MoneySms.shareFile({ name, base64: await toBase64(blob), mime: blob.type || 'application/octet-stream', text });
    return 'shared';
  }
  const file = new File([blob], name, { type: blob.type });
  if (text !== undefined && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}
