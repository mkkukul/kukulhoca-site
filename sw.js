/* Kukul Hoca Koçluk — service worker (kh-pwa-v1)
   Navigasyon: önce ağ, olmazsa offline.html.
   Apps Script / Google API ve tüm POST istekleri asla önbelleğe alınmaz.
   Yalnızca aynı kökendeki statik dosyalar önbelleğe alınır. */
var CACHE = 'kh-pwa-v1';
var OFFLINE_URL = '/offline.html';
var PRECACHE = [
  '/',
  '/offline.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon.png'
];

function isGoogleApi(url) {
  try {
    var u = new URL(url);
    var h = u.hostname;
    if (h === 'script.google.com' || h.endsWith('.script.google.com')) return true;
    if (h === 'script.googleusercontent.com' || h.endsWith('.googleusercontent.com')) return true;
    if (u.pathname.indexOf('/macros/') !== -1) return true;
    return false;
  } catch (e) {
    return true;
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  if (isGoogleApi(req.url)) return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  var isNav = req.mode === 'navigate' ||
    (req.destination === 'document') ||
    ((req.headers.get('accept') || '').indexOf('text/html') !== -1 && url.pathname === '/');

  if (isNav) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match(OFFLINE_URL);
        });
      })
    );
    return;
  }

  var staticFile = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|webmanifest|woff2?|ttf|txt)$/i.test(url.pathname)
    || url.pathname === '/manifest.webmanifest';
  if (!staticFile) return;

  event.respondWith(
    caches.match(req).then(function (cached) {
      var fetched = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return cached; });
      return cached || fetched;
    })
  );
});
