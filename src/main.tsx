import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { setToday } from './lib/dates';
import App from './App';
import { isNative } from './lib/native';

// ?today=2026-12-13 pins the date (used for demos and tests).
const pinned = new URLSearchParams(location.search).get('today') ?? sessionStorage.getItem('today');
if (pinned && /^\d{4}-\d{2}-\d{2}$/.test(pinned)) {
  setToday(pinned);
  sessionStorage.setItem('today', pinned);
}

// The Android app ships its files inside the APK, so it needs no service worker.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative) registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
