'use strict';

const scope = self.registration.scope;
const cachePrefix = `focusflow:${scope}:`;
const cacheName = `${cachePrefix}8`;
const home = new URL('./', scope).href;
const index = new URL('index.html', scope).href;
const assets = new Set(
    [
        './',
        'style.css',
        'theme.js',
        'config.js',
        'app.js',
        'cloud.js',
        'device.js',
        'pwa.js',
        'manifest.webmanifest',
        'icons/focusflow-192.png',
        'icons/focusflow-512.png',
        'icons/focusflow-maskable.png'
    ].map((path) => new URL(path, scope).href)
);

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(cacheName);
            await cache.addAll([...assets].map((url) => new Request(url, {cache: 'reload'})));
        })()
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const names = await caches.keys();
            await Promise.all(
                names
                    .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
                    .map((name) => caches.delete(name))
            );
            await self.clients.claim();
        })()
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') {
        return;
    }
    const url = new URL(event.request.url);
    const location = `${url.origin}${url.pathname}`;
    const navigation = event.request.mode === 'navigate' && [home, index].includes(location);
    if (!navigation && !assets.has(url.href)) {
        return;
    }

    event.respondWith(
        (async () => {
            const cache = await caches.open(cacheName);
            const key = navigation ? home : url.href;
            try {
                const response = await fetch(event.request);
                if (response.ok) {
                    if (!url.search && !response.redirected) {
                        try {
                            await cache.put(key, response.clone());
                        } catch (error) {
                            console.warn('FocusFlow could not update the offline cache.', error);
                        }
                    }
                    return response;
                }
                return (await cache.match(key)) || response;
            } catch {
                return (await cache.match(key)) || Response.error();
            }
        })()
    );
});
