import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/** The service worker saves things shared into the app here, then we pass them to the right importer. */
export default function ShareInbox() {
  const nav = useNavigate();
  useEffect(() => {
    (async () => {
      const cache = await caches.open('share-inbox');
      const text = (await (await cache.match('/shared/text'))?.text()) ?? '';
      const count = Number((await (await cache.match('/shared/count'))?.text()) ?? 0);
      const files: File[] = [];
      for (let i = 0; i < count; i++) {
        const r = await cache.match(`/shared/file-${i}`);
        if (r) files.push(new File([await r.blob()], `shared-${i}`, { type: r.headers.get('content-type') ?? 'image/png' }));
      }
      await caches.delete('share-inbox');
      if (files.length) {
        (window as unknown as { __sharedFiles?: File[] }).__sharedFiles = files;
        nav('/import/screenshot', { replace: true });
      } else if (text.trim()) {
        sessionStorage.setItem('shared-text', text);
        nav('/import/sms', { replace: true });
      } else nav('/add', { replace: true });
    })().catch(() => nav('/add', { replace: true }));
  }, [nav]);
  return <p className="screen text-ink-2">Opening what you shared…</p>;
}
