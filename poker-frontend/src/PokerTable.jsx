import { useState, useEffect, useRef, useCallback } from "react";

// ---------------------------------------------------------------------------
// PokerTable — table UI for up to 6 seats, wired to the real server state
// shape from src/table.js (getPublicState) via a live WebSocket connection
// to poker-engine (server.js), running on port 3000.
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

function parseCard(str) {
  if (!str || str === "??") return null;
  return { rank: str[0] === "T" ? "10" : str[0], suit: str[1] };
}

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

const TABLE_CENTER = { x: 52, y: 43 };
const SEAT_RADIUS = { rx: 45, ry: 37 };

function seatPosition(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  let y = TABLE_CENTER.y + SEAT_RADIUS.ry * Math.sin(rad);
  if (angleDeg === 270) y += 15;
  return {
    left: `${TABLE_CENTER.x + SEAT_RADIUS.rx * Math.cos(rad)}%`,
    top: `${y}%`,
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
  const isFaceCard = ["J", "Q", "K", "A"].includes(card.rank);

  return (
    <div className={`card face ${isRed ? "red" : "black"} ${small ? "small" : ""}`}>
      <div className="card-corner top-left">
        <span className="rank">{card.rank}</span>
        <span className="suit">{suitSymbol}</span>
      </div>
      <div className="card-center">
        <span className="big-suit">{suitSymbol}</span>
        {isFaceCard && <span className="face-rank">{card.rank}</span>}
      </div>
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
      <div className="hole-cards">
        {holeCards.length === 0
          ? null
          : holeCards.map((c, i) => (
              <Card key={i} cardStr={isYou ? c : undefined} faceDown={!isYou && c === "??"} small />
            ))}
      </div>
      <div className="avatar-wrap">
        <div className="avatar" style={{ backgroundImage: `url(${AVATAR_IMGS[avatarIdx % AVATAR_IMGS.length]})` }} />
        {isDealer && <div className="dealer-button" style={{ backgroundImage: `url(${DEALER_IMG})` }} />}
      </div>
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
// Live connection to poker-engine (server.js) over WebSocket.
// In dev (Vite on 5173) the backend lives on a different port (3000), so we
// point the socket there explicitly. Once you build+deploy through the real
// server, both are served from the same origin and this still works.
// ---------------------------------------------------------------------------
const isViteDev = location.port === "5173";
const host = isViteDev ? `${location.hostname}:3000` : location.host;

function useLiveState() {
  const [state, setState] = useState(null);
  const [youAre, setYouAre] = useState(null);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const wsRef = useRef(null);

  const join = useCallback((name) => {
   const proto = location.protocol === "https:" ? "wss" : "ws";
const ws = new WebSocket(`${proto}://${host}`);
    wsRef.current = ws;

    ws.onopen = () => {
      const tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.initData) {
        ws.send(JSON.stringify({ type: "join", initData: tg.initData }));
      } else {
        ws.send(JSON.stringify({ type: "join", name }));
      }
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "state") {
        setState(msg.state);
        setYouAre(msg.youAre);
        setJoined(true);
        setError("");
      } else if (msg.type === "error") {
        setError(msg.message);
      }
    };

    ws.onclose = () => setJoined(false);
    ws.onerror = () => setError("Не удалось подключиться к серверу");
  }, []);

  const send = useCallback((obj) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(obj));
    }
  }, []);

  useEffect(() => {
    return () => wsRef.current && wsRef.current.close();
  }, []);

  return { state, youAre, error, joined, join, send };
}

function JoinScreen({ onJoin, error }) {
  const [name, setName] = useState("");
  const insideTelegram = !!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);

  return (
    <div style={{ maxWidth: 320, margin: "60px auto", textAlign: "center", color: "#f1e9d8", fontFamily: "sans-serif" }}>
      <h2>Poker Engine</h2>
      {!insideTelegram && (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Твоё имя"
          style={{ padding: 8, fontSize: 16, width: "100%", boxSizing: "border-box", marginBottom: 10 }}
        />
      )}
      <button
        onClick={() => onJoin(name)}
        style={{ padding: "10px 20px", fontSize: 16, fontWeight: 700, background: "#d4af37", border: "none", borderRadius: 8, cursor: "pointer" }}
      >
        Присоединиться
      </button>
      {error && <p style={{ color: "#ff6666", marginTop: 10 }}>{error}</p>}
    </div>
  );
}
function ResultBanner({ result, players }) {
  if (!result) return null;
  const nameFor = (id) => players.find((p) => p.id === id)?.name || id;

  return (
    <div className="result-banner">
      {result.showdownHands && (
        <div className="showdown-hands">
          {result.showdownHands.map((h) => (
            <div key={h.id} className="showdown-hand">
              <span className="sh-name">{h.name}</span>
              <span className="sh-combo">{h.hand}</span>
              <span className="sh-cards">
                {h.cards.map((c, i) => (
                  <Card key={i} cardStr={`${c.rank}${c.suit}`} small />
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="winners-line">
        {result.winners.map((w) => `${nameFor(w.id)} +${w.amount}`).join(", ")}
      </div>
    </div>
  );
}
export default function PokerTable() {
  const { state, youAre, error, joined, join, send } = useLiveState();
  const [raiseAmount, setRaiseAmount] = useState(10);

  if (!joined || !state) {
    return <JoinScreen onJoin={join} error={error} />;
  }

  const seatCount = 6;
  const angles = SEAT_ANGLES_BY_COUNT[seatCount];
  const seats = [...state.players];
  while (seats.length < seatCount) seats.push(null);
  const potTotal = (state.pots || []).reduce((sum, p) => sum + p.amount, 0);
  const isMyTurn = state.actionOn === youAre;

  return (
    <div className="table-wrap">
      <style>{`
        :root { --gold: #d4af37; --cream: #f1e9d8; --red: #c0392b; }
        .table-wrap { position: relative; width: 100%; max-width: 520px; padding-top: 70px; margin: 0 auto 90px auto; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--cream); box-sizing: border-box; }
        .table-inner { position: relative; width: 100%; aspect-ratio: 3 / 2; }
        .table-bg { position: absolute; inset: 0; background-image: url(${TABLE_IMG}); background-size: contain; background-repeat: no-repeat; background-position: center; }
        .center { position: absolute; left: ${TABLE_CENTER.x}%; top: ${TABLE_CENTER.y}%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 6px; }
        .board-cards { display: flex; gap: 4px; min-height: 54px; }
        .pot-label { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85; text-shadow: 0 1px 2px rgba(0,0,0,0.8); }
        .pot-value { font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 700; color: var(--gold); text-shadow: 0 1px 2px rgba(0,0,0,0.8); }
        .card { width: 44px; height: 62px; border-radius: 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; line-height: 1; box-shadow: 0 2px 4px rgba(0,0,0,0.4); position: relative; background: linear-gradient(145deg, #fdfaf3, #f0ece4); border: 1.5px solid var(--gold); }
        .card.small { width: 30px; height: 42px; font-size: 9px; }
        .card.face.red { color: #d32f2f; }
        .card.face.black { color: #1a1a1a; }
        .card-corner { position: absolute; display: flex; flex-direction: column; align-items: center; line-height: 1; font-weight: 700; font-size: 10px; }
        .card.small .card-corner { font-size: 7px; }
        .card-corner.top-left { top: 3px; left: 4px; }
        .card-corner.bottom-right { bottom: 3px; right: 4px; transform: rotate(180deg); }
        .card-center { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; justify-content: center; }
        .big-suit { font-size: 28px; opacity: 0.9; }
        .card.small .big-suit { font-size: 18px; }
        .face-rank { font-size: 14px; font-weight: 900; margin-top: -2px; }
        .card.small .face-rank { font-size: 9px; }
        .card-corner .rank { font-size: 1.1em; font-weight: 800; }
        .card-corner .suit { font-size: 0.8em; margin-top: -1px; }
        .card.small .card-corner .rank { font-size: 0.9em; }
        .card.small .card-corner .suit { font-size: 0.7em; }
        @keyframes dealCard { from { transform: scale(0.5) rotate(5deg); opacity: 0; } to { transform: scale(1) rotate(0deg); opacity: 1; } }
        .card.face, .card.back { animation: dealCard 0.25s ease-out; }
        .card.back { background-image: url(${CARD_BACK_IMG}); background-size: contain; background-position: center; background-repeat: no-repeat; border: 1.5px solid var(--gold); background-color: #0b3d24; }
        .card.empty { background: rgba(255,255,255,0.06); border: 1px dashed rgba(255,255,255,0.15); }
        .seat { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px; width: 78px; }
        .seat.active .avatar { box-shadow: 0 0 0 3px var(--gold), 0 0 14px 2px rgba(212,175,55,0.7); }
        .seat.folded { opacity: 0.4; }
        .empty-seat .seat-label { font-size: 10px; opacity: 0.7; text-shadow: 0 1px 2px rgba(0,0,0,0.8); }
        .avatar { width: 36px; height: 36px; border-radius: 50%; background-color: #333; background-size: cover; background-position: center top; border: 1px solid rgba(255,255,255,0.2); }
        .avatar.empty { background-color: transparent; border: 1px dashed rgba(255,255,255,0.3); }
        .hole-cards { display: flex; gap: 2px; min-height: 31px; }
        .seat-info { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
        .seat-name { font-size: 10px; opacity: 0.9; text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .seat-stack { font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--gold); text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .avatar-wrap { position: relative; }
        .dealer-button { position: absolute; bottom: -2px; right: -6px; width: 18px; height: 18px; border-radius: 50%; background-size: cover; background-position: center; box-shadow: 0 1px 3px rgba(0,0,0,0.6); border: 1px solid var(--gold); }
        .seat-bet { margin-top: 2px; }
        .chipstack { display: flex; align-items: center; gap: 4px; }
        .chip { width: 16px; height: 16px; border-radius: 50%; background-size: cover; background-position: center; }
        .chip-amount { font-size: 10px; font-variant-numeric: tabular-nums; opacity: 0.95; text-shadow: 0 1px 2px rgba(0,0,0,0.9); }
        .stage-label { position: absolute; top: 4%; left: 50%; transform: translateX(-50%); font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.7; }
        .controls { position: absolute; bottom: -34px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: 90%; }
        .btn { padding: 8px 14px; border-radius: 8px; border: none; font-size: 12px; font-weight: 700; cursor: pointer; background: var(--gold); color: #1a1a1a; }
        .btn:active { transform: translateY(1px); }
        .err-box { color: #ff6666; text-align: center; margin-top: 40px; font-size: 13px; }
        .result-banner { position: absolute; bottom: 6%; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.75); border: 1px solid var(--gold); border-radius: 10px; padding: 8px 14px; text-align: center; max-width: 90%; }
.showdown-hands { display: flex; flex-direction: column; gap: 4px; margin-bottom: 6px; }
.showdown-hand { display: flex; align-items: center; gap: 6px; justify-content: center; font-size: 11px; }
.sh-combo { color: var(--gold); font-weight: 700; }
.sh-cards { display: flex; gap: 2px; }
.winners-line { font-weight: 700; color: var(--gold); font-size: 13px; }
      `}</style>

      <div className="table-inner">
        <div className="table-bg" />
        <div className="stage-label">{state.street || "ожидание"}</div>

        {angles.map((angle, i) => {
          const player = seats[i];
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
            {(state.board || []).map((c, i) => (
              <Card key={i} cardStr={c} />
            ))}
            {Array.from({ length: 5 - (state.board || []).length }).map((_, i) => (
              <Card key={`empty-${i}`} />
            ))}
          </div>
          <div className="pot-label">Банк</div>
          <div className="pot-value">{potTotal}</div>
        </div>
      </div>
      {state.street === "ended" && <ResultBanner result={state.result} players={state.players} />}

      <div className="controls">
        {!state.street || state.street === "ended" ? (
          <button className="btn" onClick={() => send({ type: "start" })}>
            Начать раздачу
          </button>
        ) : null}
        {state.street === "showdown" && (
          <button className="btn" onClick={() => send({ type: "nextHand" })}>
            Следующая раздача
          </button>
        )}
        {isMyTurn && (
          <>
            <button className="btn" onClick={() => send({ type: "action", action: "fold" })}>Фолд</button>
            <button className="btn" onClick={() => send({ type: "action", action: "check" })}>Чек</button>
            <button className="btn" onClick={() => send({ type: "action", action: "call" })}>Колл</button>
            <input
              type="number"
              value={raiseAmount}
              onChange={(e) => setRaiseAmount(Number(e.target.value))}
              style={{ width: 60 }}
            />
            <button className="btn" onClick={() => send({ type: "action", action: "raise", amount: raiseAmount })}>Рейз</button>
            <button className="btn" onClick={() => send({ type: "action", action: "allin" })}>Олл-ин</button>
          </>
        )}
      </div>

      {error && <div className="err-box">{error}</div>}
    </div>
  );
}