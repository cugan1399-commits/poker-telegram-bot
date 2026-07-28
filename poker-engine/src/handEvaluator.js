// handEvaluator.js — определение силы комбинации из 5 карт,
// и выбор лучшей комбинации из 7 карт (2 карманные + 5 общих).

const HAND_RANKS = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  THREE_KIND: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  FOUR_KIND: 7,
  STRAIGHT_FLUSH: 8,
};

const HAND_NAMES = Object.fromEntries(
  Object.entries(HAND_RANKS).map(([name, val]) => [val, name])
);

// Оценивает ровно 5 карт. Возвращает score-массив для сравнения:
// [категория, кикеры...] — сравнивается лексикографически, больше = сильнее.
function evaluate5(cards) {
  const values = cards.map((c) => c.rankValue).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);

  const isFlush = suits.every((s) => s === suits[0]);

  // Считаем количество каждого значения
  const counts = {};
  for (const v of values) counts[v] = (counts[v] || 0) + 1;
  const groups = Object.entries(counts)
    .map(([v, c]) => ({ v: Number(v), c }))
    .sort((a, b) => b.c - a.c || b.v - a.v);

  // Стрит: учитываем колесо A-2-3-4-5 (wheel)
  const uniqueDesc = [...new Set(values)];
  let straightHigh = null;
  if (uniqueDesc.length === 5) {
    if (uniqueDesc[0] - uniqueDesc[4] === 4) {
      straightHigh = uniqueDesc[0];
    } else if (
      uniqueDesc[0] === 12 && // туз
      uniqueDesc[1] === 3 &&
      uniqueDesc[2] === 2 &&
      uniqueDesc[3] === 1 &&
      uniqueDesc[4] === 0
    ) {
      straightHigh = 3; // стрит до пятёрки, туз играет как младшая
    }
  }

  if (straightHigh !== null && isFlush) {
    return [HAND_RANKS.STRAIGHT_FLUSH, straightHigh];
  }
  if (groups[0].c === 4) {
    const kicker = groups.find((g) => g.c === 1).v;
    return [HAND_RANKS.FOUR_KIND, groups[0].v, kicker];
  }
  if (groups[0].c === 3 && groups[1].c === 2) {
    return [HAND_RANKS.FULL_HOUSE, groups[0].v, groups[1].v];
  }
  if (isFlush) {
    return [HAND_RANKS.FLUSH, ...values];
  }
  if (straightHigh !== null) {
    return [HAND_RANKS.STRAIGHT, straightHigh];
  }
  if (groups[0].c === 3) {
    const kickers = groups.filter((g) => g.c === 1).map((g) => g.v);
    return [HAND_RANKS.THREE_KIND, groups[0].v, ...kickers];
  }
  if (groups[0].c === 2 && groups[1].c === 2) {
    const pairVals = [groups[0].v, groups[1].v].sort((a, b) => b - a);
    const kicker = groups.find((g) => g.c === 1).v;
    return [HAND_RANKS.TWO_PAIR, ...pairVals, kicker];
  }
  if (groups[0].c === 2) {
    const kickers = groups.filter((g) => g.c === 1).map((g) => g.v);
    return [HAND_RANKS.PAIR, groups[0].v, ...kickers];
  }
  return [HAND_RANKS.HIGH_CARD, ...values];
}

function compareScores(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? -1;
    const bv = b[i] ?? -1;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function combinations5(cards7) {
  const result = [];
  const n = cards7.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++)
            result.push([cards7[a], cards7[b], cards7[c], cards7[d], cards7[e]]);
  return result;
}

// Находит лучшую комбинацию из 7 карт (2 hole + 5 board)
function bestHandFrom7(cards7) {
  let best = null;
  let bestCards = null;
  for (const five of combinations5(cards7)) {
    const score = evaluate5(five);
    if (best === null || compareScores(score, best) > 0) {
      best = score;
      bestCards = five;
    }
  }
  return { score: best, cards: bestCards, name: HAND_NAMES[best[0]] };
}

module.exports = { HAND_RANKS, HAND_NAMES, evaluate5, compareScores, bestHandFrom7 };
