// Mori Matcha Studio service worker.
// - Pre-caches the Studio shell so This Week and the calendar open offline.
// - Pages: network first, then the saved copy, then /offline.html.
// - Static files: saved copy first, refreshed in the background.
// - NEVER caches /api/*, /.netlify/*, the Agents or login pages, or anything
//   cross-origin (Supabase, Nager.Date). Those are private or live-only.
// Bump VERSION when the shell list changes; old caches are deleted on activate.
'use strict';
var VERSION = 'mori-studio-v2';
var SHELL = [
  '/studio.html',
  '/calendar.html',
  '/how-it-works.html',
  '/resources.html',
  '/offline.html',
  '/css/studio.css',
  '/css/cafe-theme.css',
  '/js/cafe-fx.js',
  '/img/doodles.svg',
  '/js/studio-core.js',
  '/js/holidays.js',
  '/js/studio.js',
  '/js/calendar.js',
  '/js/pwa.js',
  '/content/events.json',
  '/content/calendar.json',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/fonts/bagel-fat-one-latin-400-normal.woff2',
  '/fonts/fraunces-latin-400-italic.woff2',
  '/fonts/fraunces-latin-300-normal.woff2',
  '/fonts/fraunces-latin-600-normal.woff2',
  '/fonts/caveat-brush-latin-400-normal.woff2',
  '/fonts/courier-prime-latin-400-normal.woff2',
  '/fonts/courier-prime-latin-700-normal.woff2',
];
var NEVER = [/^\/api\//, /^\/\.netlify\//, /^\/agents\.html$/, /^\/login\.html$/, /^\/sw\.js$/];
var PAGES = { '/studio.html': 1, '/calendar.html': 1, '/how-it-works.html': 1, '/resources.html': 1, '/offline.html': 1 };

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function pageKey(url) {
  var p = url.pathname;
  if (p === '/studio' || p === '/studio/') return '/studio.html';
  if (p === '/calendar') return '/calendar.html';
  if (p === '/how-it-works') return '/how-it-works.html';
  if (p === '/resources') return '/resources.html';
  return p;
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some(function (re) { return re.test(url.pathname); })) {
    if (req.mode === 'navigate') {
      event.respondWith(fetch(req).catch(function () { return caches.match('/offline.html'); }));
    }
    return;
  }

  if (req.mode === 'navigate') {
    var key = pageKey(url);
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok && PAGES[key]) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(key, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(key).then(function (hit) { return hit || caches.match('/offline.html'); });
      })
    );
    return;
  }

  if (/^\/content\/.+\.json$/.test(url.pathname)) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(url.pathname, copy); }); }
        return res;
      }).catch(function () { return caches.match(url.pathname); })
    );
    return;
  }

  if (SHELL.indexOf(url.pathname) !== -1) {
    event.respondWith(
      caches.open(VERSION).then(function (c) {
        return c.match(url.pathname).then(function (hit) {
          var refresh = fetch(req).then(function (res) {
            if (res.ok) c.put(url.pathname, res.clone());
            return res;
          }).catch(function () { return hit; });
          return hit || refresh;
        });
      })
    );
  }
});
