const { Table } = require('./src/table');

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Разные стеки, чтобы проверить side-pot при олл-ине коротышки
const players = [
  { id: 'p1', name: 'Саша', stack: 20 },   // короткий стек
  { id: 'p2', name: 'Дима', stack: 100 },
  { id: 'p3', name: 'Оля', stack: 100 },
];

const table = new Table(players, { smallBlind: 1, bigBlind: 2, rng: mulberry32(7) });
table.startHand();
console.log('Дилер:', table.players[table.dealerIndex].name);
for (const p of table.players) console.log(' ', p.name, p.stack);

function step(action, amount) {
  if (table.street === 'ended') return;
  const st = table.getPublicState();
  if (!st.actionOn) return;
  const actorId = st.actionOn;
  const actorName = table.players.find(p=>p.id===actorId).name;
  console.log(`  -> ход ${actorName}: ${action}${amount?(' '+amount):''}`);
  table.act(actorId, action, amount);
}

// Саша (20 фишек) идёт олл-ин, Дима рейзит по-крупному, Оля коллирует
console.log('\n--PREFLOP--');
step('allin');       // Саша олл-ин на весь стек
step('raise', 50);   // Дима рейзит
step('call');         // Оля коллирует 50
// Саша уже олл-ин, действие должно дойти до конца автоматически (докат карт)

console.log('\nУлица:', table.street);
console.log(table.handLog.join('\n'));
console.log('\nPots:', JSON.stringify(table.pots, null, 2));
console.log('\nСтеки после раздачи:');
for (const p of table.players) console.log(' ', p.name, p.stack);
console.log('Сумма стеков (должна остаться 220):', table.players.reduce((s,p)=>s+p.stack,0));

console.log('\n--- Дальше чек-чек до шоудауна ---');
step('check'); step('check'); // flop
console.log('Улица:', table.street, table.board.map(c=>c.rank+c.suit).join(' '));
step('check'); step('check'); // turn
console.log('Улица:', table.street, table.board.map(c=>c.rank+c.suit).join(' '));
step('check'); step('check'); // river -> showdown

console.log('\n=== ФИНАЛ ===');
console.log(table.handLog.slice(-10).join('\n'));
console.log('\nPots:', JSON.stringify(table.pots));
console.log('Стеки:');
for (const p of table.players) console.log(' ', p.name, p.stack);
console.log('Сумма стеков (должна остаться 220):', table.players.reduce((s,p)=>s+p.stack,0));
