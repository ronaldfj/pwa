/* Service worker: la app funciona sin conexión.
   - HTML: red primero (siempre la versión nueva), caché si no hay red.
   - Resto de la app, SDK de Firebase y fuentes: caché primero.
   - Firestore y Auth NUNCA se interceptan: llevan datos del usuario.
   Al cambiar cualquier archivo de la app, sube CACHE (fenix-v7-N → N+1) o
   los dispositivos siguen con la versión vieja. Si agregas un archivo,
   súmalo a SHELL. "Acerca de" muestra la versión leyendo este nombre
   (fenix-v7-N → 7.N): conserva ese formato. */

const CACHE = 'fenix-v7-3';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './icons/icon-192.png', './icons/icon-512.png', './icons/fenix-icon.svg',
  './js/app.js', './js/affirmations.js', './js/backup.js', './js/content.js', './js/dates.js',
  './js/device.js', './js/engine.js', './js/firebase.js', './js/goals.js', './js/local-backups.js',
  './js/migrations.js', './js/store.js',
  './js/ui/area-wheel.js', './js/ui/celebration.js', './js/ui/dom.js', './js/ui/fenix-art.js', './js/ui/router.js',
  './js/views/about.js', './js/views/achievements.js', './js/views/actions.js', './js/views/choose-actions.js', './js/views/goals.js', './js/views/login.js',
  './js/views/morning-ritual.js', './js/views/night-ritual.js', './js/views/onboarding.js',
  './js/views/ritual-close.js', './js/views/settings.js', './js/views/substitute.js', './js/views/today.js',
  './js/views/weekly-review.js', './js/views/your-data.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Solo lo propio de la app y sus recursos estáticos de CDN. /__/ son rutas
// reservadas de Firebase (handler de auth) y no se interceptan.
function isCacheable(url){
  const own = url.origin === self.location.origin && !url.pathname.startsWith('/__/');
  const cdn = (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))
    || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  return own || cdn;
}

function isPage(request){
  return request.mode === 'navigate' || request.destination === 'document'
    || request.url.endsWith('index.html') || request.url.endsWith('/');
}

function networkFirst(request){
  return fetch(request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(request, copy));
    return res;
  }).catch(() => caches.match(request).then(r => r || caches.match('./index.html') || caches.match('./')));
}

function cacheFirst(request){
  return caches.match(request).then(cached => cached || fetch(request).then(res => {
    if(res.ok){ const copy = res.clone(); caches.open(CACHE).then(c => c.put(request, copy)); }
    return res;
  }));
}

self.addEventListener('fetch', e => {
  // La Cache API solo admite GET; Auth y Firestore usan POST en sus canales.
  if(e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if(!isCacheable(url)) return;
  e.respondWith(isPage(e.request) ? networkFirst(e.request) : cacheFirst(e.request));
});
