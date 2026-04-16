// Упрощённый Service Worker только для push-уведомлений
const CACHE_NAME = 'simple-cache-v1';

// Минимальный набор файлов для кэша (только самое важное)
const ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/manifest.json'
];

self.addEventListener('install', event => {
  console.log('[SW] Установка');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Кэшируем основные файлы');
        return cache.addAll(ASSETS).catch(err => {
          console.error('[SW] Ошибка кэширования:', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  console.log('[SW] Активация');
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  // Просто берём из сети, не заморачиваемся с кэшем
  event.respondWith(fetch(event.request));
});

// ========== ГЛАВНОЕ: ОБРАБОТЧИК PUSH ==========
self.addEventListener('push', (event) => {
  console.log('[SW] Получено push-уведомление!', event);
  
  let title = '📝 Новая заметка';
  let body = 'Кто-то добавил новую заметку';
  
  if (event.data) {
    try {
      const data = event.data.json();
      title = data.title || title;
      body = data.body || body;
    } catch (e) {
      body = event.data.text();
    }
  }
  
  const options = {
    body: body,
    icon: '/icons/smooth_heart_128.png',
    badge: '/icons/smooth_heart_48.png',
    vibrate: [200, 100, 200]
  };
  
  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Клик по уведомлению');
  event.notification.close();
  event.waitUntil(
    clients.openWindow('/')
  );
});