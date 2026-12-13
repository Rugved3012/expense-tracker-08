import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Download, ExternalLink, LayoutGrid, Lock, MessageSquareText, ShieldAlert, ShieldCheck, Smartphone, Trash2, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useData } from '../state/data';
import { useToast } from '../state/toast';
import { Header, Sheet, Toggle } from '../components/ui';
import { MadeBy } from '../components/MadeBy';
import { APP_NAME, SERIES } from '../lib/config';
import { exportAll, importAll, wipeAll } from '../lib/actions';
import { db, getKV, setKV } from '../lib/db';
import { monthLabel } from '../lib/dates';
import { rupees } from '../lib/money';
import { CAT } from '../lib/categories';
import { APK_PAGE, isNative, MoneySms, saveFile, type Perms } from '../lib/native';
import { checkSms } from '../state/native';

type InstallEvent = Event & { prompt: () => Promise<void> };

export default function Settings() {
  const { snap, tampered, demo } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [wipe, setWipe] = useState(false);
  const [typed, setTyped] = useState('');
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const notify = useLiveQuery(() => getKV('notify', false), []);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const standalone = isNative || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);

  return (
    <div className="screen grid gap-5">
      <Header title="Settings" back="/" />

      <section className="panel grid gap-1">
        <p className="text-lead font-bold">{APP_NAME}</p>
        <MadeBy />
        <p className="text-small text-ink-2">{SERIES.line}</p>
        <a href={SERIES.link} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-small font-semibold text-note">All our projects <ExternalLink size={14} /></a>
      </section>

      {!standalone && (
        <section className="panel grid gap-2">
          <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} /> Install on your phone</p>
          {install ? (
            <button className="btn btn-quiet" onClick={async () => { await install.prompt(); setInstall(null); }}>Install app</button>
          ) : (
            <p className="text-small text-ink-2">Android (Chrome): menu ⋮ then “Add to Home screen”. iPhone (Safari): Share then “Add to Home Screen”. It then opens full screen and works offline.</p>
          )}
          <p className="text-small text-ink-2">
            On Android there is also a full app that reads your bank SMS by itself and adds a home-screen widget.{' '}
            <a href={APK_PAGE} target="_blank" rel="noopener" className="font-semibold text-note">Get the Android app</a>
          </p>
        </section>
      )}

      {isNative && <AndroidPanel />}

      {!isNative && <section className="panel py-1">
        <Toggle
          checked={!!notify}
          onChange={async (v) => {
            if (v && 'Notification' in window) {
              const p = await Notification.requestPermission();
              if (p !== 'granted') return toast('Notifications are blocked in your browser settings');
            }
            await setKV('notify', v);
          }}
          label="Phone notifications"
          hint="When you open the app: autopay due, money running out, overspending."
        />
      </section>}

      <section className="panel grid gap-3">
        <p className="flex items-center gap-2 font-semibold"><Lock size={18} /> Locked months</p>
        <p className="text-small text-ink-2">A locked month can’t be edited or deleted from the app. Each lock carries a seal; if the stored amount is ever changed outside the app, the seal breaks and you’ll see it here.</p>
        <ul className="grid text-small">
          {[...snap.plans].sort((a, b) => b.month.localeCompare(a.month)).map((p) => (
            <li key={p.month} className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
              <span className="grid">
                <span className="font-semibold">{monthLabel(p.month)}</span>
                <span className="text-ink-2"><b className="num text-ink">{rupees(p.amount)}</b>, {p.emergencyPct}% to emergency</span>
              </span>
              {tampered.includes(p.month) ? (
                <span className="flex items-center gap-1 font-semibold text-critical"><ShieldAlert size={16} /> Changed</span>
              ) : (
                <span className="flex items-center gap-1 text-good"><ShieldCheck size={16} /> Sealed</span>
              )}
            </li>
          ))}
          {!snap.plans.length && <li className="text-ink-2">No month locked yet.</li>}
        </ul>
      </section>

      <section className="panel grid gap-2">
        <p className="font-semibold">Merchants the app has learned ({snap.rules.length})</p>
        {snap.rules.length === 0 ? (
          <p className="text-small text-ink-2">Change a payment’s category and the app remembers that merchant.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {snap.rules.map((r) => (
              <li key={r.key} className="chip">
                {CAT[r.category].emoji} {r.name ?? r.key}
                <button aria-label={`Forget ${r.name ?? r.key}`} className="text-ink-3" onClick={() => db.rules.delete(r.key)}>×</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel grid gap-2">
        <p className="font-semibold">Your data</p>
        <p className="text-small text-ink-2">Everything is stored on this phone only. Save a backup file now and then.</p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-quiet btn-sm"
            onClick={async () => {
              const blob = new Blob([await exportAll()], { type: 'application/json' });
              await saveFile(blob, `kitna-bacha-backup-${new Date().toISOString().slice(0, 10)}.json`).catch(() => toast('Couldn’t save the backup. Try again.'));
            }}
          >
            <Download size={16} /> Save backup
          </button>
          <button className="btn btn-line btn-sm" onClick={() => fileRef.current?.click()}><Upload size={16} /> Restore backup</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                await importAll(await f.text());
                toast('Backup restored');
                nav('/');
              } catch (err) {
                toast((err as Error).message);
              }
            }}
          />
        </div>
      </section>

      <section className="panel grid gap-2">
        <p className="font-semibold">{demo ? 'Start fresh' : 'Delete everything'}</p>
        <p className="text-small text-ink-2">{demo ? 'Removes the sample data so you can lock your own month.' : 'Removes every month, payment, goal and setting from this phone. This can’t be undone.'}</p>
        <button className="btn btn-line btn-sm justify-self-start text-critical" onClick={() => setWipe(true)}>
          <Trash2 size={16} /> {demo ? 'Clear sample data' : 'Delete all data'}
        </button>
      </section>

      <Sheet open={wipe} onClose={() => setWipe(false)} title={demo ? 'Clear sample data?' : 'Delete all data?'}>
        <div className="grid gap-4">
          <p className="text-small">{demo ? 'Everything you see now is sample data. It will all be removed.' : 'Locked months, payments, goals, splits and the emergency fund history will be removed from this phone.'}</p>
          {!demo && (
            <label className="field">
              <span>Type DELETE to confirm</span>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" />
            </label>
          )}
          <button
            className="btn btn-danger"
            disabled={!demo && typed !== 'DELETE'}
            onClick={async () => {
              await wipeAll();
              location.href = '/';
            }}
          >
            {demo ? 'Clear and start fresh' : 'Delete everything'}
          </button>
        </div>
      </Sheet>
      <p className="flex items-center gap-2 text-micro text-ink-3"><Bell size={12} /> Version 0.1</p>
    </div>
  );
}

/** Android app only: bank SMS reading and the home-screen widget. */
function AndroidPanel() {
  const { now } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const [perms, setPerms] = useState<Perms | null>(null);
  const listen = useLiveQuery(() => getKV('sms-listen', true), []);

  useEffect(() => {
    MoneySms.checkPermissions().then(setPerms).catch(() => {});
  }, []);

  const smsOn = perms?.sms === 'granted';

  async function allow() {
    const p = await MoneySms.requestPermissions({ permissions: ['sms', 'notifications'] });
    setPerms(p);
    if (p.sms !== 'granted') return toast('SMS access is off. You can allow it in Android settings, under Apps, Kitna Bacha, Permissions.');
    const f = await checkSms(now);
    if (f?.rows.length) nav('/import/sms');
    else toast('Allowed. New bank SMS will show up here when you open the app.');
  }

  return (
    <section className="panel grid gap-3">
      <p className="flex items-center gap-2 font-semibold"><MessageSquareText size={18} /> Bank SMS</p>
      <p className="text-small text-ink-2">
        The app reads only payment messages from banks and UPI apps (sender names like AD-HDFCBK). Messages from people, OTPs and offers are skipped before the app sees them. Nothing leaves your phone.
      </p>
      {smsOn ? (
        <>
          <Toggle
            checked={listen !== false}
            onChange={async (v) => {
              await setKV('sms-listen', v);
              await MoneySms.setListening({ on: v });
            }}
            label="Tell me when a bank SMS arrives"
            hint="A short notification with the amount. Tap it to add the payment."
          />
          <button className="btn btn-quiet btn-sm justify-self-start" onClick={() => nav('/import/sms')}>Check my bank SMS now</button>
        </>
      ) : (
        <button className="btn btn-sm justify-self-start" onClick={allow}>Allow reading bank SMS</button>
      )}
      <div className="rule" />
      <p className="flex items-center gap-2 font-semibold"><LayoutGrid size={18} /> Home-screen widget</p>
      <p className="text-small text-ink-2">Shows today’s safe-to-spend number without opening the app.</p>
      <button
        className="btn btn-quiet btn-sm justify-self-start"
        onClick={async () => {
          const r = await MoneySms.pinWidget().catch(() => ({ supported: false, placed: 0 }));
          if (!r.supported) toast('Long-press your home screen, tap Widgets, then find Kitna Bacha.');
        }}
      >
        Add the widget
      </button>
    </section>
  );
}
