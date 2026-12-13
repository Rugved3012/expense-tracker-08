/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { clientsClaim } from 'workbox-core';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Text and screenshots shared into the app from the Android share sheet.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return;
  event.respondWith(
    (async () => {
      const form = await event.request.formData();
      const text = ['title', 'text', 'url'].map((k) => form.get(k)).filter((v) => typeof v === 'string' && v).join('\n');
      const files = form.getAll('images').filter((f): f is File => f instanceof File);
      const cache = await caches.open('share-inbox');
      await cache.put('/shared/text', new Response(text));
      await cache.put('/shared/count', new Response(String(files.length)));
      await Promise.all(files.map((f, i) => cache.put(`/shared/file-${i}`, new Response(f, { headers: { 'content-type': f.type } }))));
      return Response.redirect('/share-inbox', 303);
    })(),
  );
});

// The OCR engine is large: fetch it once, keep it for offline use.
registerRoute(
  ({ url }) => url.pathname.startsWith('/ocr/'),
  new CacheFirst({ cacheName: 'ocr', plugins: [new ExpirationPlugin({ maxEntries: 12 })] }),
);

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/ocr\//, /^\/share-target/] }));
