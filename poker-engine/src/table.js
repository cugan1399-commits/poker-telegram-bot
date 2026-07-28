// table.js — состояние раздачи Техасского Холдема: блайнды, торги, side-pot, шоудаун.
// Без сети и без UI — чистая логика, управляется вызовами методов.

const { createDeck, shuffle } = require('./deck');
const { bestHandFrom7 } = require('./handEvaluator');

const STREETS = ['preflop', 'flop', 'turn', 'river', 'showdown'];

class Table {
  /**
   * @param {Array<{id:string, name:string, stack:number}>} players - в порядке посадки за столом
   * @param {{smallBlind:number, bigBlind:number, rng?:Function}} opts
   */
  constructor(players, opts = {}) {
    if (players.length < 2) throw new Error('Нужно минимум 2 игрока');
    if (players.length > 9) throw new Error('Максимум 9 игроков за столом');

    this.smallBlind = opts.smallBlind ?? 1;
    this.bigBlind = opts.bigBlind ?? 2;
    this.rng = opts.rng ?? Math.random;

    this.players = players.map((p) => ({
      id: p.id,
      name: p.name,
      stack: p.stack,
      holeCards: [],
      betThisStreet: 0,
      totalBetThisHand: 0,
      folded: false,
      allIn: false,
      actedThisStreet: false,
      sittingOut: p.stack <= 0,
    }));

    this.dealerIndex = 0; // на первую раздачу — первый игрок дилер
    this.board = [];
    this.deck = [];
    this.pots = []; // [{amount, eligiblePlayerIds}]
    this.street = null;
    this.actionIndex = null; // индекс игрока, чей ход
    this.currentBet = 0;
    this.handLog = [];
  }

  activePlayers() {
    return this.players.filter((p) => !p.sittingOut);
  }

  // --- Начало новой раздачи ---
  startHand() {
    const active = this.activePlayers();
    if (active.length < 2) throw new Error('Недостаточно игроков с фишками для раздачи');

    this.deck = shuffle(createDeck(), this.rng);
    this.board = [];
    this.handLog = [];
    for (const p of this.players) {
      p.holeCards = [];
      p.betThisStreet = 0;
      p.totalBetThisHand = 0;
      p.folded = p.sittingOut;
      p.allIn = false;
      p.actedThisStreet = false;
    }

    // Раздаём карманные карты по кругу, начиная с игрока слева от дилера
    const order = this._orderFromDealer();
    for (let round = 0; round < 2; round++) {
      for (const p of order) {
        p.holeCards.push(this.deck.pop());
      }
    }

    this._postBlinds(order);

    this.street = 'preflop';
    this.currentBet = this.bigBlind;
    // Ход первым у игрока после большого блайнда (UTG); при heads-up — у дилера/малого блайнда
    this.actionIndex = this._firstToActPreflop(order);
    this._log(`Раздача началась. Дилер: ${this.players[this.dealerIndex].name}`);
    return this.getPublicState();
  }

  _orderFromDealer() {
    const active = this.activePlayers();
    const n = this.players.length;
    const order = [];
    for (let i = 1; i <= n; i++) {
      const p = this.players[(this.dealerIndex + i) % n];
      if (!p.sittingOut) order.push(p);
    }
    return order; // порядок хода начиная сразу после дилера
  }

  _postBlinds(order) {
    if (order.length === 2) {
      // Heads-up: дилер ставит малый блайнд, второй — большой
      this._postBet(this.players[this.dealerIndex], this.smallBlind);
      this._postBet(order[0], this.bigBlind);
    } else {
      this._postBet(order[0], this.smallBlind);
      this._postBet(order[1], this.bigBlind);
    }
  }

  _postBet(player, amount) {
    const actual = Math.min(amount, player.stack);
    player.stack -= actual;
    player.betThisStreet += actual;
    player.totalBetThisHand += actual;
    if (player.stack === 0) player.allIn = true;
  }

  _firstToActPreflop(order) {
    if (order.length === 2) {
      // heads-up: первым ходит дилер (он же малый блайнд)
      return this.players.indexOf(this.players[this.dealerIndex]);
    }
    // после большого блайнда — это 3-й в order (0=SB,1=BB,2=UTG)
    const utg = order[2] ?? order[0];
    return this.players.indexOf(utg);
  }

  // --- Действия игрока ---
  act(playerId, action, amount = 0) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) throw new Error('Игрок не найден');
    if (this.players.indexOf(player) !== this.actionIndex) {
      throw new Error(`Сейчас не ход игрока ${player.name}`);
    }
    if (player.folded || player.allIn) throw new Error('Игрок не может действовать');

    const toCall = this.currentBet - player.betThisStreet;

    switch (action) {
      case 'fold':
        player.folded = true;
        this._log(`${player.name}: фолд`);
        break;

      case 'check':
        if (toCall > 0) throw new Error('Нельзя чекнуть, есть ставка для колла');
        this._log(`${player.name}: чек`);
        break;

      case 'call': {
        const callAmt = Math.min(toCall, player.stack);
        this._postBet(player, callAmt);
        this._log(`${player.name}: колл ${callAmt}`);
        break;
      }

      case 'bet':
      case 'raise': {
        if (amount <= this.currentBet && action === 'raise') {
          throw new Error('Рейз должен быть больше текущей ставки');
        }
        const total = amount - player.betThisStreet;
        this._postBet(player, total);
        this.currentBet = player.betThisStreet;
        this._resetActedExcept(player);
        this._log(`${player.name}: ${action} до ${this.currentBet}`);
        break;
      }

      case 'allin': {
        const total = player.stack;
        this._postBet(player, total);
        if (player.betThisStreet > this.currentBet) {
          this.currentBet = player.betThisStreet;
          this._resetActedExcept(player);
        }
        this._log(`${player.name}: олл-ин (${player.totalBetThisHand})`);
        break;
      }

      default:
        throw new Error('Неизвестное действие: ' + action);
    }

    player.actedThisStreet = true;
    this._advanceAction();
    return this.getPublicState();
  }

  _resetActedExcept(raiser) {
    for (const p of this.players) {
      if (p !== raiser && !p.folded && !p.allIn && !p.sittingOut) {
        p.actedThisStreet = false;
      }
    }
  }

  _contestants() {
    return this.players.filter((p) => !p.folded && !p.sittingOut);
  }

  _isBettingRoundOver() {
    const contestants = this._contestants().filter((p) => !p.allIn);
    if (this._contestants().length <= 1) return true;
    if (contestants.length === 0) return true; // все олл-ин
    return contestants.every(
      (p) => p.betThisStreet === this.currentBet && p.actedThisStreet
    );
  }

  _advanceAction() {
    if (this._contestants().length <= 1) {
      this._finishHandByFold();
      return;
    }

    if (this._isBettingRoundOver()) {
      this._endStreet();
      return;
    }

    // Ищем следующего игрока, способного действовать
    const n = this.players.length;
    let idx = this.actionIndex;
    for (let i = 1; i <= n; i++) {
      const candidate = this.players[(idx + i) % n];
      if (!candidate.folded && !candidate.sittingOut && !candidate.allIn) {
        this.actionIndex = this.players.indexOf(candidate);
        return;
      }
    }
    // Никто не может действовать — все олл-ин
    this._endStreet();
  }

  _endStreet() {
    this._buildPots();

    const streetIdx = STREETS.indexOf(this.street);
    if (this._contestants().length <= 1) {
      this._finishHandByFold();
      return;
    }

    if (this.street === 'river') {
      this._showdown();
      return;
    }

    // Сброс ставок улицы, раздача карт следующей улицы
    for (const p of this.players) {
      p.betThisStreet = 0;
      p.actedThisStreet = false;
    }
    this.currentBet = 0;

    if (this.street === 'preflop') {
      this.deck.pop(); // burn
      this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
    } else {
      this.deck.pop(); // burn
      this.board.push(this.deck.pop());
    }

    this.street = STREETS[streetIdx + 1];

    // Если все оставшиеся олл-ин (некому действовать) — сразу катим следующую улицу
    const canAct = this._contestants().filter((p) => !p.allIn);
    if (canAct.length <= 1) {
      if (this.street === 'showdown') {
        this._showdown();
      } else {
        this._endStreet(); // рекурсивно докатываем карты до шоудауна
      }
      return;
    }

    // Первый ход после флопа+ — первый живой игрок после дилера
    const order = this._orderFromDealer().filter(
      (p) => !p.folded && !p.allIn
    );
    this.actionIndex = this.players.indexOf(order[0]);
    this._log(`--- ${this.street.toUpperCase()} --- Борд: ${this._boardStr()}`);
  }

  _buildPots() {
    // Строим side-pots на основе totalBetThisHand каждого игрока
    const contributors = this.players.filter((p) => p.totalBetThisHand > 0);
    const levels = [...new Set(contributors.map((p) => p.totalBetThisHand))].sort(
      (a, b) => a - b
    );

    const pots = [];
    let prevLevel = 0;
    for (const level of levels) {
      const layer = contributors.filter((p) => p.totalBetThisHand >= level);
      const amount = (level - prevLevel) * layer.length;
      if (amount > 0) {
        pots.push({
          amount,
          eligiblePlayerIds: contributors
            .filter((p) => p.totalBetThisHand >= level && !p.folded)
            .map((p) => p.id),
        });
      }
      prevLevel = level;
    }
    this.pots = pots;
  }

  _finishHandByFold() {
    this._buildPots();
    const winner = this._contestants()[0];
    const totalPot = this.pots.reduce((s, p) => s + p.amount, 0);
    if (winner) {
      winner.stack += totalPot;
      this._log(`${winner.name} забирает банк (${totalPot}), все остальные сбросили карты`);
    }
    this.street = 'ended';
    this.result = { winners: winner ? [{ id: winner.id, amount: totalPot }] : [] };
  }

  _showdown() {
    this.street = 'showdown';
    const contestants = this._contestants();
    const results = contestants.map((p) => ({
      player: p,
      hand: bestHandFrom7([...p.holeCards, ...this.board]),
    }));

    const payouts = {};
    for (const pot of this.pots) {
      const eligible = results.filter((r) => pot.eligiblePlayerIds.includes(r.player.id));
      if (eligible.length === 0) continue;
      let best = eligible[0].hand.score;
      for (const r of eligible) {
        if (
          require('./handEvaluator').compareScores(r.hand.score, best) > 0
        ) {
          best = r.hand.score;
        }
      }
      const winners = eligible.filter(
        (r) => require('./handEvaluator').compareScores(r.hand.score, best) === 0
      );
      const share = Math.floor(pot.amount / winners.length);
      let remainder = pot.amount - share * winners.length;
      for (const w of winners) {
        const amt = share + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
        payouts[w.player.id] = (payouts[w.player.id] || 0) + amt;
      }
    }

    for (const [id, amt] of Object.entries(payouts)) {
      const p = this.players.find((pl) => pl.id === id);
      p.stack += amt;
      this._log(`${p.name} выигрывает ${amt} (${p.holeCards.map((c) => c.rank + c.suit).join(' ')})`);
    }

    this.street = 'ended';
    this.result = {
      winners: Object.entries(payouts).map(([id, amount]) => ({ id, amount })),
      showdownHands: results.map((r) => ({
        id: r.player.id,
        name: r.player.name,
        hand: r.hand.name,
        cards: r.player.holeCards,
      })),
    };
  }

  // --- Переход к следующей раздаче ---
  moveButton() {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const idx = (this.dealerIndex + i) % n;
      if (!this.players[idx].sittingOut) {
        this.dealerIndex = idx;
        return;
      }
    }
  }

  _boardStr() {
    return this.board.map((c) => c.rank + c.suit).join(' ') || '(пусто)';
  }

  _log(msg) {
    this.handLog.push(msg);
  }

  // Публичное состояние — без чужих карманных карт (для отправки клиенту)
  getPublicState(forPlayerId = null) {
    return {
      street: this.street,
      board: this.board.map((c) => c.rank + c.suit),
      pots: this.pots,
      currentBet: this.currentBet,
      dealerId: this.players[this.dealerIndex]?.id ?? null,
      actionOn: this.street && this.street !== 'ended' ? this.players[this.actionIndex]?.id : null,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        stack: p.stack,
        betThisStreet: p.betThisStreet,
        folded: p.folded,
        allIn: p.allIn,
        holeCards:
          p.id === forPlayerId || this.street === 'ended'
            ? p.holeCards.map((c) => c.rank + c.suit)
            : p.holeCards.length
            ? ['??', '??']
            : [],
      })),
      log: this.handLog,
      result: this.result ?? null,
    };
  }
}

module.exports = { Table, STREETS };
