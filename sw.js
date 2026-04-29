const CACHE_NAME = 'notes-cache-v5';

self.addEventListener('install', event => {
  console.log('[SW] Установка');
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  console.log('[SW] Активация');
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  event.respondWith(fetch(event.request));
});

// ========== ОБРАБОТЧИК PUSH-УВЕДОМЛЕНИЙ ==========
self.addEventListener('push', (event) => {
  console.log('[SW] Получен push:', event);
  
  let data = { title: '📝 Уведомление', body: '', reminderId: null };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }
  
  const options = {
    body: data.body,
    icon: '/icons/smooth_heart_128.png',
    badge: '/icons/smooth_heart_48.png',
    vibrate: [200, 100, 200],
    data: { reminderId: data.reminderId },
    requireInteraction: true
  };
  
  // Если есть reminderId — добавляем кнопку "Отложить"
  if (data.reminderId) {
    options.actions = [
      { action: 'snooze', title: '⏰ Отложить на 5 минут' }
    ];
  }
  
  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// ========== ОБРАБОТЧИК КЛИКА ПО УВЕДОМЛЕНИЮ ==========
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Клик по уведомлению, action:', event.action);
  event.notification.close();
  
  if (event.action === 'snooze') {
    const reminderId = event.notification.data.reminderId;
    console.log('[SW] Откладываем напоминание', reminderId);
    
    event.waitUntil(
      fetch(`http://localhost:3001/snooze?reminderId=${reminderId}`, {
        method: 'POST'
      })
      .then(response => {
        if (response.ok) {
          console.log('[SW] Отложено успешно');
          return self.registration.showNotification('⏰ Отложено', {
            body: 'Напоминание перенесено на 5 минут',
            icon: '/icons/smooth_heart_128.png'
          });
        } else {
          console.log('[SW] Ошибка откладывания');
        }
      })
      .catch(err => console.error('[SW] Snooze error:', err))
    );
  } else {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});