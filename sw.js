const CACHE_NAME = 'projeto85-app-fee89b9233';
const OFFLINE_FILES = [
  "./",
  "./app.js",
  "./apple-touch-icon.png",
  "./assets/animations/0025.gif",
  "./assets/animations/0031.gif",
  "./assets/animations/0155.gif",
  "./assets/animations/0175.gif",
  "./assets/animations/0180.gif",
  "./assets/animations/0198.gif",
  "./assets/animations/0200.gif",
  "./assets/animations/0201.gif",
  "./assets/animations/0285.gif",
  "./assets/animations/0292.gif",
  "./assets/animations/0313.gif",
  "./assets/animations/0314.gif",
  "./assets/animations/0327.gif",
  "./assets/animations/0334.gif",
  "./assets/animations/0405.gif",
  "./assets/animations/0432.gif",
  "./assets/animations/0577.gif",
  "./assets/animations/0585.gif",
  "./assets/animations/0586.gif",
  "./assets/animations/0594.gif",
  "./assets/animations/0599.gif",
  "./assets/animations/0602.gif",
  "./assets/animations/0605.gif",
  "./assets/animations/0739.gif",
  "./assets/animations/0743.gif",
  "./assets/animations/0770.gif",
  "./assets/animations/1299.gif",
  "./assets/animations/2135.gif",
  "./assets/animations/2616.gif",
  "./assets/exercises/abdominal-polia.jpg",
  "./assets/exercises/agachamento-smith.jpg",
  "./assets/exercises/cadeira-flexora.jpg",
  "./assets/exercises/chest-press.jpg",
  "./assets/exercises/crucifixo-cabo.jpg",
  "./assets/exercises/crucifixo-inverso.jpg",
  "./assets/exercises/desenvolvimento.jpg",
  "./assets/exercises/elevacao-lateral.jpg",
  "./assets/exercises/elevacao-pelvica.jpg",
  "./assets/exercises/extensora.jpg",
  "./assets/exercises/hack.jpg",
  "./assets/exercises/lateral-push.jpg",
  "./assets/exercises/leg-press.jpg",
  "./assets/exercises/mesa-flexora.jpg",
  "./assets/exercises/panturrilha-pe.jpg",
  "./assets/exercises/panturrilha-sentado.jpg",
  "./assets/exercises/prancha.jpg",
  "./assets/exercises/puxada-frontal.jpg",
  "./assets/exercises/puxada-neutra.jpg",
  "./assets/exercises/remada-apoiada.jpg",
  "./assets/exercises/remada-baixa.jpg",
  "./assets/exercises/remada-unilateral.jpg",
  "./assets/exercises/rosca-alternada.jpg",
  "./assets/exercises/rosca-direta.jpg",
  "./assets/exercises/rosca-martelo.jpg",
  "./assets/exercises/stiff.jpg",
  "./assets/exercises/supino-inclinado-maquina.jpg",
  "./assets/exercises/supino-inclinado.jpg",
  "./assets/exercises/supino-reto.jpg",
  "./assets/exercises/triceps-corda.jpg",
  "./assets/exercises/triceps-polia.jpg",
  "./assets/logo-85.png",
  "./assets/splash-logo.webp",
  "./assets/splash-swoosh.webp",
  "./assets/training.jpg",
  "./favicon.png",
  "./food-search.js",
  "./icon-192-v2.png",
  "./icon-192.png",
  "./icon-512-v2.png",
  "./icon-512.png",
  "./index.html",
  "./interval-timer.js",
  "./lib/exercises.js",
  "./lib/foods.js",
  "./lib/hydration.js",
  "./lib/programs.js",
  "./lib/spotify.js",
  "./lib/taco.js",
  "./lib/training.js",
  "./liquid-nav.js",
  "./manifest.webmanifest",
  "./motion.js",
  "./offline.js",
  "./spotify.js",
  "./styles.css",
  "./workout-tools.js"
];
self.addEventListener('install', event => {
  // 'reload' skips the HTTP cache, so a new version never mixes in stale files.
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(OFFLINE_FILES.map(file => new Request(file, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('projeto85-app-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    // Open the app from the saved copy right away, even on a weak signal; a new version is
    // downloaded in the background by the service worker update and used on the next launch.
    const path = new URL(event.request.url).pathname, home = new URL('./', self.location).pathname;
    event.respondWith(path === home || path === `${home}index.html`
      ? caches.match('./index.html').then(hit => hit || fetch(event.request))
      : fetch(event.request).catch(() => caches.match('./index.html')));
    return;
  }
  // Cache-first; media that was not precached is stored the first time it loads.
  event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request).then(response => {
    if (response.ok && new URL(event.request.url).pathname.includes('/assets/')) {
      const copy = response.clone();
      // A separate cache survives app updates (only projeto85-app-* caches are cleared).
      caches.open('projeto85-media').then(cache => cache.put(event.request, copy));
    }
    return response;
  })));
});

// Tapping the rest notification brings the open app back to the front.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const client = list.find(c => 'focus' in c);
    return client ? client.focus() : self.clients.openWindow('./');
  }));
});
