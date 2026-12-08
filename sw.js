/* Sigma Desk — service worker
   앱 셸과 KaTeX를 미리 캐시해 오프라인에서도 수식이 그대로 보이게 한다. */
const CACHE = 'sigma-desk-v2';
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
            // 한 파일이라도 404/네트워크 실패면 addAll 은 통째로 실패해
            // 서비스워커가 영영 설치되지 않는다. 파일별로 실패를 견딘다.
            .then((cache) => Promise.all(
                PRECACHE.map((url) => cache.add(url).catch(() => null))
            ))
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
