// Keeps the app available offline. The app's own code is refreshed when online; big data files are kept once fetched.
const APP = 'tr-app-4', DATA = 'tr-data-1';
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'index.html', 'dict.js', 'phon.js', 'speak.js', 'voice-worker.js', 'store.js', 'ocr.js', 'import.js', 'cards.js', 'app.js', 'manifest.webmanifest', 'icon-192.png'].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('tr-') && n !== APP && n !== DATA) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = /(\.gz|\.min\.js|\.wasm\.js|\.wasm|\.mjs|\.onnx|\.woff2|cmaps\.json)$/.test(u.pathname), save = async r => { if (r.status === 200) (await caches.open(big ? DATA : APP)).put(e.request, r.clone()).catch(() => { }); return r };
  e.respondWith(big ? caches.match(e.request).then(m => m || fetch(e.request).then(save)) : fetch(e.request, { cache: 'no-cache' }).then(save).catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || Response.error())));
});
