/* Kukul Hoca Koçluk — service worker (kh-pwa-v21b)
   Navigasyon (HTML): önce ağ; ağ 3,5 sn içinde yanıt vermezse son kayıtlı sayfa hemen açılır (arkada güncellenir); hiç yoksa offline.html.
   Çekirdek dosyalar kurulumda önbelleğe alınır. Sürüm adlı büyük dosyalar (SheetJS xlsx-0.20.3, Chart.js 4.4.1) ve Hedef küçük önizlemeleri
   (img/hedef/thumb/) ilk kullanımda önbelleğe alınır ve sonra önbellekten açılır. Diğer statik dosyalar: önbellek + arkada tazele.
   Apps Script / Google API ve tüm POST istekleri asla önbelleğe alınmaz. Yalnızca aynı kökendeki dosyalar önbelleğe alınır.
   v21b: Faz 2 sunucu senkronizasyonu + kontrollü güncelleme + thumb runtime önbelleği. */
var CACHE = 'kh-pwa-v23c';
var NAV_TIMEOUT_MS = 3500;
var OFFLINE_URL = '/offline.html';
var PRECACHE = [
  '/',
  '/css/v23-app.css?v=23',
  '/offline.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon.png',
  '/logo-kh-256.png',
  '/logo-kh-white-256.png',
  '/img/kasaba.webp',
  '/chart-4.4.1.umd.js'
];
var VERSIONED = /\/(?:xlsx-0\.20\.3\.full\.min\.js|chart-4\.4\.1\.umd\.js)$/;

function isGoogleApi(url) {
  try {
    var u = new URL(url);
    var h = u.hostname;
    if (h === 'script.google.com' || h.endsWith('.script.google.com')) return true;
    if (h === 'script.googleusercontent.com' || h.endsWith('.googleusercontent.com')) return true;
    if (u.pathname.indexOf('/macros/') !== -1) return true;
    if (h === 'ewhpvilramiopqsaletd.supabase.co' || h.endsWith('.supabase.co')) return true;
    return false;
  } catch (e) {
    return true;
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(PRECACHE); })
  );
});

self.addEventListener('message', function (event) {
  if (event && event.data && (event.data === 'SKIP_WAITING' || event.data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
      if (self.clients.openWindow) return self.clients.openWindow('/?source=bildirim');
    })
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

  /* sürüm adlı büyük dosyalar ve Hedef küçük önizlemeleri: önbellekte varsa oradan, yoksa ağdan alıp sakla */
  if (VERSIONED.test(url.pathname) || url.pathname.indexOf('/img/hedef/thumb/') === 0) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {}); }
          return res;
        });
      })
    );
    return;
  }

  /* Faz 5c: /tema/*.js dosyaları precache'e girmez; ilk kullanımda stale-while-revalidate ile önbelleğe alınır */
  if (url.pathname.indexOf('/tema/') === 0 && /\.js$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        var fetched = fetch(req).then(function (res) {
          if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {}); }
          return res;
        }).catch(function () { return cached; });
        return cached || fetched;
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
