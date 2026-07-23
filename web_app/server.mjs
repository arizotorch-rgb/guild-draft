import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const rooms = new Map();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function roomId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  do {
    id = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(id));
  return id;
}

function clientId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createTurnModifiers() {
  return {
    leadershipBonus: 0,
    extraQuest: 0,
    questsAttempted: 0,
    dangerCountDelta: 0,
    battleExploreDangerCountDelta: 0,
    expeditionQuestCard: null,
    expeditionQuestId: null,
    expeditionQuestName: null,
    ignoreDangerNullify: false,
    preventNextDangerLeave: false,
    preventNextDanger: false,
    rerollNextDanger: false,
    cannotQuest: false,
    nextHandSize: null,
    marketInspectThenBuy: false,
    buyToDeckTop: false,
    exileAsLeave: false,
    leaveAsExile: false,
    preventDangerLeaveAll: false,
    preventNextCalamityUntilNextTurn: false,
    afterQuestExileParticipants: false,
    revealOpponentHands: false,
  };
}

function createRoom(playerCount = 4) {
  const id = roomId();
  const room = {
    id,
    playerCount: Math.min(4, Math.max(2, Number(playerCount) || 4)),
    state: null,
    version: 0,
    seats: {},
    clients: new Map(),
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  });
  res.end(JSON.stringify(data));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10_000_000) {
        reject(new Error("request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function sse(res, event, payload) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function broadcast(room, event, payload) {
  for (const res of room.clients.values()) sse(res, event, payload);
}

function shuffle(cards) {
  const copy = [...cards];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function draw(deck) {
  return deck.shift() || null;
}

function timeText() {
  return new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
}

function addServerLog(state, text) {
  state.log = [`${timeText()} ${text}`, ...(state.log || [])].slice(0, 80);
}

function queueCardPresentation(state, card, action, playerName) {
  if (!card) return;
  const event = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: "cardPresentation",
    action,
    playerName,
    card,
    createdAt: Date.now(),
  };
  state.presentationEvents = [event, ...(state.presentationEvents || [])].slice(0, 12);
}

function currentPlayer(state) {
  return state.players?.[state.active] || null;
}

function moneyFromCard(card) {
  const text = [card?.moneyEffect, card?.effect, card?.operationEffect].filter(Boolean).join(" ");
  const match = text.match(/(\d+)\s*金/);
  return match ? Number(match[1]) : 0;
}

function drawCards(state, player, count) {
  for (let index = 0; index < count; index += 1) {
    if (player.deck.length === 0 && player.discard.length > 0) {
      player.deck = shuffle(player.discard);
      player.discard = [];
      addServerLog(state, `${player.name}: 捨て札を山札に戻してシャッフル`);
    }
    const card = draw(player.deck);
    if (card) player.hand.push(card);
  }
}

function refillMarket(state) {
  while ((state.market || []).length < 8 && (state.marketDeck || []).length > 0) {
    state.market.push(draw(state.marketDeck));
  }
}

function currentReservationPlayerIndex(state) {
  const phase = state?.reservationPhase;
  if (!phase?.active || !Array.isArray(phase.order)) return null;
  const playerIndex = Number(phase.order[Number(phase.current || 0)]);
  return Number.isInteger(playerIndex) ? playerIndex : null;
}

function marketReservationFor(state, index) {
  return (state.marketReservations || []).find((reservation) => Number(reservation.marketIndex) === Number(index)) || null;
}

function playerReservation(state, playerIndex) {
  return (state.marketReservations || []).find((reservation) => Number(reservation.playerIndex) === Number(playerIndex)) || null;
}

function marketPurchaseCost(state, index, playerIndex) {
  const card = state.market?.[index];
  const base = Number(card?.cost || 0);
  const reservation = marketReservationFor(state, index);
  return reservation && Number(reservation.playerIndex) === Number(playerIndex) ? Math.max(0, base - 1) : base;
}

function clearMarketReservationAt(state, index) {
  state.marketReservations = (state.marketReservations || []).filter(
    (reservation) => Number(reservation.marketIndex) !== Number(index),
  );
}

function clearReservationsForPlayer(state, playerIndex) {
  state.marketReservations = (state.marketReservations || []).filter(
    (reservation) => Number(reservation.playerIndex) !== Number(playerIndex),
  );
}

function removeMarketReservationAt(state, index) {
  state.marketReservations = (state.marketReservations || [])
    .filter((reservation) => Number(reservation.marketIndex) !== Number(index))
    .map((reservation) =>
      Number(reservation.marketIndex) > Number(index)
        ? { ...reservation, marketIndex: Number(reservation.marketIndex) - 1 }
        : reservation,
    );
}

function removeMarketCardAt(state, index) {
  const card = state.market.splice(index, 1)[0];
  removeMarketReservationAt(state, index);
  return card || null;
}

function chooseTurnAction(state, action) {
  if (state.gameEnded) throw new Error("game already ended");
  if (currentReservationPlayerIndex(state) != null) throw new Error("reservation phase is active");
  if (state.turnAction && state.turnAction !== action) {
    throw new Error(`turn action already selected: ${state.turnAction}`);
  }
  if (!state.turnAction) state.turnAction = action;
}

function applyCommandToState(state, command = {}) {
  if (!state || typeof state !== "object") throw new Error("state is required");
  const next = JSON.parse(JSON.stringify(state));
  const player = currentPlayer(next);
  if (!player) throw new Error("active player not found");
  const payload = command.payload || {};
  next.marketReservations = Array.isArray(next.marketReservations) ? next.marketReservations : [];

  switch (command.type) {
    case "placeReservation": {
      const reservationPlayerIndex = currentReservationPlayerIndex(next);
      if (reservationPlayerIndex == null) throw new Error("reservation phase is not active");
      const marketIndex = Number(payload.marketIndex);
      if (!Number.isInteger(marketIndex) || marketIndex < 0 || marketIndex >= (next.market || []).length) {
        throw new Error("invalid market index");
      }
      if (marketReservationFor(next, marketIndex)) throw new Error("market card is already reserved");
      if (playerReservation(next, reservationPlayerIndex)) throw new Error("player already reserved a card");
      next.marketReservations.push({ marketIndex, playerIndex: reservationPlayerIndex });
      const reserver = next.players?.[reservationPlayerIndex];
      addServerLog(next, `${reserver?.name || `P${reservationPlayerIndex + 1}`}: ${next.market[marketIndex].name} に予約トークン`);
      next.reservationPhase.current = Number(next.reservationPhase.current || 0) + 1;
      if (next.reservationPhase.current >= next.reservationPhase.order.length) {
        next.reservationPhase.active = false;
        addServerLog(next, "予約フェーズ終了。P1から通常手番を開始します");
      }
      return next;
    }
    case "autoMoney": {
      if (next.gameEnded) throw new Error("game already ended");
      let gained = 0;
      for (const card of player.hand || []) {
        if (card.cardType === "operation") gained += moneyFromCard(card);
      }
      player.money = Number(player.money || 0) + gained;
      addServerLog(next, `${player.name}: 運営カードから${gained}金を生成`);
      return next;
    }
    case "buyMarket": {
      chooseTurnAction(next, "buy");
      const marketIndex = Number(payload.index);
      if (!Number.isInteger(marketIndex) || marketIndex < 0 || marketIndex >= (next.market || []).length) {
        throw new Error("invalid market index");
      }
      const card = next.market[marketIndex];
      const cost = marketPurchaseCost(next, marketIndex, Number(next.active));
      if (Number(player.money || 0) < cost) throw new Error("not enough money");
      player.money = Number(player.money || 0) - cost;
      const toDeckTop = Boolean(next.turnModifiers?.buyToDeckTop);
      if (toDeckTop) player.deck.unshift(card);
      else player.discard.push(card);
      removeMarketCardAt(next, marketIndex);
      refillMarket(next);
      queueCardPresentation(next, card, "購入", player.name);
      addServerLog(next, `${player.name}: ${card.name} を購入して${toDeckTop ? "山札の一番上" : "捨て札"}へ`);
      return next;
    }
    case "refreshMarket": {
      chooseTurnAction(next, "buy");
      if (next.marketRefreshUsed) throw new Error("market refresh already used");
      const indexes = [...new Set((payload.indexes || []).map(Number))]
        .filter((index) => Number.isInteger(index) && index >= 0 && index < (next.market || []).length)
        .sort((a, b) => b - a)
        .slice(0, 1);
      if (indexes.length === 0) throw new Error("market cards are not selected");
      const names = [];
      for (const index of indexes) {
        const card = removeMarketCardAt(next, index);
        if (card) {
          names.push(card.name);
          next.marketDeck.push(card);
        }
      }
      refillMarket(next);
      next.marketRefreshUsed = true;
      addServerLog(next, `市場1枚更新: ${names.join("、")}`);
      return next;
    }
    case "endTurn": {
      if (next.gameEnded) throw new Error("game already ended");
      clearReservationsForPlayer(next, Number(next.active));
      player.firstTurnEnded = true;
      player.discard.push(...(player.hand || []));
      player.hand = [];
      const drawCount = Math.max(5, Number(next.turnModifiers?.nextHandSize || 0));
      player.money = 0;
      drawCards(next, player, drawCount);
      next.selectedHand = [];
      next.questPartySelection = [];
      next.pendingQuest = null;
      next.questModalOpen = false;
      next.usedOperations = [];
      next.usedPassives = [];
      next.usedFormationEffects = [];
      next.formationEffectState = { constant: [], singleUse: [] };
      next.dangerInterruption = null;
      next.passiveWindow = null;
      if (next.turnModifiers?.expeditionQuestCard) next.questDeck.unshift(next.turnModifiers.expeditionQuestCard);
      next.turnModifiers = createTurnModifiers();
      next.turnAction = null;
      next.marketRefreshUsed = false;
      if (next.endgame) {
        if (next.endgame.skipCurrentEnd) {
          next.endgame.skipCurrentEnd = false;
        } else {
          next.endgame.remainingTurns -= 1;
          if (next.endgame.remainingTurns <= 0) {
            next.gameEnded = true;
            addServerLog(next, "ゲーム終了。結果を確認してください");
            return next;
          }
          addServerLog(next, `終了まで残り${next.endgame.remainingTurns}ターン`);
        }
      }
      next.active = (Number(next.active) + 1) % next.players.length;
      if (next.active === 0) next.turn = Number(next.turn || 1) + 1;
      addServerLog(next, `${player.name}: ターン終了。${currentPlayer(next)?.name || "次のプレイヤー"}へ手番`);
      addServerLog(next, `${player.name}: ターン終了`);
      return next;
    }
    default:
      throw new Error("unknown command");
  }
}

function seatForClient(room, id) {
  for (const [seat, entry] of Object.entries(room.seats)) {
    if (entry?.clientId === id) return Number(seat);
  }
  return null;
}

function releaseSeatsForClient(room, id) {
  if (!id) return false;
  let released = false;
  for (const [seat, entry] of Object.entries(room.seats)) {
    if (entry?.clientId === id) {
      delete room.seats[seat];
      released = true;
    }
  }
  return released;
}

function validateState(room, state) {
  if (!state || typeof state !== "object") return "state is required";
  if (!Array.isArray(state.players)) return "players must be an array";
  if (state.players.length !== room.playerCount) return "player count mismatch";
  const active = Number(state.active);
  if (!Number.isInteger(active) || active < 0 || active >= room.playerCount) return "invalid active player";
  return "";
}

function commitRoomState(room, body) {
  const id = body.clientId || "";
  const seat = seatForClient(room, id);
  if (seat == null) {
    return { status: 403, body: { error: "only seated players can commit state" } };
  }

  const baseVersion = Number(body.baseVersion);
  if (baseVersion !== room.version) {
    return {
      status: 409,
      body: { error: "stale state", version: room.version, state: room.state, seats: room.seats },
    };
  }

  const validationError = validateState(room, body.state);
  if (validationError) return { status: 400, body: { error: validationError } };

  if (!room.state) {
    if (seat !== 0) return { status: 403, body: { error: "initial state must be committed by P1" } };
  } else {
    const activeSeat = Number(room.state.active);
    const activeClientId = room.seats[activeSeat]?.clientId;
    if (!activeClientId) {
      return { status: 403, body: { error: "active player is not seated" } };
    }
    if (activeClientId !== id) {
      return { status: 403, body: { error: "only the active player can commit state" } };
    }
  }

  room.state = body.state;
  room.version += 1;
  return { status: 200, body: { ok: true, version: room.version } };
}

function commandRoomState(room, body) {
  const id = body.clientId || "";
  const seat = seatForClient(room, id);
  if (seat == null) return { status: 403, body: { error: "only seated players can run commands" } };
  if (!room.state) return { status: 409, body: { error: "room state is not initialized" } };

  const baseVersion = Number(body.baseVersion);
  if (baseVersion !== room.version) {
    return { status: 409, body: { error: "stale state", version: room.version, state: room.state, seats: room.seats } };
  }

  const reservationSeat = body.command?.type === "placeReservation" ? currentReservationPlayerIndex(room.state) : null;
  const activeSeat = reservationSeat != null ? reservationSeat : Number(room.state.active);
  const activeClientId = room.seats[activeSeat]?.clientId;
  if (!activeClientId) return { status: 403, body: { error: "active player is not seated" } };
  if (activeClientId !== id) {
    return {
      status: 403,
      body: { error: reservationSeat != null ? "only the reservation player can run commands" : "only the active player can run commands" },
    };
  }

  try {
    const state = applyCommandToState(room.state, body.command);
    const validationError = validateState(room, state);
    if (validationError) return { status: 400, body: { error: validationError } };
    room.state = state;
    room.version += 1;
    return { status: 200, body: { ok: true, version: room.version, state: room.state } };
  } catch (error) {
    return { status: 400, body: { error: error.message || "command failed" } };
  }
}

function joinRoom(room, requestedClientId, seat, name) {
  const id = requestedClientId || clientId();
  const normalizedSeat = seat === "spectator" ? "spectator" : Number(seat);
  if (Number.isInteger(normalizedSeat) && normalizedSeat >= 0 && normalizedSeat < room.playerCount) {
    releaseSeatsForClient(room, id);
    const existing = room.seats[normalizedSeat];
    if (existing?.clientId && existing.clientId !== id && room.clients.has(existing.clientId)) {
      return { error: "seat is already occupied" };
    }
    room.seats[normalizedSeat] = { clientId: id, name: name || `P${normalizedSeat + 1}` };
  }
  return { clientId: id };
}

async function handleApi(req, res, url) {
  if (req.method === "POST" && url.pathname === "/api/rooms") {
    const body = await readJson(req);
    const room = createRoom(body.playerCount);
    sendJson(res, 201, { roomId: room.id, playerCount: room.playerCount });
    return true;
  }

  const match = url.pathname.match(/^\/api\/rooms\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) return false;
  const room = rooms.get(match[1]);
  if (!room) {
    sendJson(res, 404, { error: "room not found" });
    return true;
  }
  const action = match[2] || "";

  if (req.method === "GET" && !action) {
    sendJson(res, 200, {
      roomId: room.id,
      playerCount: room.playerCount,
      version: room.version,
      state: room.state,
      seats: room.seats,
    });
    return true;
  }

  if (req.method === "POST" && action === "join") {
    const body = await readJson(req);
    const join = joinRoom(room, body.clientId, body.seat, body.name);
    if (join.error) {
      sendJson(res, 409, { error: join.error, seats: room.seats });
      return true;
    }
    broadcast(room, "seats", { seats: room.seats });
    sendJson(res, 200, {
      roomId: room.id,
      clientId: join.clientId,
      playerCount: room.playerCount,
      version: room.version,
      state: room.state,
      seats: room.seats,
    });
    return true;
  }

  if (req.method === "POST" && action === "leave") {
    const body = await readJson(req);
    releaseSeatsForClient(room, body.clientId || "");
    broadcast(room, "seats", { seats: room.seats });
    sendJson(res, 200, { ok: true, seats: room.seats });
    return true;
  }

  if (req.method === "POST" && action === "commit") {
    const body = await readJson(req);
    const result = commitRoomState(room, body);
    if (result.status !== 200) {
      sendJson(res, result.status, result.body);
      return true;
    }
    broadcast(room, "state", {
      roomId: room.id,
      version: room.version,
      state: room.state,
      sourceClientId: body.clientId || null,
    });
    sendJson(res, 200, result.body);
    return true;
  }

  if (req.method === "POST" && action === "command") {
    const body = await readJson(req);
    const result = commandRoomState(room, body);
    if (result.status !== 200) {
      sendJson(res, result.status, result.body);
      return true;
    }
    broadcast(room, "state", {
      roomId: room.id,
      version: room.version,
      state: room.state,
      sourceClientId: body.clientId || null,
      commandType: body.command?.type || null,
    });
    sendJson(res, 200, result.body);
    return true;
  }

  if (req.method === "POST" && action === "state") {
    sendJson(res, 410, { error: "use /commit; direct state writes are disabled" });
    return true;
  }

  if (req.method === "GET" && action === "events") {
    const id = url.searchParams.get("clientId") || clientId();
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      "access-control-allow-origin": "*",
    });
    room.clients.set(id, res);
    sse(res, "hello", {
      roomId: room.id,
      clientId: id,
      playerCount: room.playerCount,
      version: room.version,
      state: room.state,
      seats: room.seats,
    });
    const heartbeat = setInterval(() => sse(res, "ping", { now: Date.now() }), 25_000);
    req.on("close", () => {
      clearInterval(heartbeat);
      room.clients.delete(id);
    });
    return true;
  }

  sendJson(res, 404, { error: "not found" });
  return true;
}

function serveStatic(req, res, url) {
  const relativePath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(__dirname, relativePath));
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isStaticAsset = /\.(?:css|js|mjs|json|png|jpe?g|webp|svg|ico)$/i.test(filePath);
    const cacheControl = ext === ".html" ? "no-store" : isStaticAsset ? "public, max-age=31536000, immutable" : "public, max-age=60";
    res.writeHead(200, {
      "content-type": MIME_TYPES[ext] || "application/octet-stream",
      "cache-control": cacheControl,
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
      });
      res.end();
      return;
    }
    if (req.method === "GET" && url.pathname === "/healthz") {
      sendJson(res, 200, { ok: true, rooms: rooms.size });
      return;
    }
    if (url.pathname.startsWith("/api/") && (await handleApi(req, res, url))) return;
    serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Boardgame web app server: http://localhost:${PORT}`);
  console.log(`LAN access: http://<this-pc-ip>:${PORT}`);
});
