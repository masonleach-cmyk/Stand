// Stand Test — offline cache for the test copy in this folder only.
// It shares a web address with the everyday Stand, so it only ever reads and
// clears caches whose names start with 'stand-test-'.
// Bump CACHE when you change any file, or browsers will keep serving the old one.
const CACHE = 'stand-test-v2';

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
  './pdf.worker.min.js',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  ...WORK_DETAILS_FILES
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Cache entries one at a time so a single failure doesn't abort the install.
    await Promise.all(SHELL.map(u => c.add(u).catch(err => console.warn('skip', u, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('stand-test-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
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
      if (res && (res.ok || res.type === 'opaque')) {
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
