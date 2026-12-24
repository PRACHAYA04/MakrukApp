// Keeps the app working offline. Raise VERSION after changing any file.
const VERSION = 'makruk-5';
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "fonts/anuphan-latin-400-normal.woff2",
  "fonts/anuphan-latin-500-normal.woff2",
  "fonts/anuphan-latin-600-normal.woff2",
  "fonts/anuphan-latin-700-normal.woff2",
  "fonts/anuphan-thai-400-normal.woff2",
  "fonts/anuphan-thai-500-normal.woff2",
  "fonts/anuphan-thai-600-normal.woff2",
  "fonts/anuphan-thai-700-normal.woff2",
  "fonts/chonburi-latin-400-normal.woff2",
  "fonts/chonburi-thai-400-normal.woff2",
  "img/home.webp",
  "img/icon-192.png",
  "img/icon-512.png",
  "img/wood.webp",
  "js/app.js",
  "js/logic.js",
  "js/pieces.js",
  "js/sample.js",
  "js/engine-wasm.js",
  "js/team.js",
  "js/view.js",
  "js/worker.js"
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('makruk-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))); });
