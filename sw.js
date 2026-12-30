// One complete shell per release. A new worker waits until old tabs have closed.
const ROOT = new URL(self.registration.scope);
// CacheStorage is shared by every service worker on the origin. Include the
// complete path plus a delimiter so /spark/, /spark-lab/ and /spark/demo/ are
// independent. A legacy worker removing 'spark-static-*' cannot touch this cache.
// Keep old, unscoped caches: their names cannot prove which installation owns them.
const CACHE_PREFIX = 'spark-shell:' + encodeURIComponent(ROOT.pathname) + ':';
const CACHE = CACHE_PREFIX + 'v__SPARK_VERSION__-__REVISION__';
const FILES = [
  './', 'manifest.webmanifest', 'dist/app.v__SPARK_VERSION__.js', 'dist/styles.v__SPARK_VERSION__.css',
  'assets/sunset-mountains-live.webp', 'assets/calm-forest-live.webp',
  'assets/focus-lake-live.webp', 'assets/spark-favicon-64.png',
  'assets/spark-mark-64.png', 'assets/spark-app-icon-192.png',
  'assets/spark-app-icon-512.png', 'assets/quiet-lake.webp', 'assets/quiet-lake.gif',
  'assets/spark-creator-sun.webp'
].map(file => new URL(file, ROOT).href);
const IMAGE_HASHES = /* spark:release-image-hashes */ {};
const imageIntegrity = new Map(Object.entries(IMAGE_HASHES).map(([path, digest]) => [new URL(path, ROOT).href, digest]));
const allowed = new Set(FILES);
const pages = new Set(['', 'index.html', 'spark', 'spark.html'].map(path => ROOT.pathname + path));
// Reuse only public image bytes proven identical to this release. Non-image
// resources always come from the network. Missing/invalid cache entries or
// unavailable byte checks fall back to a normal integrity-checked fetch.
async function installShell(cache) {
  let previous;
  try {
    const names = await caches.keys();
    const name = names.reverse().find(n => n !== CACHE && n.startsWith(CACHE_PREFIX) &&
      /^v\d+\.\d+\.\d+-[0-9a-f]{16}$/.test(n.slice(CACHE_PREFIX.length)));
    if (name && self.crypto?.subtle) previous = await caches.open(name);
  } catch { /* Cache lookup is optional; the full shell remains required. */ }

  const requests = await Promise.all(FILES.map(async url => {
    const integrity = imageIntegrity.get(url);
    if (previous && integrity) {
      try {
        const response = await previous.match(url);
        if (response?.ok && response.type === 'basic' && response.url === url &&
            !response.redirected && response.headers.get('Content-Type')?.toLowerCase().startsWith('image/')) {
          const bytes = await response.clone().arrayBuffer();
          const digest = new Uint8Array(await self.crypto.subtle.digest('SHA-256', bytes));
          if ('sha256-' + btoa(String.fromCharCode(...digest)) === integrity) {
            await cache.put(url, response);
            return null;
          }
        }
      } catch { /* A bad or evicted entry must never prevent a network retry. */ }
    }
    return new Request(url, {cache:'reload', ...(integrity ? {integrity} : {})});
  }));
  await cache.addAll(requests.filter(Boolean));
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Static hosts may cache index.html between releases. Bypass that
      // HTTP cache and reject a mismatched shell before taking control.
      await installShell(cache);
      const shell = await cache.match(ROOT.href);
      const html = shell && await shell.text();
      if (!html || !html.includes('name="application-version" content="__SPARK_VERSION__"')) {
        throw new Error('SPARK release shell does not match the offline worker');
      }
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
// Only an explicit request from this installation may activate a ready worker.
self.addEventListener('message', event => {
  if (event.data?.type !== 'SPARK_ACTIVATE_UPDATE' || !event.ports?.[0] || !event.source?.url) return;
  const source = new URL(event.source.url);
  if (source.origin !== ROOT.origin || !pages.has(source.pathname)) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
      const other = windows.some(client => {
        const url = new URL(client.url);
        return client.id !== event.source.id && url.origin === ROOT.origin && pages.has(url.pathname);
      });
      if (other) { port.postMessage({type:'SPARK_UPDATE_BLOCKED'}); return; }
      await self.skipWaiting();
      port.postMessage({type:'SPARK_UPDATE_ACCEPTED'});
    } catch { port.postMessage({type:'SPARK_UPDATE_FAILED'}); }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== ROOT.origin) return;
  const page = request.mode === 'navigate' && pages.has(url.pathname);
  const target = page ? ROOT.href : url.href;
  if (!page && (!allowed.has(target) || target === ROOT.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(target))
    .catch(() => undefined).then(hit => hit || fetch(request)));
});
