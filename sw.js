var VERSION = "2bd28de885f6", EXT = ["https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js","https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js","https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap","https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"];
/* Offline copy of the Stockbridge cabin site, so it opens at the cabin with no signal.
   publish_site.sh puts one line above this one: VERSION (a hash of the published pages) and EXT (the outside files the pages load:
   three.js and the font stylesheets). A new VERSION makes the browser install this worker again, which downloads every page afresh
   into a new cache and then drops the old one. Pages are always served from the cache, so a visit never waits on a weak signal;
   a newly published version shows on the visit after it has downloaded (the page offers a reload when it is ready). */
var CACHE = 'sbc-' + VERSION, SCOPE = self.registration.scope;
var PAGES = ['./', 'electrical-plan.html', 'building-notes.html', 'floor-plan.html', 'cabinet-wall.html', 'cabinet-wall.svg'];

function get(u, opts) { return fetch(u, opts).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r; }); }

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    var own = PAGES.map(function (u) { return get(new Request(u, { cache: 'reload' })).then(function (r) { return c.put(new URL(u, SCOPE).href, r); }); });
    var ext = EXT.map(function (u) {
      return get(u, { mode: 'cors' }).then(function (r) {
        if (u.indexOf('fonts.googleapis.com') < 0) return c.put(u, r);
        return r.clone().text().then(function (css) {                 /* a font stylesheet: fetch the font files it names too (a missing font is not worth failing over) */
          var files = css.match(/https:\/\/fonts\.gstatic\.com[^)'"\s]+/g) || [];
          return Promise.all(files.map(function (f) { return get(f, { mode: 'cors' }).then(function (fr) { return c.put(f, fr); }).catch(function () {}); }));
        }).then(function () { return c.put(u, r); });
      });
    });
    return Promise.all(own.concat(ext));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return k.indexOf('sbc-') === 0 && k !== CACHE ? caches.delete(k) : null; }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var q = e.request; if (q.method !== 'GET') return;
  var u = new URL(q.url), own = u.origin === self.location.origin, key = q.url;
  if (own) {                                                          /* our pages: ignore ?admin and the like, and index.html is the front page */
    if (u.href.indexOf(SCOPE) !== 0) return;
    key = u.origin + u.pathname.replace(/index\.html$/, '');
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (hit) {
      if (hit) return hit;
      return fetch(q).then(function (r) {                             /* a font file the stylesheet did not list: keep it once it has been fetched */
        if (r.ok && u.hostname === 'fonts.gstatic.com') c.put(key, r.clone());
        return r;
      });
    });
  }));
});
