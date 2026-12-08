/* Sigma Desk — service worker
   앱 셸과 KaTeX를 미리 캐시해 오프라인에서도 수식이 그대로 보이게 한다. */
const CACHE = 'sigma-desk-v1';
const PRECACHE = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './assets/data.js',
    './manifest.webmanifest',
    './vendor/katex/katex.min.css',
    './vendor/katex/katex.min.js',
    './icons/icon-192.png',
    './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(PRECACHE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') { return; }

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) { return; }

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                    return response;
                })
                .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
        );
        return;
    }

    event.respondWith(
        caches.match(request).then((hit) => {
            if (hit) { return hit; }
            return fetch(request).then((response) => {
                if (response && response.status === 200 && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                }
                return response;
            });
        })
    );
});
