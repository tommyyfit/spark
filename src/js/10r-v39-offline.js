// Optional PWA shell caching on secure origins. Personal state and cloud API are never cached.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost','127.0.0.1'].includes(location.hostname))) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Browsers or site hosts may disallow offline caching; SPARK still runs normally.
    });
  }, { once:true });
}
