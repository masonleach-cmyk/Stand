// Stand Test — offline cache for the test copy in this folder only.
// Bump CACHE when you change any file, or browsers will keep serving the old one.
const CACHE = 'stand-test-v4';
// Stand and Stand Test share a web address, so each only ever reads and clears
// its own caches, the ones whose names start like this.
const MINE = 'stand-test-v';
const LAST_WITHOUT_RELOAD = 3;     // later versions start over on an update by themselves

// The composer prose that used to live inline in index.html now ships as its
// own file per composer, fetched lazily. Listed here too so the very first
// install still leaves the whole app usable offline, same as before.
const WORK_DETAILS_FILES = [
  'ludwig-van-beethoven', 'frederic-chopin', 'claude-debussy',
  'wolfgang-amadeus-mozart', 'sergei-rachmaninoff', 'alexander-scriabin',
  'franz-schubert', 'robert-schumann', 'franz-liszt',
  'johann-sebastian-bach', 'johannes-brahms', 'maurice-ravel',
  'sergei-prokofiev'
].map(slug => `../${slug}.json`);

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './pdf.min.js',
  './pdf.worker.min.js',
  './pdf-lib.min.js',
  ...WORK_DETAILS_FILES
];

let begun = 0;
self.addEventListener('install', e => {
  begun = Date.now();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Cache entries one at a time so a single failure doesn't abort the install,
    // and past the browser's own cache, which may still hold the last version.
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(err => console.warn('skip', u, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(k => k.startsWith(MINE) && k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    // Pages from before Stand could start over on an update by itself get a
    // nudge here, if this one moved in quickly enough to still be the launch.
    // Not waited for: the page can't load until this step is finished.
    if (begun && Date.now() - begun < 10000 && old.some(k => +k.slice(MINE.length) <= LAST_WITHOUT_RELOAD)) {
      const pages = await self.clients.matchAll({ type: 'window' });
      for (const p of pages) p.navigate(p.url).catch(() => {});
    }
  })());
});

// Cache first, since none of these change while you're playing. Network
// responses refresh the cache in the background for the next launch.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  e.respondWith((async () => {
    const own = await caches.open(CACHE);
    const cached = await own.match(req, { ignoreVary: true });
    const fetching = fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        own.put(req, copy).catch(() => {});
      }
      return res;
    }).catch(() => null);

    if (cached) return cached;

    const fresh = await fetching;
    if (fresh) return fresh;

    // Offline with nothing cached: for a page request, fall back to the app itself.
    if (req.mode === 'navigate') {
      const shell = await own.match('./index.html', { ignoreVary: true });
      if (shell) return shell;
    }
    return new Response('Offline and not cached.', { status: 503, statusText: 'Offline' });
  })());
});
