// DOM элементы
const form = document.getElementById('note-form');
const input = document.getElementById('note-input');
const list = document.getElementById('notes-list');

// Загрузка заметок из localStorage
function loadNotes() {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  if (notes.length === 0) {
    list.innerHTML = '<li style="color: #888;">Пока нет заметок. Добавьте первую!</li>';
    return;
  }
  list.innerHTML = notes.map((note, index) => `
    <li style="background: #f8f9fa; margin: 0.5rem 0; padding: 0.75rem; border-radius: 8px; display: flex; justify-content: space-between; align-items: center;">
      <span>${escapeHtml(note)}</span>
      <button class="delete-btn" data-index="${index}" style="background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer; padding: 5px 10px;">❌ Удалить</button>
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
  return str.replace(/[&<>]/g, function(m) {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    return m;
  });
}

function addNote(text) {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  notes.push(text);
  localStorage.setItem('notes', JSON.stringify(notes));
  loadNotes();
}

function deleteNote(index) {
  const notes = JSON.parse(localStorage.getItem('notes') || '[]');
  notes.splice(index, 1);
  localStorage.setItem('notes', JSON.stringify(notes));
  loadNotes();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) {
    addNote(text);
    input.value = '';
  }
});

loadNotes();

// Регистрация Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js');
      console.log('✅ ServiceWorker зарегистрирован:', registration.scope);
      
      // Проверяем, установлено ли приложение
      if (window.matchMedia('(display-mode: standalone)').matches) {
        console.log('📱 Приложение запущено в режиме PWA');
      }
    } catch (err) {
      console.error('❌ Ошибка регистрации ServiceWorker:', err);
    }
  });
}

// Отслеживаем событие установки PWA
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  console.log('💡 Можно установить приложение');
  
  // Можно показать кнопку установки
  const installBtn = document.createElement('button');
  installBtn.textContent = '📲 Установить приложение';
  installBtn.style.cssText = 'position: fixed; bottom: 20px; right: 20px; background: #4caf50; color: white; border: none; border-radius: 8px; padding: 10px 20px; cursor: pointer; z-index: 1000;';
  installBtn.onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`Результат установки: ${outcome}`);
      deferredPrompt = null;
      installBtn.remove();
    }
  };
  document.body.appendChild(installBtn);
});