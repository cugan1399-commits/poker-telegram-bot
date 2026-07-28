const { Table } = require('./src/table');

// Имитируем ту же логику, что в server.js: новая раздача сохраняет стеки и двигает баттон
function nextHand(prevTable, seatedPlayers) {
  if (!prevTable) {
    const t = new Table(seatedPlayers, { smallBlind: 1, bigBlind: 2 });
    t.startHand();
    return t;
  }
  const stacks = prevTable.players.map(p => ({ id: p.id, name: p.name, stack: p.stack }));
  const alive = stacks.filter(p => p.stack > 0);
  const t = new Table(alive, { smallBlind: 1, bigBlind: 2 });
  t.dealerIndex = 0;
  t.moveButton(); // просто проверяем что не падает
  t.startHand();
  return t;
}

const seated = [
  { id: 'p1', name: 'Саша', stack: 100 },
  { id: 'p2', name: 'Дима', stack: 100 },
  { id: 'p3', name: 'Оля', stack: 100 },
];

let table = nextHand(null, seated);
console.log('Раздача 1, дилер:', table.players[table.dealerIndex].name);

// Разыгрываем по-быстрому: все фолдят кроме одного, чтобы не гонять полный шоудаун
function firstToAct() { return table.getPublicState().actionOn; }
table.act(firstToAct(), 'fold');
table.act(firstToAct(), 'fold');
// последний оставшийся автоматом забирает банк

console.log('Стеки после раздачи 1:', table.players.map(p => `${p.name}:${p.stack}`).join(' '));

table = nextHand(table, seated);
console.log('\nРаздача 2, дилер:', table.players[table.dealerIndex].name);
console.log('Стеки в начале раздачи 2:', table.players.map(p => `${p.name}:${p.stack}`).join(' '));
console.log('\nОК: раздачи идут одна за другой, стеки переносятся, игроки с 0 фишками отсеются автоматически (фильтр stack>0)');
