const { Table } = require('./src/table');

function nextHand(table, seatedPlayers) {
  if (!table) {
    const t = new Table(seatedPlayers, { smallBlind: 1, bigBlind: 2 });
    t.startHand();
    return t;
  }
  const prevDealerId = table.players[table.dealerIndex].id;
  const seatingOrder = table.players.map((p) => p.id);
  const currentStacks = table.players.map((p) => ({ id: p.id, name: p.name, stack: p.stack }));
  const alive = currentStacks.filter((p) => p.stack > 0);
  const newTable = new Table(alive, { smallBlind: 1, bigBlind: 2 });
  const prevIdx = seatingOrder.indexOf(prevDealerId);
  for (let i = 1; i <= seatingOrder.length; i++) {
    const candidateId = seatingOrder[(prevIdx + i) % seatingOrder.length];
    const idxInNew = newTable.players.findIndex((p) => p.id === candidateId);
    if (idxInNew !== -1) { newTable.dealerIndex = idxInNew; break; }
  }
  newTable.startHand();
  return newTable;
}

const seated = [
  { id: 'p1', name: 'Саша', stack: 100 },
  { id: 'p2', name: 'Дима', stack: 100 },
  { id: 'p3', name: 'Оля', stack: 100 },
];

let table = nextHand(null, seated);
console.log('Раздача 1, дилер:', table.players[table.dealerIndex].name);
table.act(table.getPublicState().actionOn, 'fold');
table.act(table.getPublicState().actionOn, 'fold');

for (let hand = 2; hand <= 4; hand++) {
  table = nextHand(table, seated);
  console.log(`Раздача ${hand}, дилер:`, table.players[table.dealerIndex].name);
  table.act(table.getPublicState().actionOn, 'fold');
  table.act(table.getPublicState().actionOn, 'fold');
}
