const CACHE_NAME = 'reino-madie-final-v2';
const ASSETS = [
  './', './index.html', './style.css', './config.js', './game.js',
  './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png',
  './assets/madie_back.png', './assets/madie_front.png', './assets/madie_left_idle.png',
  './assets/madie_left_walk.png', './assets/madie_right_idle.png', './assets/madie_right_walk.png',
  './assets/madie_portrait.png', './assets/jd_portrait.png', './assets/jd_sheet.png',
  './assets/jd_sprite.png', './assets/madie_sheet.png', './assets/madie_sprite.png',
  './assets/message_star.png', './assets/secret_wish_stone.png', './assets/final_eclipse_image.png',
  './assets/el_reino_de_madie_icon.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(hit => hit || fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match('./index.html')))
  );
});
