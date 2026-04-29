const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const webpush = require('web-push');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

// ========== VAPID-КЛЮЧИ (ЗАМЕНИ НА СВОИ) ==========
const vapidKeys = {
  publicKey: 'BCHxq1scNIrTRt9RC7pQv9SEkypSvS8gUPed7ce2qZuny-gQ9PDYCr3oSaP7d8b1_JZp4PAgkLSqvz2M-zlwi9M', 
  privateKey: 'c6VmA6HJmrnaugn-lIAJ7OH9LOtOup3Ohw1biVyVwQ0'     
};

webpush.setVapidDetails(
  'mailto:your-email@example.com',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Раздача статики
app.use(express.static(path.join(__dirname, './')));

// Хранилище push-подписок
let subscriptions = [];

// ========== НОВОЕ: ХРАНИЛИЩЕ НАПОМИНАНИЙ (ТАЙМЕРЫ) ==========
const reminders = new Map(); // key: reminderId, value: { timeoutId, text, reminderTime }

// Эндпоинт для сохранения подписки
app.post('/subscribe', (req, res) => {
  subscriptions.push(req.body);
  console.log('✅ Новая подписка, всего:', subscriptions.length);
  res.status(201).json({ message: 'Подписка сохранена' });
});

// Эндпоинт для удаления подписки
app.post('/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  subscriptions = subscriptions.filter(sub => sub.endpoint !== endpoint);
  console.log('❌ Подписка удалена, осталось:', subscriptions.length);
  res.status(200).json({ message: 'Подписка удалена' });
});

// ========== НОВЫЙ ЭНДПОИНТ: ОТЛОЖИТЬ НАПОМИНАНИЕ ==========
app.post('/snooze', (req, res) => {
  const reminderId = parseInt(req.query.reminderId, 10);
  console.log(`⏰ Запрос на откладывание напоминания ${reminderId}`);
  
  if (!reminderId || !reminders.has(reminderId)) {
    return res.status(400).json({ error: 'Reminder not found' });
  }
  
  const reminder = reminders.get(reminderId);
  clearTimeout(reminder.timeoutId);
  
  const snoozeMs = 5 * 60 * 1000; // 5 минут
  const newTimeoutId = setTimeout(() => {
    const payload = JSON.stringify({
      title: '⏰ Напоминание (отложено)',
      body: reminder.text,
      reminderId: reminderId
    });
    
    subscriptions.forEach(sub => {
      webpush.sendNotification(sub, payload).catch(err => {
        console.error('Push error:', err);
        if (err.statusCode === 410) {
          subscriptions = subscriptions.filter(s => s.endpoint !== sub.endpoint);
        }
      });
    });
    
    reminders.delete(reminderId);
    console.log(`✅ Отправлено отложенное напоминание ${reminderId}`);
  }, snoozeMs);
  
  reminders.set(reminderId, {
    timeoutId: newTimeoutId,
    text: reminder.text,
    reminderTime: Date.now() + snoozeMs
  });
  
  console.log(`⏰ Напоминание ${reminderId} отложено на 5 минут`);
  res.status(200).json({ message: 'Reminder snoozed for 5 minutes' });
});

const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

io.on('connection', (socket) => {
  console.log('🔗 Клиент подключён:', socket.id);
  
  // Обычная задача (WebSocket + push)
  socket.on('newTask', (task) => {
    console.log('📝 Новая задача:', task);
    io.emit('taskAdded', task);
    
    const payload = JSON.stringify({
      title: '📝 Новая задача',
      body: task.text
    });
    
    subscriptions.forEach(sub => {
      webpush.sendNotification(sub, payload).catch(err => console.error('Push error:', err));
    });
  });
  
  // ========== НОВОЕ: НАПОМИНАНИЕ С ТАЙМЕРОМ ==========
  socket.on('newReminder', (reminder) => {
    const { id, text, reminderTime } = reminder;
    const delay = reminderTime - Date.now();
    
    console.log(`⏰ Новое напоминание: "${text}" через ${Math.round(delay / 1000)} сек`);
    
    if (delay <= 0) {
      console.log('❌ Время напоминания в прошлом');
      return;
    }
    
    const timeoutId = setTimeout(() => {
      console.log(`🔔 Сработало напоминание ${id}: "${text}"`);
      
      const payload = JSON.stringify({
        title: '⏰ НАПОМИНАНИЕ',
        body: text,
        reminderId: id
      });
      
      subscriptions.forEach(sub => {
        webpush.sendNotification(sub, payload).catch(err => console.error('Push error:', err));
      });
      
      reminders.delete(id);
    }, delay);
    
    reminders.set(id, { timeoutId, text, reminderTime });
    console.log(`✅ Напоминание ${id} запланировано, активных: ${reminders.size}`);
  });
  
  socket.on('disconnect', () => {
    console.log('🔌 Клиент отключён:', socket.id);
  });
});

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`
🚀 СЕРВЕР ЗАПУЩЕН!
   HTTP: http://localhost:${PORT}
   WebSocket: ws://localhost:${PORT}
   Активных напоминаний: 0
  `);
});