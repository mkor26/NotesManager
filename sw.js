const CACHE_NAME = 'notes-cache-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/manifest.json',
  'https://unpkg.com/chota@latest'
];

// Установка: кэшируем статические ресурсы
self.addEventListener('install', event => {
  console.log('[SW] Установка');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Кэшируем ресурсы');
        return cache.addAll(ASSETS);
      })
      .then(() => self.skipWaiting()) // Активируем сразу
  );
});

// Активация: удаляем старые кэши
self.addEventListener('activate', event => {
  console.log('[SW] Активация');
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME)
          .map(key => {
            console.log('[SW] Удаляем старый кэш:', key);
            return caches.delete(key);
          })
      );
    }).then(() => self.clients.claim()) // Перехватываем контроль над страницами
  );
});

// Fetch: сначала ищем в кэше, потом в сети
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        if (response) {
          console.log('[SW] Из кэша:', event.request.url);
          return response;
        }
        console.log('[SW] Из сети:', event.request.url);
        return fetch(event.request).then(fetchResponse => {
          // Не кэшируем небезопасные запросы (например, с токенами)
          if (!fetchResponse || fetchResponse.status !== 200 || fetchResponse.type !== 'basic') {
            return fetchResponse;
          }
          const responseToCache = fetchResponse.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseToCache);
          });
          return fetchResponse;
        });
      })
      .catch(() => {
        // Можно вернуть fallback-страницу, но у нас всё в кэше
        console.warn('[SW] Нет сети и нет кэша для:', event.request.url);
        return new Response('Вы офлайн, но эта страница не закэширована', {
          status: 503,
          statusText: 'Service Unavailable'
        });
      })
  );
});