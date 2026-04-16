const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const webpush = require('web-push');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

// ========== ВСТАВЬТЕ ВАШИ VAPID-КЛЮЧИ СЮДА ==========
const vapidKeys = {
  publicKey: 'BDVxFW5Vo8hPL6XYuTUmfq8SzPTO4O6kqiVPYrNg93x6hXogmo_PK81h3hyDAZTgB5aw1j5OCiTwaTeJB3fWFCs',
  privateKey: 'tFPN-OEmENXwRCck6PIj6rb5CyD9cfi0Sb3q3kBSgs0'
};
// ====================================================

webpush.setVapidDetails(
  'mailto:your-email@example.com',  // Замените на свой email
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Раздаём статические файлы из текущей папки
app.use(express.static(path.join(__dirname, './')));

// Хранилище push-подписок
let subscriptions = [];

// Эндпоинт для сохранения подписки
app.post('/subscribe', (req, res) => {
  const subscription = req.body;
  subscriptions.push(subscription);
  console.log('✅ Новая подписка сохранена. Всего подписок:', subscriptions.length);
  res.status(201).json({ message: 'Подписка сохранена' });
});

// Эндпоинт для удаления подписки
app.post('/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  subscriptions = subscriptions.filter(sub => sub.endpoint !== endpoint);
  console.log('❌ Подписка удалена. Осталось подписок:', subscriptions.length);
  res.status(200).json({ message: 'Подписка удалена' });
});

// Создаём HTTP сервер и Socket.IO
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Обработка WebSocket-соединений
io.on('connection', (socket) => {
  console.log('🔗 Клиент подключён:', socket.id);

  // Обработка события 'newTask' от клиента
  socket.on('newTask', (task) => {
    console.log('📝 Новая задача от клиента:', task);

    // Рассылаем событие всем подключённым клиентам
    io.emit('taskAdded', task);

    // Формируем payload для push-уведомления
    const payload = JSON.stringify({
      title: '📝 Новая задача',
      body: `${task.text}`
    });

    // Отправляем push-уведомление всем подписанным клиентам
    subscriptions.forEach(sub => {
      webpush.sendNotification(sub, payload).catch(err => {
        console.error('Push ошибка:', err);
        // Если подписка невалидна, удаляем её
        if (err.statusCode === 410) {
          subscriptions = subscriptions.filter(s => s.endpoint !== sub.endpoint);
        }
      });
    });
  });

  socket.on('disconnect', () => {
    console.log('🔌 Клиент отключён:', socket.id);
  });
});

// Запуск сервера
const PORT = 3001;
server.listen(PORT, () => {
  console.log(`
🚀 Сервер запущен!
   HTTP: http://localhost:${PORT}
   WebSocket: ws://localhost:${PORT}
   Push-уведомления: активны
  `);
});