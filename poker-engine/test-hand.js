const { Table } = require('./src/table');

// Детерминированный RNG для воспроизводимого теста
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const players = [
  { id: 'p1', name: 'Саша', stack: 100 },
  { id: 'p2', name: 'Дима', stack: 100 },
  { id: 'p3', name: 'Оля', stack: 100 },
];

const table = new Table(players, { smallBlind: 1, bigBlind: 2, rng: mulberry32(42) });
table.startHand();
console.log('Дилер:', table.players[table.dealerIndex].name);
console.log('Стек и карты:');
for (const p of table.players) console.log(' ', p.name, p.stack, p.holeCards.map(c=>c.rank+c.suit).join(' '));

function actAllUntilStreetEnds(actions) {
  for (const [pid, action, amount] of actions) {
    if (table.street === 'ended') break;
    const state = table.act(pid, action, amount);
  }
}

// Preflop: UTG (Оля) коллирует, Саша (дилер/SB) коллирует, Дима (BB) чекает
actAllUntilStreetEnds([
  ['p3', 'call'],
  ['p1', 'call'],
  ['p2', 'check'],
]);
console.log('\nУлица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));

// Flop: все чекают
actAllUntilStreetEnds([
  ['p2', 'check'],
  ['p3', 'check'],
  ['p1', 'check'],
]);
console.log('Улица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));

// Turn: Дима ставит, Оля коллирует, Саша фолдит
actAllUntilStreetEnds([
  ['p2', 'bet', 10],
  ['p3', 'call'],
  ['p1', 'fold'],
]);
console.log('Улица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));

// River: оба чекают -> шоудаун
actAllUntilStreetEnds([
  ['p2', 'check'],
  ['p3', 'check'],
]);

console.log('\n=== ИТОГ ===');
console.log(table.handLog.join('\n'));
console.log('\nСтеки после раздачи:');
for (const p of table.players) console.log(' ', p.name, p.stack);
