import { useState } from "react";

// ---------------------------------------------------------------------------
// PokerTable — table UI for up to 6 seats, wired to the real server state
// shape from src/table.js (getPublicState) and using your generated assets.
//
// ASSETS: drop the files from poker-assets.zip into your project's
// public/assets/poker/ folder (so they're served at /assets/poker/...).
// If you place them elsewhere, just change ASSET_BASE below.
//
// SERVER STATE SHAPE (from server.js -> ws message {type:'state', state, youAre}):
//   state.street        'preflop'|'flop'|'turn'|'river'|'showdown'|'ended'|null
//   state.board         ["Ks","9h",...]            <- strings, not objects
//   state.pots          [{amount, eligiblePlayerIds}]
//   state.currentBet
//   state.dealerId      <- added in the table.js patch
//   state.actionOn      playerId | null
//   state.players       [{id,name,stack,betThisStreet,folded,allIn,holeCards:["As","Qh"]|["??","??"]|[]}]
//   state.log, state.result
//   youAre              your own playerId (top-level, sibling of `state`)
//
// This file ships with `useDemoState()` producing that exact shape, so
// swapping to the real websocket is just replacing it with the actual
// `state`/`youAre` you get from your ws.onmessage handler — nothing under
// // ---- render ---- needs to change.
// ---------------------------------------------------------------------------

const ASSET_BASE = "/assets/poker";
const TABLE_IMG = `${ASSET_BASE}/table-felt.png`;
const CARD_BACK_IMG = `${ASSET_BASE}/card-back.png`;
const DEALER_IMG = `${ASSET_BASE}/dealer-button.png`;
const AVATAR_IMGS = [`${ASSET_BASE}/avatar-1.png`, `${ASSET_BASE}/avatar-2.png`];
const CHIP_IMGS = {
  1: `${ASSET_BASE}/chip-1.png`,
  5: `${ASSET_BASE}/chip-5.png`,
  25: `${ASSET_BASE}/chip-25.png`,
  100: `${ASSET_BASE}/chip-100.png`,
};

const SUITS = { s: "♠", h: "♥", d: "♦", c: "♣" };
const RED_SUITS = new Set(["h", "d"]);

// Server sends cards as "Ks" / "Th" / "??" strings — parse to {rank, suit}.
function parseCard(str) {
  if (!str || str === "??") return null;
  return { rank: str[0] === "T" ? "10" : str[0], suit: str[1] };
}

// Pick the chip image whose denomination best represents an amount
// (purely visual bucketing — the printed number carries the real value).
function chipImgFor(amount) {
  if (amount >= 100) return CHIP_IMGS[100];
  if (amount >= 25) return CHIP_IMGS[25];
  if (amount >= 5) return CHIP_IMGS[5];
  return CHIP_IMGS[1];
}

const SEAT_ANGLES_BY_COUNT = {
  2: [270, 90],
  3: [270, 30, 150],
  4: [270, 0, 90, 180],
  5: [270, 342, 54, 126, 198],
  6: [270, 330, 30, 90, 150, 210],
};

// Ellipse center/radii calibrated to the table-felt.png artwork (the oval
// rail sits inside a wider frame and is vertically off-center because of
// the image's drop shadow at the bottom).
const TABLE_CENTER = { x: 52, y: 43 }; // % of container
const SEAT_RADIUS = { rx: 45, ry: 37 }; // % of container

function seatPosition(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    left: `${TABLE_CENTER.x + SEAT_RADIUS.rx * Math.cos(rad)}%`,
    top: `${TABLE_CENTER.y + SEAT_RADIUS.ry * Math.sin(rad)}%`,
  };
}

function Card({ cardStr, faceDown, small }) {
  if (faceDown) {
    return <div className={`card back ${small ? "small" : ""}`} />;
  }
  const card = parseCard(cardStr);
  if (!card) return <div className={`card empty ${small ? "small" : ""}`} />;
  const isRed = RED_SUITS.has(card.suit);
  const suitSymbol = SUITS[card.suit];
  const isFaceCard = ['J', 'Q', 'K', 'A'].includes(card.rank);
  
  return (
    <div className={`card face ${isRed ? "red" : "black"} ${small ? "small" : ""}`}>
      {/* Верхний левый угол */}
      <div className="card-corner top-left">
        <span className="rank">{card.rank}</span>
        <span className="suit">{suitSymbol}</span>
      </div>
      
      {/* Центр карты */}
      <div className="card-center">
        <span className="big-suit">{suitSymbol}</span>
        {isFaceCard && <span className="face-rank">{card.rank}</span>}
      </div>
      
      {/* Нижний правый угол */}
      <div className="card-corner bottom-right">
        <span className="rank">{card.rank}</span>
        <span className="suit">{suitSymbol}</span>
      </div>
    </div>
  );
}

function ChipStack({ amount }) {
  if (!amount) return null;
  return (
    <div className="chipstack">
      <div className="chip" style={{ backgroundImage: `url(${chipImgFor(amount)})` }} />
      <span className="chip-amount">{amount}</span>
    </div>
  );
}

function Seat({ player, isDealer, isYou, isActive, avatarIdx, seatStyle }) {
  if (!player) {
    return (
      <div className="seat empty-seat" style={seatStyle}>
        <div className="avatar empty" />
        <div className="seat-label">открыто</div>
      </div>
    );
  }
  const holeCards = player.holeCards || [];
  return (
    <div className={`seat ${isActive ? "active" : ""} ${player.folded ? "folded" : ""}`} style={seatStyle}>
      {isDealer && <div className="dealer-button" style={{ backgroundImage: `url(${DEALER_IMG})` }} />}
      <div className="hole-cards">
        {holeCards.length === 0
          ? null
          : holeCards.map((c, i) => (
              <Card key={i} cardStr={isYou ? c : undefined} faceDown={!isYou && c === "??"} small />
            ))}
      </div>
      <div className="avatar" style={{ backgroundImage: `url(${AVATAR_IMGS[avatarIdx % AVATAR_IMGS.length]})` }} />
      <div className="seat-info">
        <span className="seat-name">{player.name}</span>
        <span className="seat-stack">{player.stack}</span>
      </div>
      {player.betThisStreet > 0 && (
        <div className="seat-bet">
          <ChipStack amount={player.betThisStreet} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Demo state producer — matches the exact shape server.js broadcasts.
// Replace this hook with your real ws state once wired up; everything
// below // ---- render ---- only reads `state` / `youAre`.
// ---------------------------------------------------------------------------
const STAGES = ["preflop", "flop", "turn", "river", "showdown"];

function useDemoState() {
  const [stageIdx, setStageIdx] = useState(0);
  const street = STAGES[stageIdx];
  const boardCount = { preflop: 0, flop: 3, turn: 4, river: 5, showdown: 5 }[street];
  const board = ["Ks", "9h", "4d", "Jc", "2h"].slice(0, boardCount);

  const state = {
    street,
    board,
    pots: [{ amount: 340, eligiblePlayerIds: ["you", "igor", "dana", "max", "olya"] }],
    currentBet: 40,
    dealerId: "you",
    actionOn: { preflop: "igor", flop: "dana", turn: "max", river: "olya", showdown: null }[street],
    players: [
      { id: "you", name: "Ты", stack: 1260, betThisStreet: 20, folded: false, allIn: false, holeCards: ["As", "Qh"] },
      { id: "igor", name: "Игорь", stack: 980, betThisStreet: 20, folded: false, allIn: false, holeCards: ["??", "??"] },
      { id: "dana", name: "Дана", stack: 1540, betThisStreet: 0, folded: street !== "preflop" && street !== "flop", allIn: false, holeCards: ["??", "??"] },
      null,
      { id: "max", name: "Макс", stack: 700, betThisStreet: 40, folded: false, allIn: false, holeCards: ["??", "??"] },
      { id: "olya", name: "Оля", stack: 1120, betThisStreet: 0, folded: true, allIn: false, holeCards: ["??", "??"] },
    ],
    log: [],
    result: null,
  };

  return { state, youAre: "you", advance: () => setStageIdx((i) => (i + 1) % STAGES.length) };
}

export default function PokerTable() {
  const { state, youAre, advance } = useDemoState();
  const seatCount = 6;
  const angles = SEAT_ANGLES_BY_COUNT[seatCount];
  const potTotal = state.pots.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="table-wrap">
      <style>{`
        :root {
          --gold: #d4af37;
          --cream: #f1e9d8;
          --red: #c0392b;
        }
        .table-wrap {
          position: relative;
          width: 100%;
          max-width: 520px;
          aspect-ratio: 3 / 2;
          margin: 0 auto 40px auto;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          color: var(--cream);
          box-sizing: border-box;
        }
        .table-bg {
          position: absolute;
          inset: 0;
          background-image: url(${TABLE_IMG});
          background-size: contain;
          background-repeat: no-repeat;
          background-position: center;
        }
        .center {
          position: absolute;
          left: ${TABLE_CENTER.x}%;
          top: ${TABLE_CENTER.y}%;
          transform: translate(-50%, -50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }
        .board-cards {
          display: flex;
          gap: 4px;
          min-height: 54px;
        }
        .pot-label {
          font-size: 11px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          opacity: 0.85;
          text-shadow: 0 1px 2px rgba(0,0,0,0.8);
        }
        .pot-value {
          font-variant-numeric: tabular-nums;
          font-size: 15px;
          font-weight: 700;
          color: var(--gold);
          text-shadow: 0 1px 2px rgba(0,0,0,0.8);
        }
/* ===== КАРТЫ - ОБНОВЛЕННЫЕ ===== */
.card {
  width: 44px;
  height: 62px;
  border-radius: 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 13px;
  line-height: 1;
  box-shadow: 0 2px 4px rgba(0,0,0,0.4);
  position: relative; /* ВАЖНО: для позиционирования углов */
  background: linear-gradient(145deg, #fdfaf3, #f0ece4);
  border: 1.5px solid var(--gold);
}

.card.small {
  width: 30px;
  height: 42px;
  font-size: 9px;
}

.card.face.red {
  color: #d32f2f;
}

.card.face.black {
  color: #1a1a1a;
}

/* Углы карты */
.card-corner {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
  font-weight: 700;
  font-size: 10px;
}

.card.small .card-corner {
  font-size: 7px;
}

.card-corner.top-left {
  top: 3px;
  left: 4px;
}

.card-corner.bottom-right {
  bottom: 3px;
  right: 4px;
  transform: rotate(180deg);
}

/* Центр карты */
.card-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.big-suit {
  font-size: 28px;
  opacity: 0.9;
}

.card.small .big-suit {
  font-size: 18px;
}

/* Для картинок (J, Q, K, A) */
.face-rank {
  font-size: 14px;
  font-weight: 900;
  margin-top: -2px;
}

.card.small .face-rank {
  font-size: 9px;
}

/* Масть в углах */
.card-corner .rank {
  font-size: 1.1em;
  font-weight: 800;
}

.card-corner .suit {
  font-size: 0.8em;
  margin-top: -1px;
}

.card.small .card-corner .rank {
  font-size: 0.9em;
}

.card.small .card-corner .suit {
  font-size: 0.7em;
}

/* Анимация появления карт */
@keyframes dealCard {
  from { 
    transform: scale(0.5) rotate(5deg); 
    opacity: 0; 
  }
  to { 
    transform: scale(1) rotate(0deg); 
    opacity: 1; 
  }
}

.card.face, .card.back {
  animation: dealCard 0.25s ease-out;
}
        .card.empty { background: rgba(255,255,255,0.06); border: 1px dashed rgba(255,255,255,0.15); }
        .seat {
          position: absolute;
          transform: translate(-50%, -50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          width: 78px;
        }
        .seat.active .avatar {
          box-shadow: 0 0 0 3px var(--gold), 0 0 14px 2px rgba(212,175,55,0.7);
        }
        .seat.folded { opacity: 0.4; }
        .empty-seat .seat-label { font-size: 10px; opacity: 0.7; text-shadow: 0 1px 2px rgba(0,0,0,0.8); }
        .avatar {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background-color: #333;
          background-size: cover;
          background-position: center top;
          border: 1px solid rgba(255,255,255,0.2);
        }
        .avatar.empty { background-color: transparent; border: 1px dashed rgba(255,255,255,0.3); }
        .hole-cards { display: flex; gap: 2px; min-height: 31px; }
        .seat-info { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
        .seat-name { font-size: 10px; opacity: 0.9; text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .seat-stack { font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--gold); text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .dealer-button {
          position: absolute;
          top: -8px;
          right: -4px;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background-size: cover;
          background-position: center;
          box-shadow: 0 1px 3px rgba(0,0,0,0.6);
        }
        .seat-bet { margin-top: 2px; }
        .chipstack { display: flex; align-items: center; gap: 4px; }
        .chip { width: 16px; height: 16px; border-radius: 50%; background-size: cover; background-position: center; }
        .chip-amount { font-size: 10px; font-variant-numeric: tabular-nums; opacity: 0.95; text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .stage-label {
          position: absolute;
          top: 4%;
          left: 50%;
          transform: translateX(-50%);
          font-size: 10px;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          opacity: 0.7;
        }
        .controls {
          position: absolute;
          bottom: -34px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          gap: 8px;
        }
        .btn {
          padding: 8px 14px;
          border-radius: 8px;
          border: none;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          background: var(--gold);
          color: #1a1a1a;
        }
        .btn:active { transform: translateY(1px); }
        /* Добавь это в конец блока <style> */

/* Углы карты */
.card-corner {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
  font-weight: 700;
  font-size: 10px;
}

.card.small .card-corner {
  font-size: 7px;
}

.card-corner.top-left {
  top: 3px;
  left: 4px;
}

.card-corner.bottom-right {
  bottom: 3px;
  right: 4px;
  transform: rotate(180deg);
}

/* Центр карты */
.card-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.big-suit {
  font-size: 24px;
  opacity: 0.9;
}

.card.small .big-suit {
  font-size: 16px;
}

/* Для картинок (J, Q, K, A) */
.face-rank {
  font-size: 12px;
  font-weight: 900;
  margin-top: -2px;
}

.card.small .face-rank {
  font-size: 8px;
}

/* Масть в углах */
.card-corner .rank {
  font-size: 1.1em;
  font-weight: 800;
}

.card-corner .suit {
  font-size: 0.8em;
  margin-top: -1px;
}

.card.small .card-corner .rank {
  font-size: 0.9em;
}

.card.small .card-corner .suit {
  font-size: 0.7em;
}

/* Анимация появления карт */
@keyframes dealCard {
  from { 
    transform: scale(0.5) rotate(5deg); 
    opacity: 0; 
  }
  to { 
    transform: scale(1) rotate(0deg); 
    opacity: 1; 
  }
}

.card.face, .card.back {
  animation: dealCard 0.25s ease-out;
}
      `}</style>

      <div className="table-bg" />
      <div className="stage-label">{state.street}</div>

      {angles.map((angle, i) => {
        const player = state.players[i];
        return (
          <Seat
            key={i}
            player={player}
            isDealer={!!player && player.id === state.dealerId}
            isYou={!!player && player.id === youAre}
            isActive={!!player && player.id === state.actionOn}
            avatarIdx={i}
            seatStyle={seatPosition(angle)}
          />
        );
      })}

      <div className="center">
        <div className="board-cards">
          {state.board.map((c, i) => (
            <Card key={i} cardStr={c} />
          ))}
          {Array.from({ length: 5 - state.board.length }).map((_, i) => (
            <Card key={`empty-${i}`} />
          ))}
        </div>
        <div className="pot-label">Банк</div>
        <div className="pot-value">{potTotal}</div>
      </div>

      <div className="controls">
        <button className="btn" onClick={advance}>
          Далее ({STAGES[(STAGES.indexOf(state.street) + 1) % STAGES.length]})
        </button>
      </div>
    </div>
  );
}
