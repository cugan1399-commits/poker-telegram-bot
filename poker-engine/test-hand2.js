const { Table } = require('./src/table');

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
for (const p of table.players) console.log(' ', p.name, p.stack, p.holeCards.map(c=>c.rank+c.suit).join(' '));

function whoActs() {
  const st = table.getPublicState();
  const p = table.players.find(pl => pl.id === st.actionOn);
  return p ? p.name : null;
}

function step(action, amount) {
  if (table.street === 'ended') return;
  const actorId = table.getPublicState().actionOn;
  const actorName = table.players.find(p=>p.id===actorId).name;
  console.log(`  -> ход ${actorName}: ${action}${amount?(' '+amount):''}`);
  table.act(actorId, action, amount);
}

console.log('\n--PREFLOP--, ходит:', whoActs());
step('call');
step('call');
step('check');

console.log('\nУлица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));
step('check');
step('check');
step('check');

console.log('\nУлица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));
step('bet', 10);
step('call');
step('fold');

console.log('\nУлица:', table.street, 'Борд:', table.board.map(c=>c.rank+c.suit).join(' '));
if (table.street !== 'ended') {
  step('check');
  step('check');
}

console.log('\n=== ИТОГ ===');
console.log(table.handLog.join('\n'));
console.log('\nСтеки после раздачи:');
for (const p of table.players) console.log(' ', p.name, p.stack);
console.log('\nСумма стеков (должна остаться 300):', table.players.reduce((s,p)=>s+p.stack,0));
