const CACHE = 'orders-app-v3'; // bump this after every update to index.html
const SHARE_CACHE = 'shared-pdf-cache';
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', PDFJS + 'pdf.min.js', PDFJS + 'pdf.worker.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Only this app's old caches: other sites on the same github.io domain share the storage.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('orders-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/index.html')) {
    e.respondWith(receiveShare(req));
  } else if (req.method === 'GET') {
    e.respondWith(cacheFirst(req, url));
  }
});

async function receiveShare(req) {
  try {
    const file = (await req.formData()).get('pdf_file');
    if (file) {
      const cache = await caches.open(SHARE_CACHE);
      await cache.put('/shared-pdf', new Response(file, {
        headers: { 'Content-Type': 'application/pdf', 'X-File-Name': encodeURIComponent(file.name || 'shared.pdf') }
      }));
    }
  } catch (err) {
    console.error('Share failed', err);
  }
  return Response.redirect(new URL('./index.html?shared=true', self.registration.scope).href, 303);
}

async function cacheFirst(req, url) {
  const own = url.origin === self.location.origin;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: own });
  if (hit && !own) return hit;
  let res;
  try {
    res = await fetch(req, own ? { cache: 'no-cache' } : undefined);
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
  // Also keep libraries from CDNs (PDF.js, fonts) so the app works offline.
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {});
  return res;
}
