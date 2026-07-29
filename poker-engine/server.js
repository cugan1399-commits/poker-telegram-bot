// server.js — простой сервер для тестирования: 1 стол (комната) на всех подключившихся.
// В реальном Mini App комнат/столов будет много, но для демо хватает одной.

require('dotenv').config();

const express = require('express');
const path = require('path');
const { WebSocketServer } = require('ws');
const { Table } = require('./src/table');
const { validateInitData } = require('./src/telegramAuth');

const BOT_TOKEN = process.env.BOT_TOKEN || '';

const app = express();
app.use((req, res, next) => {
    res.setHeader('ngrok-skip-browser-warning', 'true');
    next();
});
app.use(express.static(path.join(__dirname, 'public')));

const server = app.listen(process.env.PORT || 3000, () => {
  console.log(`Открой http://localhost:${process.env.PORT || 3000} в нескольких вкладках`);
});

const wss = new WebSocketServer({ server });

// --- Состояние "комнаты" ---
// В демо-режиме игроки заходят с фиксированным стеком 100, стол стартует, когда набралось >= 2 игроков.
const STARTING_STACK = 100;
let table = null;
let seatedPlayers = []; // [{id, name, stack}] — до старта раздачи
const sockets = new Map(); // playerId -> ws

function broadcastState() {
  for (const [playerId, ws] of sockets.entries()) {
    if (ws.readyState !== ws.OPEN) continue;
    const state = table
      ? table.getPublicState(playerId)
      : { street: null, players: seatedPlayers, log: ['Ждём игроков...'] };
    ws.send(JSON.stringify({ type: 'state', state, youAre: playerId }));
  }
}

function tryStartHand() {
  if (table && table.street && table.street !== 'ended') return; // раздача уже идёт
  if (seatedPlayers.length < 2) return;

  if (!table) {
    table = new Table(seatedPlayers, { smallBlind: 1, bigBlind: 2 });
    table.startHand();
    return;
  }

  // Новая раздача с теми же игроками (кто ещё не разорился) и переносом стеков.
  // Дилера переносим на следующего живого игрока по исходному порядку посадки,
  // а не просто на первое место, иначе баттон "прыгает" неправильно.
  const prevDealerId = table.players[table.dealerIndex].id;
  const seatingOrder = table.players.map((p) => p.id);
  const currentStacks = table.players.map((p) => ({ id: p.id, name: p.name, stack: p.stack }));
  const alive = currentStacks.filter((p) => p.stack > 0);

  if (alive.length < 2) {
    table = null; // некому больше играть
    return;
  }

  const newTable = new Table(alive, { smallBlind: 1, bigBlind: 2 });
  const prevIdx = seatingOrder.indexOf(prevDealerId);
  for (let i = 1; i <= seatingOrder.length; i++) {
    const candidateId = seatingOrder[(prevIdx + i) % seatingOrder.length];
    const idxInNew = newTable.players.findIndex((p) => p.id === candidateId);
    if (idxInNew !== -1) {
      newTable.dealerIndex = idxInNew;
      break;
    }
  }
  table = newTable;
  table.startHand();
}

wss.on('connection', (ws) => {
  let playerId = null; // назначится после успешного join

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      let displayName;
      let stableId;

      if (BOT_TOKEN && msg.initData)  {
        // Боевой режим: доверяем только проверенным данным из Telegram
        const result = validateInitData(msg.initData, BOT_TOKEN);
        if (!result.ok) {
          ws.send(JSON.stringify({ type: 'error', message: 'Ошибка входа: ' + result.reason }));
          return;
        }
        stableId = 'tg_' + result.user.id;
        displayName = result.user.first_name + (result.user.last_name ? ' ' + result.user.last_name : '');
      } else {
        // Локальный тестовый режим без BOT_TOKEN: используем присланное имя.
        // ВНИМАНИЕ: это небезопасно и годится только для локальной разработки в браузере,
        // не для боевого запуска — там BOT_TOKEN обязателен.
        stableId = 'dev_' + (msg.name || 'anon').toLowerCase().replace(/\s+/g, '_');
        displayName = msg.name || 'Игрок';
      }

      playerId = stableId;

      const alreadySeated = seatedPlayers.find((p) => p.id === playerId);
      if (!alreadySeated) {
        seatedPlayers.push({ id: playerId, name: displayName, stack: STARTING_STACK });
      }
      sockets.set(playerId, ws);
      broadcastState();
      return;
    }

    if (msg.type === 'start') {
      tryStartHand();
      broadcastState();
      return;
    }

    if (msg.type === 'action') {

      try {
        table.act(playerId, msg.action, msg.amount);
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
        return;
      }
      broadcastState();
      return;
    }

    if (msg.type === 'nextHand') {
      tryStartHand();
      broadcastState();
      return;
    }
  });

  ws.on('close', () => {
    sockets.delete(playerId);
    seatedPlayers = seatedPlayers.filter((p) => p.id !== playerId);
  });
});
