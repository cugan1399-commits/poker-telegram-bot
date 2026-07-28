// deck.js — карты и колода

const SUITS = ['s', 'h', 'd', 'c']; // spades, hearts, diamonds, clubs
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
// RANKS индекс = сила карты (0 = двойка, 12 = туз)

function createDeck() {
  const deck = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push({ rank, suit, rankValue: RANKS.indexOf(rank) });
    }
  }
  return deck;
}

// Fisher-Yates shuffle. Принимает необязательный rng для тестируемости/детерминизма.
function shuffle(deck, rng = Math.random) {
  const arr = deck.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cardToString(card) {
  return `${card.rank}${card.suit}`;
}

module.exports = { SUITS, RANKS, createDeck, shuffle, cardToString };
