// ========== ПОДКЛЮЧЕНИЕ К СЕРВЕРУ ==========
const socket = io('http://localhost:3001');

// DOM элементы
const contentDiv = document.getElementById('app-content');
const homeBtn = document.getElementById('home-btn');
const aboutBtn = document.getElementById('about-btn');

// Переменные для заметок
let form = null;
let input = null;
let list = null;

// ========== ФУНКЦИИ ДЛЯ PUSH-УВЕДОМЛЕНИЙ ==========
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

// ВАШ ПУБЛИЧНЫЙ VAPID-КЛЮЧ (скопируйте из терминала)
const VAPID_PUBLIC_KEY = 'BDVxFW5Vo8hPL6XYuTUmfq8SzPTO4O6kqiVPYrNg93x6hXogmo_PK81h3hyDAZTgB5aw1j5OCiTwaTeJB3fWFCs'
async function subscribeToPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.log('Push не поддерживается');
    return;
  }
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
  
  // Показываем всплывающее уведомление
  const notification = document.createElement('div');
  notification.className = 'notification-toast';
  notification.innerHTML = `
    <strong>✨ Новая задача!</strong><br>
    ${escapeHtml(task.text)}
    <small style="display:block; font-size:0.8rem; opacity:0.8;">${task.datetime || ''}</small>
  `;
  document.body.appendChild(notification);
  setTimeout(() => notification.remove(), 4000);
  
  // Обновляем список заметок, если мы на главной странице
  if (document.getElementById('notes-list')) {
    loadNotes();
  }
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
  form = document.getElementById('note-form');
  input = document.getElementById('note-input');
  list = document.getElementById('notes-list');
  if (!form) return;
  loadNotes();
  form.addEventListener('submit', handleAddNote);
}

function loadNotes() {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  if (notes.length === 0) {
    list.innerHTML = '<li class="empty-notes">📭 Пока нет заметок</li>';
    return;
  }
  list.innerHTML = notes.map((note, index) => `
    <li class="note-item">
      <span><strong>${escapeHtml(note.text)}</strong><br><small style="color:#888">${note.datetime || ''}</small></span>
      <button class="delete-btn" data-index="${index}">❌ Удалить</button>
    </li>
  `).join('');
  
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const index = parseInt(btn.dataset.index);
      deleteNote(index);
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function addNote(text) {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  const newNote = {
    id: Date.now(),
    text: text,
    datetime: new Date().toLocaleString()
  };
  notes.push(newNote);
  localStorage.setItem('notes', JSON.stringify(notes));
  loadNotes();
  
  // 🔥 ОТПРАВЛЯЕМ СОБЫТИЕ НА СЕРВЕР
  socket.emit('newTask', { text: text, datetime: newNote.datetime });
  console.log('📤 Отправлено событие newTask:', text);
}

function deleteNote(index) {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  notes.splice(index, 1);
  localStorage.setItem('notes', JSON.stringify(notes));
  loadNotes();
}

function handleAddNote(e) {
  e.preventDefault();
  const text = input.value.trim();
  if (text) {
    addNote(text);
    input.value = '';
  }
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
        // Проверяем, есть ли уже подписка
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          enableBtn.style.display = 'none';
          disableBtn.style.display = 'inline-block';
        }
        
        enableBtn.addEventListener('click', async () => {
          if (Notification.permission === 'denied') {
            alert('⚠️ Уведомления запрещены. Разрешите их в настройках браузера.');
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