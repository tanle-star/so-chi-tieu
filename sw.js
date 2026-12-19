// Sổ chi tiêu – chạy offline: giữ sẵn mọi file của app trong máy.
const V = 'so-chi-tieu-202612191808';
const SHELL = ['./', 'index.html', 'local-shim.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'tess/tesseract.min.js', 'tess/worker.min.js', 'tess/worker-wrap.js', 'tess/tesseract-core-simd-lstm.wasm.js',
  'tess/tesseract-core-lstm.wasm.js', 'tess/vie.b64.txt'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function blobFromDb(id) {
  return new Promise(res => {
    const r = indexedDB.open('so-chi-tieu-local', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs'); if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs'); };
    r.onerror = () => res(null);
    r.onsuccess = () => {
      try { const g = r.result.transaction('blobs', 'readonly').objectStore('blobs').get(id); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); }
      catch (e) { res(null); }
    };
  });
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin === location.origin && u.pathname.includes('/_blob/')) {
    const id = decodeURIComponent(u.pathname.split('/_blob/')[1] || '');
    e.respondWith(blobFromDb(id).then(b => b ? new Response(b, { headers: { 'Content-Type': b.type || 'application/octet-stream' } }) : new Response('', { status: 404 })));
    return;
  }
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    const isPage = e.request.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html');
    if (isPage) {
      e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put('index.html', cp)); return r; })
        .catch(() => caches.match('index.html')));
    } else {
      e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; })));
    }
    return;
  }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(e.request).then(m => {
      const net = fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; }).catch(() => m);
      return m || net;
    }));
  }
});
