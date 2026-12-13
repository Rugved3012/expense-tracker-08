import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { DataProvider, useData } from './state/data';
import { ToastProvider } from './state/toast';
import { TabBar } from './components/TabBar';
import Home from './screens/Home';
import Welcome from './screens/Welcome';
import { getKV, setKV } from './lib/db';
import { useNativeBridge } from './state/native';

const Add = lazy(() => import('./screens/Add'));
const Wrapped = lazy(() => import('./screens/Wrapped'));
const Runway = lazy(() => import('./screens/Runway'));
const Import = lazy(() => import('./screens/Import'));
const Activity = lazy(() => import('./screens/Activity'));
const Plan = lazy(() => import('./screens/Plan'));
const Report = lazy(() => import('./screens/Report'));
const Chat = lazy(() => import('./screens/Chat'));
const Settings = lazy(() => import('./screens/Settings'));
const ShareInbox = lazy(() => import('./screens/ShareInbox'));

const Loading = () => <div className="screen text-ink-2" aria-busy="true">Loading…</div>;

export default function App() {
  return (
    <ToastProvider>
      <div className="shell">
        <DataProvider fallback={<Loading />}>
          <Routed />
        </DataProvider>
      </div>
    </ToastProvider>
  );
}

function Routed() {
  const { onboarded } = useData();
  const loc = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useNotifications();
  useNativeBridge();

  if (!onboarded && !['/share-inbox'].includes(loc.pathname)) {
    return (
      <main>
        <Routes>
          <Route path="*" element={<Welcome />} />
        </Routes>
      </main>
    );
  }
  return (
    <>
      <main>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/add" element={<Add />} />
            <Route path="/import/:kind" element={<Import />} />
            <Route path="/activity" element={<Activity />} />
            <Route path="/plan" element={<Navigate to="/plan/goals" replace />} />
            <Route path="/plan/:tab" element={<Plan />} />
            <Route path="/report" element={<Report />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/runway" element={<Runway />} />
            <Route path="/wrapped/:month?" element={<Wrapped />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/share-inbox" element={<ShareInbox />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <TabBar />
    </>
  );
}

/** Once a day, on opening the app, the most urgent alert becomes a phone notification. */
function useNotifications() {
  const { alerts, now } = useData();
  useEffect(() => {
    (async () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (!(await getKV('notify', false))) return;
      if ((await getKV('notified', '')) === now) return;
      const top = alerts.find((a) => a.level === 'critical' || a.level === 'serious' || a.id.startsWith('mandate-'));
      if (!top) return;
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(top.title, { body: top.body, icon: '/icons/icon-192.png', tag: top.id });
      else new Notification(top.title, { body: top.body });
      await setKV('notified', now);
    })().catch(() => {});
  }, [alerts, now]);
}
