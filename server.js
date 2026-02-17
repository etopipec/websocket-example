const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Создаем HTTP сервер для обслуживания статических файлов
const server = http.createServer((req, res) => {
  if (req.url === '/') {
    fs.readFile(path.join(__dirname, 'public', 'index.html'), (err, content) => {
      if (err) {
        res.writeHead(500);
        res.end('Ошибка сервера');
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(content);
      }
    });
  }
});

// Создаем WebSocket сервер
const wss = new WebSocket.Server({ server });

// Хранилище подключенных клиентов
const clients = new Map();

wss.on('connection', (ws) => {
  // Генерируем уникальный ID для клиента
  const clientId = generateClientId();
  clients.set(clientId, ws);

  console.log(`Клиент ${clientId} подключился`);

  // Отправляем приветственное сообщение
  ws.send(JSON.stringify({
    type: 'system',
    message: `Добро пожаловать в чат! Ваш ID: ${clientId}`,
    clientId: clientId
  }));

  // Уведомляем всех о новом пользователе
  broadcast({
    type: 'system',
    message: `Пользователь ${clientId} присоединился к чату`,
    timestamp: new Date().toISOString()
  }, clientId);

  // Обработка входящих сообщений
  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case 'message':
          // Отправляем сообщение всем клиентам
          broadcast({
            type: 'message',
            clientId: clientId,
            message: message.message,
            timestamp: new Date().toISOString()
          });
          break;

        case 'private':
          // Отправляем личное сообщение
          sendPrivateMessage(clientId, message.to, message.message);
          break;

        case 'typing':
          // Уведомление о наборе текста
          broadcast({
            type: 'typing',
            clientId: clientId,
            isTyping: message.isTyping
          }, clientId);
          break;
      }
    } catch (error) {
      console.error('Ошибка обработки сообщения:', error);
    }
  });

  // Обработка отключения клиента
  ws.on('close', () => {
    clients.delete(clientId);
    console.log(`Клиент ${clientId} отключился`);

    // Уведомляем всех об отключении
    broadcast({
      type: 'system',
      message: `Пользователь ${clientId} покинул чат`,
      timestamp: new Date().toISOString()
    });
  });

  // Обработка ошибок
  ws.on('error', (error) => {
    console.error(`Ошибка клиента ${clientId}:`, error);
  });
});

// Функция для отправки сообщения всем клиентам
function broadcast(data, excludeClientId = null) {
  const message = JSON.stringify(data);

  clients.forEach((client, clientId) => {
    if (clientId !== excludeClientId && client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Функция для отправки личного сообщения
function sendPrivateMessage(fromId, toId, message) {
  const toClient = clients.get(toId);
  const fromClient = clients.get(fromId);

  if (toClient && toClient.readyState === WebSocket.OPEN) {
    const privateMessage = JSON.stringify({
      type: 'private',
      from: fromId,
      message: message,
      timestamp: new Date().toISOString()
    });

    toClient.send(privateMessage);

    // Отправляем подтверждение отправителю
    if (fromClient && fromClient.readyState === WebSocket.OPEN) {
      fromClient.send(JSON.stringify({
        type: 'system',
        message: `Личное сообщение отправлено пользователю ${toId}`
      }));
    }
  } else if (fromClient && fromClient.readyState === WebSocket.OPEN) {
    fromClient.send(JSON.stringify({
      type: 'system',
      message: `Пользователь ${toId} не найден или отключен`
    }));
  }
}

// Генерация простого ID для клиента
function generateClientId() {
  return 'user_' + Math.random().toString(36).substr(2, 8);
}

// Запускаем сервер
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
  console.log(`WebSocket сервер работает на ws://localhost:${PORT}`);
});