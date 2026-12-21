/* Kukul Hoca Koçluk — service worker (kh-pwa-v3, v13; v12 ile aynı davranış, yalnız önbellek adı yenilendi)
   Navigasyon: önce ağ; ağ 3,5 sn içinde yanıt vermezse son kayıtlı sayfa hemen açılır (arkada güncellenir); hiç yoksa offline.html.
   Apps Script / Google API ve tüm POST istekleri asla önbelleğe alınmaz.
   Yalnızca aynı kökendeki statik dosyalar önbelleğe alınır. */
var CACHE = 'kh-pwa-v3';
var NAV_TIMEOUT_MS = 3500;
var OFFLINE_URL = '/offline.html';
var PRECACHE = [
  '/',
  '/offline.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon.png',
  '/logo-kh-256.png',
  '/logo-kh-white-256.png',
  '/chart-4.4.1.umd.js'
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

  var isApp = url.pathname === '/' || url.pathname === '/index.html';
  if (isNav && !isApp) {
    event.respondWith(
      fetch(req).catch(function () {
        return caches.match(req).then(function (cached) { return cached || caches.match(OFFLINE_URL); });
      })
    );
    return;
  }
  if (isNav) {
    event.respondWith(new Promise(function (resolve) {
      var settled = false;
      var net = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('/', copy); }).catch(function () {});
        }
        return res;
      });
      var fallback = function () {
        return caches.match('/');
      };
      var timer = setTimeout(function () {
        fallback().then(function (c) { if (c && !settled) { settled = true; resolve(c); } });
      }, NAV_TIMEOUT_MS);
      net.then(function (res) { clearTimeout(timer); if (!settled) { settled = true; resolve(res); } })
        .catch(function () {
          clearTimeout(timer);
          fallback().then(function (c) { if (!settled) { settled = true; resolve(c || caches.match(OFFLINE_URL)); } });
        });
    }));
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
