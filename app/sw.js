/* 离线缓存：网络优先，失败回退缓存，保证更新能及时生效 */
const CACHE = 'crossfit-app-v100';
const ASSETS = ['./', './index.html', './styles.css', './js/core.js', './js/charts.js', './js/ai.js', './vendor/nanoharness.bundle.js', './js/agent-tools.js', './js/agent.js', './js/dayfile.js', './js/sync.js', './js/widgets.js', './js/i18n.js', './js/app.js', './js/splash.js', './seed.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './img/splash-workout.png', './img/splash-squat.png', './img/splash-lift.png', './img/splash-rope.png',
    './img/splash-run.png', './img/splash-box.png', './img/splash-stretch.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.endsWith('/proxy') || url.pathname.endsWith('/gh')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
