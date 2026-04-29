// ========== ПОДКЛЮЧЕНИЕ К СЕРВЕРУ ==========
const socket = io('http://localhost:3001');

// DOM элементы
const contentDiv = document.getElementById('app-content');
const homeBtn = document.getElementById('home-btn');
const aboutBtn = document.getElementById('about-btn');

// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// VAPID-ключ (скопируй из server.js)
const VAPID_PUBLIC_KEY = 'BCHxq1scNIrTRt9RC7pQv9SEkypSvS8gUPed7ce2qZuny-gQ9PDYCr3oSaP7d8b1_JZp4PAgkLSqvz2M-zlwi9M'; // ЗАМЕНИ НА СВОЙ

// ========== PUSH-ПОДПИСКА (как было) ==========
async function subscribeToPush() {
  console.log('▶️ subscribeToPush вызвана');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
    await fetch('http://localhost:3001/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription)
    });
    console.log('✅ Подписка на push отправлена');
  } catch (err) {
    console.error('❌ Ошибка подписки:', err);
  }
}

async function unsubscribeFromPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await fetch('http://localhost:3001/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint })
      });
      await subscription.unsubscribe();
      console.log('✅ Отписка выполнена');
    }
  } catch (err) {
    console.error('❌ Ошибка отписки:', err);
  }
}

// ========== ОБРАБОТЧИКИ WEBHOOKS ==========
socket.on('taskAdded', (task) => {
  console.log('📢 Задача от другого клиента:', task);
  const notification = document.createElement('div');
  notification.className = 'notification-toast';
  notification.innerHTML = `<strong>✨ Новая задача!</strong><br>${escapeHtml(task.text)}`;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 4000);
  if (document.getElementById('notes-list')) loadNotes();
});

// ========== ОСНОВНАЯ ЛОГИКА ПРИЛОЖЕНИЯ ==========
function setActiveButton(activeId) {
  if (homeBtn && aboutBtn) {
    homeBtn.classList.remove('active');
    aboutBtn.classList.remove('active');
    document.getElementById(activeId).classList.add('active');
  }
}

async function loadContent(page) {
  console.log('Загружаем страницу:', page);
  try {
    const response = await fetch(`/content/${page}.html`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    contentDiv.innerHTML = html;
    if (page === 'home') initNotes();
  } catch (err) {
    console.error('Ошибка загрузки:', err);
    contentDiv.innerHTML = `<p style="color:red">❌ Ошибка загрузки ${page}</p>`;
  }
}

function initNotes() {
  // Форма для быстрой заметки
  const form = document.getElementById('note-form');
  const input = document.getElementById('note-input');
  
  // Форма для напоминания
  const reminderForm = document.getElementById('reminder-form');
  const reminderText = document.getElementById('reminder-text');
  const reminderTime = document.getElementById('reminder-time');
  
  const list = document.getElementById('notes-list');
  
  if (!list) return;
  
  function loadNotes() {
    const notes = JSON.parse(localStorage.getItem('notes') || '[]');
    if (notes.length === 0) {
      list.innerHTML = '<li class="empty-notes">📭 Пока нет заметок</li>';
      return;
    }
    list.innerHTML = notes.map((note, index) => {
      let reminderHtml = '';
      if (note.reminder) {
        const date = new Date(note.reminder);
        reminderHtml = `<br><small style="color:#e67e22;">⏰ Напоминание: ${date.toLocaleString()}</small>`;
      }
      return `
        <li class="note-item">
          <div>
            <strong>${escapeHtml(note.text)}</strong>
            ${reminderHtml}
            <small style="display:block; color:#888;">${note.datetime || ''}</small>
          </div>
          <button class="delete-btn" data-index="${index}">❌</button>
        </li>
      `;
    }).join('');
    
    document.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(btn.dataset.index);
        deleteNote(index);
      });
    });
  }
  
  function saveNotes(notes) {
    localStorage.setItem('notes', JSON.stringify(notes));
    loadNotes();
  }
  
  function getNotes() {
    return JSON.parse(localStorage.getItem('notes') || '[]');
  }
  
  function addSimpleNote(text) {
    const notes = getNotes();
    const newNote = {
      id: Date.now(),
      text: text,
      datetime: new Date().toLocaleString()
    };
    notes.push(newNote);
    saveNotes(notes);
    socket.emit('newTask', { text: text, datetime: newNote.datetime });
  }
  
  function addReminder(text, reminderTimestamp) {
    const notes = getNotes();
    const reminderId = Date.now();
    const newNote = {
      id: reminderId,
      text: text,
      datetime: new Date().toLocaleString(),
      reminder: reminderTimestamp
    };
    notes.push(newNote);
    saveNotes(notes);
    
    // Отправляем на сервер для планирования push
    socket.emit('newReminder', {
      id: reminderId,
      text: text,
      reminderTime: reminderTimestamp
    });
    
    console.log(`⏰ Напоминание запланировано на ${new Date(reminderTimestamp).toLocaleString()}`);
  }
  
  function deleteNote(index) {
    const notes = getNotes();
    notes.splice(index, 1);
    saveNotes(notes);
  }
  
  // Обработка быстрой заметки
  if (form && input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (text) {
        addSimpleNote(text);
        input.value = '';
      }
    });
  }
  
  // Обработка напоминания
  if (reminderForm && reminderText && reminderTime) {
    reminderForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = reminderText.value.trim();
      const timeStr = reminderTime.value;
      if (!text || !timeStr) return;
      
      const reminderTimestamp = new Date(timeStr).getTime();
      if (reminderTimestamp <= Date.now()) {
        alert('❌ Время напоминания должно быть в будущем');
        return;
      }
      
      addReminder(text, reminderTimestamp);
      reminderText.value = '';
      reminderTime.value = '';
    });
  }
  
  loadNotes();
}

// Навигация
if (homeBtn && aboutBtn) {
  homeBtn.addEventListener('click', () => {
    setActiveButton('home-btn');
    loadContent('home');
  });
  aboutBtn.addEventListener('click', () => {
    setActiveButton('about-btn');
    loadContent('about');
  });
}

loadContent('home');

// ========== РЕГИСТРАЦИЯ SERVICE WORKER И PUSH ==========
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js');
      console.log('✅ ServiceWorker зарегистрирован');
      
      const enableBtn = document.getElementById('enable-push');
      const disableBtn = document.getElementById('disable-push');
      
      if (enableBtn && disableBtn) {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          enableBtn.style.display = 'none';
          disableBtn.style.display = 'inline-block';
        }
        
        enableBtn.addEventListener('click', async () => {
          if (Notification.permission === 'denied') {
            alert('⚠️ Уведомления запрещены');
            return;
          }
          if (Notification.permission === 'default') {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
              alert('⚠️ Необходимо разрешить уведомления');
              return;
            }
          }
          await subscribeToPush();
          enableBtn.style.display = 'none';
          disableBtn.style.display = 'inline-block';
        });
        
        disableBtn.addEventListener('click', async () => {
          await unsubscribeFromPush();
          disableBtn.style.display = 'none';
          enableBtn.style.display = 'inline-block';
        });
      }
    } catch (err) {
      console.error('❌ Ошибка регистрации SW:', err);
    }
  });
}

// Установка PWA
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const installBtn = document.createElement('button');
  installBtn.textContent = '📲 Установить приложение';
  installBtn.style.cssText = 'position: fixed; bottom: 20px; right: 20px; background: #4caf50; color: white; border: none; border-radius: 8px; padding: 10px 20px; cursor: pointer; z-index: 1000;';
  installBtn.onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.remove();
    }
  };
  document.body.appendChild(installBtn);
});