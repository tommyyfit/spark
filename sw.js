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
const allowed = new Set(FILES);
const pages = new Set(['', 'index.html', 'spark', 'spark.html'].map(path => ROOT.pathname + path));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Static hosts may cache index.html between releases. Bypass that
      // HTTP cache and reject a mismatched shell before taking control.
      await cache.addAll(FILES.map(url => new Request(url, {cache:'reload'})));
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
