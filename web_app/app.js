const DATA = window.BOARDGAME_DATA;

const TYPE_LABELS = {
  adventurer: "冒険者",
  operation: "運営",
  guild: "ギルド",
  quest: "クエスト",
  danger: "危険",
};

const RANK_COLORS = {
  D: "#9ca3af",
  C: "#2563eb",
  B: "#16a34a",
  A: "#dc2626",
  S: "#7c3aed",
};

const DEFAULT_DANGER_AUTOMATION_OPTIONS = {
  resolutionModes: ["自動", "選択", "手動"],
  timings: ["公開時", "成功時", "継続"],
  targetSelectors: [
    "先頭",
    "2番",
    "3番",
    "4番",
    "最後尾",
    "最後尾の前",
    "先頭2枚",
    "2番+最後尾",
    "全パーティ",
    "任意",
    "知力最高",
    "技巧最高",
    "能力合計最低",
    "知力5以上",
    "武力2以下",
    "知力1以下",
    "全プレイヤー",
    "他プレイヤー",
    "クエスト種別",
  ],
  actions: [
    "離脱",
    "除外",
    "能力0",
    "能力0+条件離脱",
    "能力0+条件除外",
    "複合",
    "自動成功",
    "防御",
    "隊列入替",
    "市場更新",
    "手札捨て札",
    "山札除外",
    "山札公開分岐",
    "捨て札除外",
    "危険山札確認",
    "他プレイヤードロー",
    "効果なし",
  ],
  stats: ["なし", "武力", "知力", "技巧", "複数"],
  repeatLimits: ["単発", "1回", "継続"],
};

const DANGER_AUTOMATION_OPTIONS = DATA.dangerAutomationOptions || DEFAULT_DANGER_AUTOMATION_OPTIONS;

const TURN_ACTION_LABELS = {
  buy: "購入",
  quest: "クエスト",
};

const viewerState = { query: "", type: "all", rank: "all", dangerAutomation: "all" };
const effectState = { party: [], latestSummary: "", log: [] };
const localUiState = { handDockExpanded: false };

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

const gameState = {
  started: false,
  players: [],
  active: 0,
  turn: 1,
  questDeck: [],
  publicQuests: [],
  marketDeck: [],
  market: [],
  marketReservations: [],
  reservationPhase: null,
  dangerDeck: [],
  dangerDiscard: [],
  currentDanger: null,
  selectedHand: new Set(),
  questPartySelection: [],
  usedOperations: new Set(),
  handInterference: false,
  inspectDeck: false,
  log: [],
  lastResult: null,
  pendingQuest: null,
  questModalOpen: false,
  marketAssistOpen: false,
  handAssistOpen: false,
  operationChoice: null,
  interferenceShieldChoice: null,
  dangerInterruption: null,
  dangerChoiceQueue: [],
  usedPassives: new Set(),
  usedFormationEffects: new Set(),
  formationEffectState: { constant: [], singleUse: [] },
  passiveWindow: null,
  turnModifiers: createTurnModifiers(),
  turnAction: null,
  marketRefreshUsed: false,
  boardFocusMode: false,
  endgame: null,
  gameEnded: false,
  lastSelectedCardId: null,
  finalScoreShown: false,
  presentationEvents: [],
};

const allCards = [
  ...DATA.adventurers,
  ...DATA.operations,
  ...DATA.guilds,
  ...DATA.quests,
  ...DATA.dangers,
];
const STARTER_ONLY_CARD_IDS = new Set(["ADV-053"]);
const marketSource = [...DATA.adventurers, ...DATA.operations].filter(
  (card) => Number(card.cost || 0) > 0 && !STARTER_ONLY_CARD_IDS.has(card.id),
);

const $ = (selector) => document.querySelector(selector);
const grid = $("#cardGrid");
const stats = $("#stats");
const summary = $("#summary");
const template = $("#cardTemplate");

const ONLINE_SET_FIELDS = ["selectedHand", "usedOperations", "usedPassives", "usedFormationEffects"];
const shownPresentationEvents = new Set();
const turnNoticeState = { key: "" };
const onlineState = {
  roomId: "",
  clientId: localStorage.getItem("boardgameClientId") || "",
  seat: "spectator",
  connected: false,
  applyingRemoteState: false,
  eventSource: null,
  pendingSync: null,
  announcementTimer: null,
  version: 0,
  localDirty: false,
  playerCount: 4,
  seats: {},
};
if (!onlineState.clientId) {
  onlineState.clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem("boardgameClientId", onlineState.clientId);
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

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function cardArtPath(card) {
  return card?.webArtPath || card?.artPath || "";
}

function serializeGameState() {
  const snapshot = {};
  for (const [key, value] of Object.entries(gameState)) {
    snapshot[key] = value instanceof Set ? [...value] : value;
  }
  return JSON.parse(JSON.stringify(snapshot));
}

function applySerializedGameState(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return;
  for (const [key, value] of Object.entries(snapshot)) {
    gameState[key] = ONLINE_SET_FIELDS.includes(key) ? new Set(value || []) : value;
  }
  for (const key of ONLINE_SET_FIELDS) {
    if (!(gameState[key] instanceof Set)) gameState[key] = new Set();
  }
  gameState.turnModifiers = { ...createTurnModifiers(), ...(gameState.turnModifiers || {}) };
  gameState.marketRefreshUsed = Boolean(gameState.marketRefreshUsed);
  gameState.marketReservations = Array.isArray(gameState.marketReservations) ? gameState.marketReservations : [];
  gameState.reservationPhase = gameState.reservationPhase || null;
  gameState.formationEffectState = gameState.formationEffectState || { constant: [], singleUse: [] };
  gameState.dangerChoiceQueue = gameState.dangerChoiceQueue || [];
  gameState.presentationEvents = Array.isArray(gameState.presentationEvents) ? gameState.presentationEvents : [];
}

function onlineSeatIndex() {
  return onlineState.seat === "spectator" ? null : Number(onlineState.seat);
}

function canOperateOnline() {
  if (!onlineState.connected) return true;
  const seat = onlineSeatIndex();
  const reservationPlayer = currentReservationPlayerIndex();
  if (reservationPlayer != null) return Number.isInteger(seat) && seat === reservationPlayer;
  return Number.isInteger(seat) && seat === Number(gameState.active);
}

function localPlayerIndex() {
  if (onlineState.connected) {
    const seat = onlineSeatIndex();
    if (Number.isInteger(seat) && seat >= 0 && seat < (gameState.players?.length || 0)) return seat;
  }
  return Number(gameState.active || 0);
}

function localPlayer() {
  return gameState.players?.[localPlayerIndex()] || currentPlayer();
}

function requireOnlineTurn() {
  if (canOperateOnline()) return true;
  updateOnlineStatus(
    currentReservationPlayerIndex() != null
      ? "オンライン: 現在の予約プレイヤーだけ操作できます"
      : "オンライン: 現在の手番プレイヤーだけ操作できます",
  );
  return false;
}

function updateOnlineStatus(text = "") {
  const status = $("#onlineStatus");
  if (!status) return;
  if (text) {
    status.textContent = text;
    return;
  }
  status.textContent = onlineState.connected
    ? `接続中 ${onlineState.roomId} / ${onlineState.seat === "spectator" ? "観戦" : `P${Number(onlineState.seat) + 1}`}`
    : "未接続";
  renderOnlineSeats();
}

function renderOnlineSeats() {
  const container = $("#onlineSeats");
  if (!container) return;
  if (!onlineState.connected && !onlineState.roomId) {
    container.innerHTML = "";
    return;
  }
  const playerCount = Number(onlineState.playerCount || gameState.players?.length || 4);
  const seats = onlineState.seats || {};
  container.innerHTML = Array.from({ length: playerCount }, (_, index) => {
    const entry = seats[index];
    const occupied = Boolean(entry?.clientId);
    const self = occupied && entry.clientId === onlineState.clientId;
    const label = occupied ? entry.name || `P${index + 1}` : "空き";
    return `<span class="onlineSeatBadge ${occupied ? "occupied" : ""} ${self ? "self" : ""}">P${index + 1}: ${escapeHtml(label)}</span>`;
  }).join("");
}

function compactOnlineAnnouncement(entry) {
  const text = String(entry || "")
    .replace(/^\d{1,2}:\d{2}\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 74 ? `${text.slice(0, 73)}…` : text;
}

function remoteLogEntries(nextLog, previousLog) {
  const next = Array.isArray(nextLog) ? nextLog : [];
  const previousFirst = Array.isArray(previousLog) ? previousLog[0] : null;
  const entries = [];
  for (const item of next) {
    if (previousFirst && item === previousFirst) break;
    entries.push(item);
    if (entries.length >= 3) break;
  }
  return entries;
}

function showOnlineAnnouncement(text) {
  const announcement = $("#onlineAnnouncement");
  if (!announcement) return;
  clearTimeout(onlineState.announcementTimer);
  if (!text) {
    announcement.classList.add("hidden");
    announcement.textContent = "";
    return;
  }
  announcement.textContent = text;
  announcement.classList.remove("hidden");
  onlineState.announcementTimer = setTimeout(() => {
    announcement.classList.add("hidden");
    announcement.textContent = "";
  }, 4500);
}

function announceRemoteState(nextState) {
  const entries = remoteLogEntries(nextState?.log, gameState.log);
  if (!entries.length) return;
  const text = compactOnlineAnnouncement(entries[0]);
  if (!text) return;
  showOnlineAnnouncement(entries.length > 1 ? `${text}（ほか${entries.length - 1}件）` : text);
}

function onlineApiUrl(path) {
  const base = window.location.protocol === "file:" ? "http://localhost:3000" : "";
  return `${base}${path}`;
}

function showOnlineServerLaunchGuide() {
  updateOnlineStatus("start_server.cmd をダブルクリックすると起動します");
}

async function postRoomJson(path, data) {
  let response;
  try {
    response = await fetch(onlineApiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data || {}),
    });
  } catch (error) {
    if (window.location.protocol === "file:") {
      throw new Error("オンラインサーバーを起動してください: node server.mjs");
    }
    throw error;
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const error = new Error(payload?.error || response.statusText);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return response.json();
}

async function pushOnlineStateNow({ force = false } = {}) {
  if (!onlineState.connected || onlineState.applyingRemoteState || !onlineState.roomId) return;
  if (!force && !onlineState.localDirty) return;
  const state = serializeGameState();
  try {
    const result = await postRoomJson(`/api/rooms/${encodeURIComponent(onlineState.roomId)}/commit`, {
      clientId: onlineState.clientId,
      baseVersion: onlineState.version,
      state,
    });
    onlineState.version = result.version || onlineState.version;
    onlineState.localDirty = false;
    updateOnlineStatus();
  } catch (error) {
    if ((error.status === 409 || error.status === 403) && error.payload?.state) {
      onlineState.version = error.payload.version || onlineState.version;
      onlineState.localDirty = false;
      onlineState.applyingRemoteState = true;
      applySerializedGameState(error.payload.state);
      renderGame();
      onlineState.applyingRemoteState = false;
    }
    updateOnlineStatus(`同期失敗: ${error.message}`);
  }
}

async function runOnlineCommand(type, payload = {}) {
  if (!onlineState.connected) return false;
  if (!requireOnlineTurn()) return true;
  try {
    const result = await postRoomJson(`/api/rooms/${encodeURIComponent(onlineState.roomId)}/command`, {
      clientId: onlineState.clientId,
      baseVersion: onlineState.version,
      command: { type, payload },
    });
    onlineState.version = result.version || onlineState.version;
    onlineState.localDirty = false;
    if (result.state) {
      onlineState.applyingRemoteState = true;
      applySerializedGameState(result.state);
      renderGame();
      onlineState.applyingRemoteState = false;
    }
    updateOnlineStatus();
  } catch (error) {
    if ((error.status === 409 || error.status === 403) && error.payload?.state) {
      onlineState.version = error.payload.version || onlineState.version;
      onlineState.localDirty = false;
      onlineState.applyingRemoteState = true;
      applySerializedGameState(error.payload.state);
      renderGame();
      onlineState.applyingRemoteState = false;
    }
    updateOnlineStatus(`操作失敗: ${error.message}`);
  }
  return true;
}

function scheduleOnlineStatePush() {
  if (!onlineState.connected || onlineState.applyingRemoteState) return;
  clearTimeout(onlineState.pendingSync);
  onlineState.pendingSync = setTimeout(pushOnlineStateNow, 180);
}

async function closeOnlineRoom({ notifyServer = true } = {}) {
  const roomId = onlineState.roomId;
  const clientId = onlineState.clientId;
  if (notifyServer && onlineState.connected && roomId) {
    await postRoomJson(`/api/rooms/${encodeURIComponent(roomId)}/leave`, { clientId }).catch(() => null);
  }
  if (onlineState.eventSource) onlineState.eventSource.close();
  onlineState.eventSource = null;
  onlineState.connected = false;
  onlineState.roomId = "";
  onlineState.seats = {};
  updateOnlineStatus();
}

async function connectOnlineRoom(roomId, seat = "spectator") {
  const normalizedRoomId = String(roomId || "").trim().toUpperCase();
  if (!normalizedRoomId) {
    updateOnlineStatus("ルームIDを入力してください");
    return;
  }
  if (onlineState.connected && onlineState.roomId && onlineState.roomId !== normalizedRoomId) {
    await closeOnlineRoom();
  } else if (onlineState.eventSource) {
    onlineState.eventSource.close();
  }
  onlineState.roomId = normalizedRoomId;
  onlineState.seat = seat;
  updateOnlineStatus("接続中...");
  const join = await postRoomJson(`/api/rooms/${encodeURIComponent(normalizedRoomId)}/join`, {
    clientId: onlineState.clientId,
    seat,
    name: seat === "spectator" ? "観戦" : `P${Number(seat) + 1}`,
  });
  onlineState.clientId = join.clientId || onlineState.clientId;
  localStorage.setItem("boardgameClientId", onlineState.clientId);
  onlineState.connected = true;
  onlineState.version = join.version || 0;
  onlineState.playerCount = join.playerCount || onlineState.playerCount;
  onlineState.seats = join.seats || {};
  if (join.state) {
    onlineState.applyingRemoteState = true;
    applySerializedGameState(join.state);
    renderGame();
    onlineState.applyingRemoteState = false;
  } else if (Number(seat) === 0) {
    await pushOnlineStateNow({ force: true });
  } else {
    updateOnlineStatus("P1の初期化待ち");
  }
  const events = new EventSource(
    onlineApiUrl(`/api/rooms/${encodeURIComponent(normalizedRoomId)}/events?clientId=${encodeURIComponent(onlineState.clientId)}`)
  );
  onlineState.eventSource = events;
  events.addEventListener("hello", (event) => {
    const data = JSON.parse(event.data || "{}");
    onlineState.version = data.version || onlineState.version;
    onlineState.playerCount = data.playerCount || onlineState.playerCount;
    onlineState.seats = data.seats || onlineState.seats;
    updateOnlineStatus();
  });
  events.addEventListener("state", (event) => {
    const data = JSON.parse(event.data || "{}");
    if (data.sourceClientId === onlineState.clientId || !data.state) return;
    onlineState.version = data.version || onlineState.version;
    announceRemoteState(data.state);
    onlineState.applyingRemoteState = true;
    applySerializedGameState(data.state);
    renderGame();
    onlineState.applyingRemoteState = false;
    updateOnlineStatus();
  });
  events.addEventListener("seats", (event) => {
    const data = JSON.parse(event.data || "{}");
    onlineState.seats = data.seats || {};
    updateOnlineStatus();
  });
  events.onerror = () => updateOnlineStatus("接続が不安定です");
  updateOnlineStatus();
}

async function createOnlineRoom() {
  await closeOnlineRoom();
  newGame(selectedPlayerCount());
  const result = await postRoomJson("/api/rooms", { playerCount: selectedPlayerCount() });
  onlineState.playerCount = result.playerCount || selectedPlayerCount();
  const input = $("#onlineRoomInput");
  if (input) input.value = result.roomId;
  const seatSelect = $("#onlineSeatSelect");
  if (seatSelect) seatSelect.value = "0";
  await connectOnlineRoom(result.roomId, "0");
}

function textOf(card) {
  return [
    card.id,
    card.name,
    card.effect,
    card.operationEffect,
    card.formationEffect,
    card.rewardEffect,
    card.category,
    card.questType,
    card.dangerType,
    card.target,
    card.automationMode,
    card.automationTiming,
    card.automationTarget,
    card.automationAction,
    card.automationStat,
    card.automationCondition,
    card.automationPriority,
    card.operationAutomationPriority,
    card.adventurerFormationAutomationPriority,
    card.questOperationAutomationPriority,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function automationPriority(card, scope = null) {
  if (!card) return 0;
  if (scope === "operation" || card.cardType === "operation") return Number(card.operationAutomationPriority ?? 0);
  if (scope === "adventurerOperation") return Number(card.adventurerOperationAutomationPriority ?? 0);
  if (scope === "formation") return Number(card.adventurerFormationAutomationPriority ?? 0);
  if (scope === "questOperation" || card.cardType === "quest") return Number(card.questOperationAutomationPriority ?? 0);
  if (card.cardType === "danger") return Number(card.automationPriority ?? 0);
  return Number(card.automationPriority ?? 0);
}

function priorityScopeOrder(item) {
  const type = item?.sourceType || item?.type || item?.card?.cardType || "";
  if (type === "operation") return 0;
  if (type === "formation" || type === "adventurer") return 1;
  if (type === "danger") return 2;
  if (type === "quest") return 3;
  return 4;
}

function sortProcessingItems(items) {
  return [...items].sort((a, b) => {
    const priorityDiff = Number(b.priority ?? 0) - Number(a.priority ?? 0);
    if (priorityDiff) return priorityDiff;
    const orderDiff = Number(a.order ?? 0) - Number(b.order ?? 0);
    if (orderDiff) return orderDiff;
    return priorityScopeOrder(a) - priorityScopeOrder(b);
  });
}

function dangerAutomationKey(danger, timing = "公開時") {
  return `${timing}:${danger?.id || danger?.name || "danger"}`;
}

function dangerAutomationTimingMatches(danger, timing, result = gameState.lastResult) {
  const value = danger?.automationTiming || "公開時";
  if (timing === "公開時") return value.includes("公開時");
  if (timing === "成功時") return value.includes("成功時") && Boolean(result?.success);
  if (timing === "失敗時") return value.includes("失敗時") && !result?.success;
  return value.includes(timing);
}

function applyDangerAutomationQueue(dangers, source, timing = "公開時", result = gameState.lastResult) {
  if (!result) return [];
  const processed = new Set(result.processedDangerAutomationKeys || []);
  const queue = sortProcessingItems(
    (dangers || [])
      .filter((danger) => dangerAutomationTimingMatches(danger, timing, result))
      .filter((danger) => !processed.has(dangerAutomationKey(danger, timing)))
      .map((danger, order) => ({
        sourceType: "danger",
        danger,
        priority: automationPriority(danger),
        order,
      })),
  );
  if (!queue.length) return [];

  const labels = [];
  for (const item of queue) {
    const key = dangerAutomationKey(item.danger, timing);
    processed.add(key);
    result.processedDangerAutomationKeys = [...processed];
    if (gameState.lastResult && gameState.lastResult !== result) {
      gameState.lastResult.processedDangerAutomationKeys = [...processed];
    }
    labels.push(`${item.danger.name}(${item.priority})`);
    applyDangerAutomation(item.danger, source);
    if (gameState.lastResult) {
      gameState.lastResult.processedDangerAutomationKeys = [...processed];
    }
    if (gameState.operationChoice || gameState.dangerInterruption) break;
  }
  if (queue.length > 1) addGameLog(`${source}: ${timing}の危険カード処理順 - ${labels.join(" → ")}`);
  return queue.map((item) => item.danger);
}

const DANGER_INTERRUPTION_ORDER = ["targetChange", "exileAsLeave", "substitute", "nullify"];

const DANGER_INTERRUPTION_LABELS = {
  targetChange: "対象変更",
  exileAsLeave: "除外を離脱に変更",
  substitute: "身代わり",
  nullify: "無効化",
};

function createFormationEffectState(result = gameState.lastResult) {
  const state = { constant: [], singleUse: [] };
  const party = result?.party || [];
  for (const [partyIndex, card] of party.entries()) {
    if (!card?.formationEffect) continue;
    const item = {
      sourceType: "formation",
      card,
      partyIndex,
      priority: automationPriority(card, "formation"),
      effect: card.formationEffect,
      limited: formationEffectLimited(card),
    };
    if (item.limited) state.singleUse.push(item);
    else state.constant.push(item);
  }
  return state;
}

function syncFormationEffectState(result = gameState.lastResult) {
  gameState.formationEffectState = createFormationEffectState(result);
  return gameState.formationEffectState;
}

function dangerEffectKind(danger) {
  const action = danger?.automationAction || "";
  if (action.includes("能力0")) return "nullifyAbility";
  if (action.includes("除外")) return "exile";
  if (action.includes("離脱")) return "leave";
  if (action.includes("複合")) return "mixed";
  return "other";
}

function dangerActionLabel(kind) {
  if (kind === "leave") return "離脱";
  if (kind === "exile") return "除外";
  if (kind === "nullifyAbility") return "能力無効化";
  return "効果";
}

function uniqueDangerTargets(targets, allowSequential = false) {
  if (allowSequential) return targets;
  const seen = new Set();
  return targets.filter((target) => {
    const key = target.handIndex ?? target.card?.id ?? target.partyIndex;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dangerAllowsSequentialTargets(danger) {
  const text = `${danger?.effect || ""} ${danger?.automationCondition || ""}`;
  return text.includes("その後") || text.includes("順に");
}

function partyTargetByIndex(result, partyIndex) {
  const card = result?.party?.[partyIndex];
  if (!card) return null;
  return {
    partyIndex,
    card,
    handIndex: result.partyEntries?.[partyIndex]?.handIndex ?? partyIndex,
  };
}

function resolveDangerTargets(danger, result = gameState.lastResult) {
  const party = result?.party || [];
  const target = danger?.automationTarget || danger?.target || "";
  const targets = [];
  const add = (index) => {
    const item = partyTargetByIndex(result, index);
    if (item) targets.push(item);
  };

  if (target.includes("全パーティ")) {
    party.forEach((_, index) => add(index));
  } else if (target.includes("先頭2枚")) {
    add(0);
    add(1);
  } else if (target.includes("2番+最後尾")) {
    add(1);
    add(party.length - 1);
  } else if (target.includes("最後尾の前")) {
    add(party.length - 2);
  } else if (target.includes("最後尾")) {
    add(party.length - 1);
  } else if (target.includes("4番")) {
    add(3);
  } else if (target.includes("3番")) {
    add(2);
  } else if (target.includes("2番")) {
    add(1);
  } else if (target.includes("知力最高")) {
    const max = Math.max(...party.map((card) => Number(card.intellect || 0)));
    add(party.findIndex((card) => Number(card.intellect || 0) === max));
  } else if (target.includes("技巧最高")) {
    const max = Math.max(...party.map((card) => Number(card.skill || 0)));
    add(party.findIndex((card) => Number(card.skill || 0) === max));
  } else if (target.includes("能力合計最低")) {
    const totals = party.map((card) => Number(card.power || 0) + Number(card.intellect || 0) + Number(card.skill || 0));
    const min = Math.min(...totals);
    totals.forEach((value, index) => {
      if (value === min) add(index);
    });
  } else if (target.includes("知力5以上")) {
    party.forEach((card, index) => {
      if (Number(card.intellect || 0) >= 5) add(index);
    });
  } else if (target.includes("武力2以下")) {
    party.forEach((card, index) => {
      if (Number(card.power || 0) <= 2) add(index);
    });
  } else if (target.includes("知力1以下")) {
    party.forEach((card, index) => {
      if (Number(card.intellect || 0) <= 1) add(index);
    });
  } else if (target.includes("任意")) {
    party.forEach((_, index) => add(index));
  } else {
    add(0);
  }

  return uniqueDangerTargets(targets, dangerAllowsSequentialTargets(danger));
}

function dangerConditionSnapshot(danger, result = gameState.lastResult) {
  const party = result?.party || [];
  return {
    questType: result?.quest?.questType || null,
    partyLength: party.length,
    leaderLeadership: Number(party[0]?.leadership || 0),
    stats: party.map((card) => ({
      id: card.id,
      name: card.name,
      power: Number(card.power || 0),
      intellect: Number(card.intellect || 0),
      skill: Number(card.skill || 0),
      leadership: Number(card.leadership || 0),
    })),
    conditionText: danger?.automationCondition || danger?.effect || "",
  };
}

function dangerConditionApplies(danger, result = gameState.lastResult) {
  const text = `${danger?.automationCondition || ""} ${danger?.effect || ""}`;
  const snapshot = dangerConditionSnapshot(danger, result);
  if (text.includes("戦闘クエスト") && snapshot.questType !== "戦闘") return false;
  if (text.includes("探索クエスト") && snapshot.questType !== "探索") return false;
  if (text.includes("発展クエスト") && snapshot.questType !== "発展") return false;
  if (text.includes("パーティが1人の場合は発動しない") && snapshot.partyLength <= 1) return false;
  if (text.includes("パーティが2人以下の時は発動しない") && snapshot.partyLength <= 2) return false;
  if (text.includes("パーティが3人以下の時は発動しない") && snapshot.partyLength <= 3) return false;
  if (text.includes("パーティが4人以上") && snapshot.partyLength < 4) return false;
  if (text.includes("パーティが3人以上") && snapshot.partyLength < 3) return false;
  if (text.includes("パーティが2人以下") && snapshot.partyLength > 2) return false;
  if (text.includes("リーダーの統率が3以下") && snapshot.leaderLeadership > 3) return false;
  if (text.includes("先頭の統率2以下") && snapshot.leaderLeadership > 2) return false;
  if (text.includes("成功した場合") && !result?.success) return false;
  if (text.includes("失敗した場合") && result?.success) return false;
  return true;
}

function dangerResolutionContext(danger, source = "危険カード", result = gameState.lastResult) {
  const kind = dangerEffectKind(danger);
  const targetText = danger?.automationTarget || danger?.target || "";
  return {
    danger,
    source,
    result,
    kind,
    originalKind: kind,
    targets: resolveDangerTargets(danger, result),
    needsTargetChoice: targetText.includes("任意"),
    conditionSnapshot: dangerConditionSnapshot(danger, result),
    fixedAt: "targetAssigned",
    temporaryStatNullify: kind === "nullifyAbility",
  };
}

function interventionKindForFormation(card, context) {
  const effect = card?.formationEffect || "";
  if (effect.includes("除外") && effect.includes("代わりに離脱")) return "exileAsLeave";
  if (effect.includes("対象を") || effect.includes("対象に変更")) return "targetChange";
  if (effect.includes("代わり")) return "substitute";
  if (effect.includes("無効") || effect.includes("受けない") || effect.includes("離脱しない")) return "nullify";
  return null;
}

function formationEffectRequiresOtherTarget(effect) {
  return effect.includes("ほかの冒険者") || effect.includes("他の冒険者");
}

function formationEffectRejectsMultipleTargets(effect) {
  return effect.includes("複数対象") || effect.includes("複数の対象");
}

function isCelesPartyLeaveExileShieldEffect(effect) {
  return (
    effect.includes("危険カード") &&
    effect.includes("自身が") &&
    effect.includes("パーティ") &&
    effect.includes("離脱・除外を無効")
  );
}

function formationEffectRequiresSelfTarget(effect) {
  return (
    effect.includes("このカードが離脱") ||
    effect.includes("このカードが対象") ||
    effect.includes("このカードが危険カード") ||
    effect.includes("自身が") ||
    effect.includes("自身への") ||
    effect.includes("自分への")
  );
}

function formationEffectRequiresDifferentDestination(effect) {
  return effect.includes("別の冒険者");
}

function formationEffectReplacesSelfWithHandAdventurer(effect) {
  return effect.includes("手札に冒険者") && effect.includes("代わりに参加");
}

function formationEffectRevealsDeckAdventurer(effect) {
  return effect.includes("山札を1枚めくる") && effect.includes("冒険者なら") && effect.includes("クエストに参加");
}

function formationInterventionApplies(item, context) {
  const effect = item.effect || "";
  if (item.interventionKind === "exileAsLeave" && context.kind !== "exile") return false;
  if (context.kind === "leave" && !(effect.includes("離脱") || effect.includes("危険カード") || effect.includes("対象"))) return false;
  if (context.kind === "exile" && !(effect.includes("除外") || effect.includes("危険カード") || effect.includes("対象"))) return false;
  if (context.kind === "nullifyAbility" && !(effect.includes("能力無効") || effect.includes("能力無効化") || effect.includes("危険カード") || effect.includes("対象"))) return false;
  if (formationEffectRejectsMultipleTargets(effect) && context.targets.length !== 1) return false;
  if (formationEffectRequiresSelfTarget(effect) && !context.targets.some((target) => target.partyIndex === item.partyIndex)) return false;
  if (formationEffectRequiresDifferentDestination(effect) && (context.result?.party || []).length <= 1) return false;
  if (formationEffectRequiresOtherTarget(effect) && !context.targets.some((target) => target.partyIndex !== item.partyIndex)) return false;
  if (effect.includes("戦闘クエスト") && context.result?.quest?.questType !== "戦闘") return false;
  if (effect.includes("探索クエスト") && context.result?.quest?.questType !== "探索") return false;
  if (effect.includes("依頼クエスト") && context.result?.quest?.questType !== "依頼") return false;
  if (item.limited && gameState.usedFormationEffects.has(formationUseKey(item.partyIndex))) return false;
  return true;
}

function collectDangerInterventions(context) {
  const state = syncFormationEffectState(context.result);
  const items = [...state.constant, ...state.singleUse];
  return sortProcessingItems(
    items
      .map((item) => ({
        ...item,
        interventionKind: interventionKindForFormation(item.card, context),
      }))
      .filter((item) => item.interventionKind && formationInterventionApplies(item, context)),
  );
}

function stageInterventions(interventions, stage) {
  return interventions.filter((item) => item.interventionKind === stage);
}

function applyDangerKindConversions(context) {
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  if (context.kind === "exile" && modifiers.exileAsLeave) {
    context.kind = "leave";
    context.converted = "除外を離脱に変更";
  } else if (context.kind === "leave" && modifiers.leaveAsExile) {
    context.kind = "exile";
    context.converted = "離脱を除外に変更";
  }
  return context;
}

function dangerContextIncludesLeaveExile(context) {
  if (context.kind === "leave" || context.kind === "exile") return true;
  if (context.kind !== "mixed") return false;
  const effect = context.danger?.effect || "";
  const action = context.danger?.automationAction || "";
  return effect.includes("離脱") || effect.includes("除外") || action.includes("離脱") || action.includes("除外");
}

function celesPartyLeaveExileShield(result) {
  return result?.partyLeaveExileShield || null;
}

function shouldUseDangerResolutionLayer(danger) {
  const action = danger?.automationAction || "";
  const nonPartyAction = ["山札", "市場", "捨て札", "危険山札", "他プレイヤードロー"].some((keyword) => action.includes(keyword));
  if (nonPartyAction) return false;
  return (
    Boolean(gameState.lastResult?.party?.length) &&
    (action.includes("離脱") || action.includes("除外") || action.includes("能力0") || action.includes("複合") || action.includes("自動成功"))
  );
}

function openDangerInterruptionIfNeeded(danger, source) {
  if (!shouldUseDangerResolutionLayer(danger)) return false;
  let context = dangerResolutionContext(danger, source, gameState.lastResult);
  if (!dangerConditionApplies(danger, gameState.lastResult)) {
    addGameLog(`${source}: ${danger.name} は条件時点の隊列を参照した結果、発動条件を満たしません`);
    return true;
  }
  context = applyDangerKindConversions(context);
  if (context.converted) addGameLog(`${source}: ${danger.name} - ${context.converted}`);

  if (celesPartyLeaveExileShield(context.result) && dangerContextIncludesLeaveExile(context)) {
    const appliedLogs = applyDangerResolutionContext(context);
    addGameLog(`${source}: ${danger.name} - ${appliedLogs.join("、") || "離脱・除外なし"}`);
    return true;
  }

  const interventions = collectDangerInterventions(context);
  const firstStage = DANGER_INTERRUPTION_ORDER.find((stage) => stageInterventions(interventions, stage).length > 0);
  if (!firstStage) {
    if (context.needsTargetChoice && context.targets.length > 1) {
      gameState.dangerInterruption = { context, interventions: [], stage: "targetChoice" };
      gameState.operationChoice = {
        kind: "dangerTargetChoice",
        title: "危険カード対象選択",
        summary: `${danger.name} / ${dangerActionLabel(context.kind)}`,
        context,
      };
      addGameLog(`${source}: ${danger.name} の任意対象を選択します`);
      renderGame();
      return true;
    }
    const appliedLogs = applyDangerResolutionContext(context);
    addGameLog(
      `${source}: ${danger.name} の対象固定 - ${context.targets.map((target) => target.card.name).join("、") || "対象なし"} / ${
        context.temporaryStatNullify ? "能力無効化は一時補正" : dangerActionLabel(context.kind)
      }${appliedLogs.length ? `（${appliedLogs.join("、")}）` : ""}`,
    );
    return true;
  }

  gameState.dangerInterruption = { context, interventions, stage: firstStage };
  gameState.operationChoice = {
    kind: "dangerInterruption",
    title: "危険カード割り込み確認",
    summary: `${danger.name} / ${dangerActionLabel(context.kind)}`,
    context,
    interventions,
    stage: firstStage,
  };
  addGameLog(`${source}: ${danger.name} の割り込み確認を開始（対象変更 → 身代わり → 無効化）`);
  renderGame();
  return true;
}

function effectText(card) {
  return card.effect || card.operationEffect || card.formationEffect || card.rewardEffect || card.guildEffect || "";
}

function handOperationText(card) {
  if (!card) return "";
  if (card.cardType === "adventurer") return card.operationEffect || "";
  if (card.cardType === "operation") return card.effect || card.moneyEffect || "";
  if (card.cardType === "quest") return card.rewardEffect || card.moneyEffect || card.effect || "";
  return "";
}

function canUseHandOperation(card) {
  return Boolean(handOperationText(card));
}

function passiveEffectText(card) {
  const text = handOperationText(card);
  return text.includes("手札にある") && text.includes("提示") ? text : "";
}

function canUseHandPassive(card) {
  return Boolean(passiveEffectText(card));
}

const PASSIVE_TIMINGS = {
  interference: "妨害",
  danger: "危険",
  leave: "離脱",
  exile: "除外",
  nullify: "能力無効",
  reveal: "公開要求",
  success: "成功",
  failure: "失敗",
};

function passiveTimingMatches(card, timing) {
  const effect = passiveEffectText(card);
  if (!effect || !timing) return false;
  if (effect.includes("妨害効果") && timing !== "interference") return false;
  if (timing === "interference") return effect.includes("妨害効果") || effect.includes("効果を受けない");
  if (timing === "danger") return effect.includes("危険カード") || effect.includes("危険");
  if (timing === "leave") return effect.includes("離脱") || effect.includes("妨害効果");
  if (timing === "exile") return effect.includes("除外") || effect.includes("妨害効果");
  if (timing === "nullify") return effect.includes("能力無効") || effect.includes("妨害効果");
  if (timing === "reveal") return effect.includes("公開") || effect.includes("妨害効果") || effect.includes("効果を受けない");
  return false;
}

function canPresentHandPassive(card) {
  return canUseHandPassive(card) && passiveTimingMatches(card, gameState.passiveWindow?.timing);
}

function isInterferenceShield(card) {
  const effect = passiveEffectText(card);
  return Boolean(effect && effect.includes("妨害効果") && (effect.includes("無効") || effect.includes("受けない")));
}

function availableInterferenceShields(playerIndex) {
  const player = gameState.players[playerIndex];
  if (!player) return [];
  return player.hand
    .map((card, handIndex) => ({ card, handIndex }))
    .filter(({ card }) => isInterferenceShield(card));
}

function formationTimingMatches(card, timing) {
  const effect = card?.formationEffect || "";
  if (!effect || !timing) return false;
  if (timing === "danger") return effect.includes("危険カード") || effect.includes("危険") || effect.includes("災厄");
  if (timing === "leave") return effect.includes("離脱");
  if (timing === "exile") return effect.includes("除外");
  if (timing === "nullify") return effect.includes("能力無効");
  if (timing === "success") return effect.includes("成功") || effect.includes("クリア");
  if (timing === "failure") return effect.includes("失敗");
  if (timing === "reveal") return effect.includes("公開");
  return false;
}

function formationPositionMatches(card, partyIndex, partyLength) {
  const keyword = card?.formationKeyword || "";
  const condition = card?.formationCondition || "";
  const text = `${keyword} ${condition}`;
  if (text.includes("先頭")) return partyIndex === 0;
  if (text.includes("最後尾") || text.includes("殿")) return partyIndex === partyLength - 1;
  if (text.includes("隊列内")) return partyIndex >= 0 && partyIndex < partyLength;
  return partyIndex >= 0 && partyIndex < partyLength;
}

function formationUseKey(partyIndex) {
  return `${gameState.lastResult?.quest?.id || "quest"}:${partyIndex}`;
}

function formationEffectLimited(card) {
  const effect = card?.formationEffect || "";
  return effect.includes("1回") || effect.includes("1枚だけ") || effect.includes("クエスト中");
}

function formationEffectReturnsHiddenFailureQuest(effect) {
  return (
    effect.includes("クエスト失敗時") &&
    effect.includes("公開せず") &&
    effect.includes("未公開クエスト山札の一番下")
  );
}

function canUseHiddenFailureQuestReturnEffect() {
  const result = gameState.lastResult;
  return Boolean(
    result &&
      gameState.passiveWindow?.timing === "failure" &&
      result.questSource === "hidden" &&
      result.pendingHiddenFailurePublication &&
      !result.hiddenFailureQuestResolved,
  );
}

function canUseFormationEffect(card, partyIndex, partyLength) {
  const effect = card?.formationEffect || "";
  if (formationEffectReturnsHiddenFailureQuest(effect) && !canUseHiddenFailureQuestReturnEffect()) return false;
  return (
    Boolean(effect) &&
    formationTimingMatches(card, gameState.passiveWindow?.timing) &&
    formationPositionMatches(card, partyIndex, partyLength) &&
    (!formationEffectLimited(card) || !gameState.usedFormationEffects.has(formationUseKey(partyIndex)))
  );
}

function formationEffectChecksDangerDeckTop(effect) {
  return effect.includes("危険カードを引く前に") && effect.includes("山札の一番上か下");
}

function formationEffectCanRerollRevealedDanger(effect) {
  return effect.includes("危険カードを引いた") && effect.includes("効果") && effect.includes("引き直");
}

function formationEffectReducesHiddenQuestDanger(effect) {
  return effect.includes("未公開クエストに挑む時") && effect.includes("危険カードを引く枚数を2枚減ら");
}

function questDangerReductionAmount(effect, result = gameState.lastResult) {
  if (!effect) return 0;
  if (formationEffectReducesHiddenQuestDanger(effect)) return result?.questSource === "hidden" ? 2 : 0;
  if (effect.includes("クエストで引く危険カードを1枚減らす")) return 1;
  return 0;
}

function questDangerReductionFormations(result = gameState.lastResult) {
  if (!result) return [];
  const party = result.party || [];
  const items = [];
  for (const [partyIndex, card] of party.entries()) {
    const effect = card?.formationEffect || "";
    const amount = questDangerReductionAmount(effect, result);
    if (amount <= 0) continue;
    if (!formationPositionMatches(card, partyIndex, party.length)) continue;
    items.push({ card, partyIndex, effect, amount });
  }
  return items;
}

function applyQuestDangerReductionFormations(result = gameState.lastResult) {
  if (!result) return false;
  const applied = new Set((result.dangerCountReductionApplied || []).map((item) => item.sourceCardId));
  const items = questDangerReductionFormations(result).filter((item) => !applied.has(item.card.id));
  if (!items.length) return false;
  result.dangerCountReductionApplied = result.dangerCountReductionApplied || [];
  for (const item of items) {
    result.dangerCountReductionApplied.push({
      sourceCardId: item.card.id,
      sourceName: item.card.name,
      amount: item.amount,
    });
    result.dangerCountAdjustment = Number(result.dangerCountAdjustment || 0) - item.amount;
    addGameLog(`${currentPlayer().name}: ${item.card.name} の隊列効果 - 危険カード枚数-${item.amount}`);
  }
  return true;
}

function hiddenQuestDangerReductionFormation(result = gameState.lastResult) {
  return questDangerReductionFormations(result).find((item) => formationEffectReducesHiddenQuestDanger(item.effect)) || null;
}

function applyHiddenQuestDangerReductionFormation(result = gameState.lastResult) {
  return applyQuestDangerReductionFormations(result);
}

function preDangerDeckPlacementFormation(result = gameState.lastResult) {
  const party = result?.party || [];
  if (!party.length || !gameState.dangerDeck.length) return null;
  const partyIndex = party.length - 1;
  const card = party[partyIndex];
  const effect = card?.formationEffect || "";
  if (!formationEffectChecksDangerDeckTop(effect)) return null;
  if (!formationPositionMatches(card, partyIndex, party.length)) return null;
  if (formationEffectLimited(card) && gameState.usedFormationEffects.has(formationUseKey(partyIndex))) return null;
  return { card, partyIndex, effect };
}

function openPreDangerDeckPlacementFormation() {
  const item = preDangerDeckPlacementFormation();
  if (!item) return false;
  gameState.operationChoice = {
    kind: "dangerDeckTopPlacement",
    title: `${item.card.name}: 危険山札確認`,
    summary: item.effect,
    sourceType: "formation",
    sourceCard: item.card,
    sourceName: item.card.name,
    partyIndex: item.partyIndex,
    formationUseKey: formationUseKey(item.partyIndex),
    continueAfter: "drawDangerForQuest",
  };
  addGameLog(`${currentPlayer().name}: ${item.card.name} の隊列効果で危険カード山札の一番上を確認`);
  renderGame();
  return true;
}

function dangerRerollFormation(result = gameState.lastResult) {
  const party = result?.party || [];
  for (const [partyIndex, card] of party.entries()) {
    const effect = card?.formationEffect || "";
    if (!formationEffectCanRerollRevealedDanger(effect)) continue;
    if (!formationPositionMatches(card, partyIndex, party.length)) continue;
    if (formationEffectLimited(card) && gameState.usedFormationEffects.has(formationUseKey(partyIndex))) continue;
    return { card, partyIndex, effect };
  }
  return null;
}

function openPassiveWindow(timing, source = "") {
  gameState.passiveWindow = { timing, source };
  addGameLog(`受動効果タイミング: ${PASSIVE_TIMINGS[timing] || timing}${source ? `（${source}）` : ""}`);
}

function publishPendingHiddenFailureQuest() {
  const result = gameState.lastResult;
  if (!result?.pendingHiddenFailurePublication || result.hiddenFailureQuestResolved) return false;
  const quest = result.quest;
  if (quest && !gameState.publicQuests.includes(quest)) {
    gameState.publicQuests.push(quest);
    const playerName = gameState.players[result.playerIndex ?? gameState.active]?.name || currentPlayer().name;
    addGameLog(`${playerName}: 失敗した未公開クエスト「${quest.name}」を公開クエストに追加`);
  }
  result.pendingHiddenFailurePublication = false;
  result.hiddenFailureQuestResolved = true;
  return true;
}

function closePassiveWindow() {
  publishPendingHiddenFailureQuest();
  gameState.passiveWindow = null;
}

function isCalamityRevealed() {
  return gameState.players.some((player) => player.guild?.id === "GLD-010" && player.guildRevealed);
}

function questDangerCount(quest, result = gameState.lastResult) {
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  const battleExploreDelta =
    ["戦闘", "探索"].includes(quest?.questType) ? Number(modifiers.battleExploreDangerCountDelta || 0) : 0;
  const expeditionDelta = quest?.id && modifiers.expeditionQuestId === quest.id ? -1 : 0;
  const resultDelta = result?.quest === quest ? Number(result.dangerCountAdjustment || 0) : 0;
  return Math.max(
    0,
    Number(quest?.dangerCount || 0) +
      (isCalamityRevealed() ? 1 : 0) +
      Number(modifiers.dangerCountDelta || 0) +
      battleExploreDelta +
      expeditionDelta +
      resultDelta,
  );
}

function checkQuestDeckEndTrigger(reason = "未公開クエスト山札がなくなった") {
  if (gameState.endgame || gameState.gameEnded || gameState.questDeck.length > 0) return;
  const triggerPlayer = gameState.active;
  gameState.endgame = {
    triggerPlayer,
    remainingTurns: gameState.players.length,
    skipCurrentEnd: true,
  };
  addGameLog(`${reason}。終了トリガー発動: ${gameState.players[triggerPlayer]?.name || "現在のプレイヤー"}が最後のターンを行います`);
}

function drawQuestDeck(reason) {
  const quest = draw(gameState.questDeck);
  if (quest) checkQuestDeckEndTrigger(reason);
  return quest;
}

function appendEffectBlock(container, label, text) {
  const block = document.createElement("section");
  block.className = "effectBlock";
  const title = document.createElement("h3");
  const body = document.createElement("p");
  title.textContent = label;
  body.textContent = text || "なし";
  block.append(title, body);
  container.append(block);
}

function renderCardEffects(node, card) {
  const effect = node.querySelector(".effect");
  if (card.cardType !== "adventurer") {
    effect.textContent = effectText(card);
    return;
  }

  effect.classList.add("effectBlocks");
  effect.textContent = "";
  appendEffectBlock(effect, "隊列効果", card.formationEffect);
  appendEffectBlock(effect, "運営効果", card.operationEffect);
}

function openCardDetail(card, options = {}) {
  const modal = $("#cardDetailModal");
  const title = $("#cardDetailTitle");
  const body = $("#cardDetailBody");
  if (!modal || !title || !body) return;
  markCardJustSelected(card);

  title.textContent = card.name || "カード詳細";
  const meta = metaEntries(card)
    .map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value ?? "-")}</dd>`)
    .join("");
  const effects =
    card.cardType === "adventurer"
      ? `
        <section class="detailEffectBlock"><h3>隊列効果</h3><p>${escapeHtml(card.formationEffect || "なし")}</p></section>
        <section class="detailEffectBlock"><h3>運営効果</h3><p>${escapeHtml(card.operationEffect || "なし")}</p></section>
      `
      : `<section class="detailEffectBlock"><h3>効果</h3><p>${escapeHtml(effectText(card) || "なし")}</p></section>`;
  const marketIndex = options.marketIndex;
  const marketCard = marketIndex != null ? gameState.market[marketIndex] : null;
  const marketCost = marketCard ? marketPurchaseCost(marketIndex, gameState.active) : Number(card.cost || 0);
  const marketBaseCost = Number(marketCard?.cost || card.cost || 0);
  const canBuyMarketCard = Boolean(marketCard) && !gameState.gameEnded && currentPlayer().money >= marketCost && canChooseTurnAction("buy");
  const publicQuestIndex = options.publicQuestIndex;
  const publicQuestCard = publicQuestIndex != null ? gameState.publicQuests[publicQuestIndex] : null;
  const canChallengePublicQuest = Boolean(publicQuestCard) && !gameState.gameEnded && canChooseTurnAction("quest");
  const marketActions = marketCard
    ? `
      <div class="detailActions">
        <button type="button" id="detailMarketBuyButton" ${canBuyMarketCard ? "" : "disabled"}>${marketCost}金で購入${
          marketCost < marketBaseCost ? "（予約割引）" : ""
        }</button>
      </div>
    `
    : "";
  const questActions = publicQuestCard
    ? `
      <div class="detailActions">
        <button type="button" id="detailQuestChallengeButton" ${canChallengePublicQuest ? "" : "disabled"}>このクエストに挑戦</button>
      </div>
    `
    : "";
  const detailArtPath = cardArtPath(card);
  const detailArt = detailArtPath
    ? `
      <figure class="detailArt">
        <img src="${escapeHtml(detailArtPath)}" alt="${escapeHtml(card.name || "カード")} イラスト" loading="lazy">
      </figure>
    `
    : "";

  body.innerHTML = `
    ${detailArt}
    <div class="detailHeaderLine">
      <span>${escapeHtml(TYPE_LABELS[card.cardType] || card.cardType || "-")}</span>
      <span>${escapeHtml(card.rank || card.questType || card.dangerType || "-")}</span>
      <span>${escapeHtml(card.id || "-")}</span>
    </div>
    <dl class="detailMeta">${meta}</dl>
    <div class="detailEffects">${effects}</div>
    ${marketActions}
    ${questActions}
    ${card.flavorText ? `<p class="detailFlavor">${escapeHtml(card.flavorText)}</p>` : ""}
    ${card.notes ? `<p class="detailNotes">${escapeHtml(card.notes)}</p>` : ""}
  `;
  $("#detailMarketBuyButton")?.addEventListener("click", () => {
    closeCardDetail();
    buyMarket(marketIndex);
  });
  $("#detailQuestChallengeButton")?.addEventListener("click", () => {
    closeCardDetail();
    challengeQuest(publicQuestCard, "public", publicQuestIndex);
  });
  modal.classList.remove("hidden");
}

function closeCardDetail() {
  $("#cardDetailModal")?.classList.add("hidden");
}

function openMarketAssist() {
  gameState.marketAssistOpen = true;
  renderMarketAssistModal();
}

function closeMarketAssist() {
  gameState.marketAssistOpen = false;
  renderMarketAssistModal();
}

function openHandAssist() {
  gameState.handAssistOpen = true;
  renderHandAssistModal();
}

function closeHandAssist() {
  gameState.handAssistOpen = false;
  renderHandAssistModal();
}

function closeOperationChoice() {
  gameState.operationChoice = null;
  renderOperationChoiceModal();
}

function metaEntries(card) {
  if (card.cardType === "adventurer") {
    return [
      ["コスト", card.cost],
      ["能力", `武力${card.power} / 知力${card.intellect} / 技巧${card.skill}`],
      ["統率", card.leadership],
      ["隊列", [card.formationKeyword, card.formationCondition].filter(Boolean).join(" / ") || "-"],
      ["運営優先度", automationPriority(card, "adventurerOperation")],
      ["隊列優先度", automationPriority(card, "formation")],
    ];
  }
  if (card.cardType === "operation") {
    return [
      ["コスト", card.cost],
      ["属性", card.category || "-"],
      ["処理優先度", automationPriority(card, "operation")],
    ];
  }
  if (card.cardType === "quest") {
    return [
      ["分類", card.questType],
      ["VP", card.vp],
      ["要求", card.requirementText],
      ["危険", card.dangerCount],
      ["運営優先度", automationPriority(card, "questOperation")],
    ];
  }
  if (card.cardType === "danger") {
    return [
      ["タイプ", card.dangerType],
      ["対象", card.target],
      ["危険度", card.dangerLevel ?? "-"],
      ["処理", card.automationMode || "-"],
      ["タイミング", card.automationTiming || "-"],
      ["対象指定", card.automationTarget || "-"],
      ["主処理", card.automationAction || "-"],
      ["補正能力", card.automationStat || "-"],
      ["回数", card.automationRepeat || "-"],
      ["条件", card.automationCondition || "-"],
      ["処理優先度", automationPriority(card)],
    ];
  }
  return [
    ["公開", card.visibility || "-"],
    ["カテゴリ", card.effectCategory || "-"],
  ];
}

function boardMetaEntries(card, mode = "board") {
  if (card.cardType === "adventurer") {
    return [
      ["能力", `${card.power ?? 0}/${card.intellect ?? 0}/${card.skill ?? 0}`],
      ["隊列", card.formationKeyword || "-"],
      ["運営", card.operationSummary || card.category || "-"],
    ];
  }
  if (card.cardType === "operation") {
    return [
      ["コスト", card.cost],
      ["属性", card.category || "-"],
    ];
  }
  if (card.cardType === "quest") {
    if (mode === "hand") {
      return [
        ["分類", card.questType],
        ["VP", card.vp],
        ["運営", compactOperationText(card.rewardEffect || card.moneyEffect || card.effect || "なし")],
      ];
    }
    return [
      ["要求", compactQuestRequirement(card.requirementText)],
      ["VP", card.vp],
    ];
  }
  return metaEntries(card).slice(0, 3);
}

function compactQuestRequirement(requirementText = "") {
  const labels = ["武力", "知力", "技巧"];
  const values = labels.map((label) => {
    const match = String(requirementText).match(new RegExp(`${label}\\s*(\\d+)以上`));
    return match ? `${match[1]}以上` : "-";
  });
  return values.join("/");
}

function compactOperationText(text = "") {
  const value = String(text || "なし").replace(/。/g, " ").trim();
  if (!value) return "なし";
  return value.length > 24 ? `${value.slice(0, 24)}...` : value;
}

function leadershipMark(value) {
  const marks = {
    0: "⓪",
    1: "①",
    2: "②",
    3: "③",
    4: "④",
    5: "⑤",
    6: "⑥",
    7: "⑦",
    8: "⑧",
    9: "⑨",
  };
  return marks[value] || `(${value})`;
}

function scoringCards(player) {
  return [...player.deck, ...player.hand, ...player.discard];
}

function playerScore(player, playerIndex = gameState.players.indexOf(player)) {
  const cards = scoringCards(player);
  const quests = cards.filter((card) => card.cardType === "quest");
  const adventurers = cards.filter((card) => card.cardType === "adventurer");
  const operations = cards.filter((card) => card.cardType === "operation");
  const guildId = player.guild?.id;
  let questVp = 0;

  for (const quest of quests) {
    let value = Number(quest.vp || 0);
    if (guildId === "GLD-006") {
      value = ["戦闘", "探索"].includes(quest.questType) ? 0 : value + 2;
    }
    if (guildId === "GLD-008" && quest.questType === "戦闘") value += 2;
    if (guildId === "GLD-009" && ["発展", "探索"].includes(quest.questType)) value += 2;
    questVp += value;
  }

  const allExiledAdventurers = gameState.players
    .flatMap((p) => p.exile)
    .filter((card) => card.cardType === "adventurer");
  const questCounts = gameState.players.map((p) => scoringCards(p).filter((card) => card.cardType === "quest").length);
  const minQuestCount = Math.min(...questCounts);

  let guildVp = 0;
  if (guildId === "GLD-001") guildVp += Math.floor(adventurers.length / 5) * 5;
  if (guildId === "GLD-002" && quests.some((quest) => Number(quest.vp || 0) >= 5)) guildVp += quests.length * 2;
  if (guildId === "GLD-003" && quests.length >= 3) guildVp += operations.length;
  if (guildId === "GLD-004") guildVp += Math.floor(allExiledAdventurers.length / gameState.players.length) - quests.length;
  if (guildId === "GLD-005" && adventurers.length <= 5) {
    guildVp += quests.filter((quest) => quest.questType !== "依頼").length * 3;
  }
  if (guildId === "GLD-007") {
    const battleExplore = quests.filter((quest) => ["戦闘", "探索"].includes(quest.questType)).length;
    if (battleExplore >= 4) guildVp += 8;
    guildVp += adventurers.filter((card) => Number(card.power || 0) >= 5).length;
  }
  if (guildId === "GLD-008" && questCounts[playerIndex] === minQuestCount) guildVp += 8;
  if (guildId === "GLD-009") guildVp += adventurers.filter((card) => Number(card.intellect || 0) >= 4).length * 2;
  if (guildId === "GLD-011") {
    guildVp += quests.filter((quest) => quest.questType === "探索").length;
    guildVp += adventurers.filter((card) => Number(card.skill || 0) >= 4).length;
    guildVp += player.exile.filter((card) => card.cardType === "adventurer").length;
  }

  return {
    total: questVp + guildVp,
    questVp,
    guildVp,
    questCount: quests.length,
    adventurerCount: adventurers.length,
    operationCount: operations.length,
  };
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function markCardJustSelected(card) {
  if (!card?.id) return;
  gameState.lastSelectedCardId = card.id;
  const nodes = document.querySelectorAll(`.cardItem[data-id="${CSS.escape(card.id)}"]`);
  nodes.forEach((node) => node.classList.add("selected", "just-selected"));
  window.setTimeout(() => {
    nodes.forEach((node) => node.classList.remove("selected", "just-selected"));
    if (gameState.lastSelectedCardId !== card.id) return;
    gameState.lastSelectedCardId = null;
  }, 400);
}

function dangerToneClass(card) {
  const text = `${card?.name || ""} ${card?.dangerType || ""} ${card?.effect || ""}`;
  return /幸運|加護|星明|護符|息吹/.test(text) ? "lucky" : "debuff";
}

function showDangerFlip(danger) {
  if (!danger) return;
  const existing = document.querySelector(".dangerFlipOverlay");
  existing?.remove();
  const overlay = document.createElement("div");
  overlay.className = "dangerFlipOverlay";
  overlay.innerHTML = `
    <div class="dangerFlipWrapper ${dangerToneClass(danger)}">
      <div class="dangerFlipHalo"></div>
      <div class="dangerFlipTitle">Quest Challenge</div>
      <div class="dangerFlipCard">
        <div class="dangerFlipFace dangerFlipBack">
          <span>危険</span>
          <small>カード公開</small>
        </div>
        <div class="dangerFlipFace dangerFlipFront">
          ${cardArtPath(danger) ? `<img src="${escapeHtml(cardArtPath(danger))}" alt="">` : ""}
          <strong>${escapeHtml(danger.name || "危険カード")}</strong>
          <span>${escapeHtml(danger.dangerType || danger.rank || "")}</span>
        </div>
      </div>
    </div>
  `;
  document.body.append(overlay);
  window.setTimeout(() => overlay.querySelector(".dangerFlipWrapper")?.classList.add("flipped"), 300);
  window.setTimeout(() => overlay.remove(), 1800);
}

function queueCardPresentation(card, action = "獲得", playerName = currentPlayer()?.name || "") {
  if (!card) return;
  const event = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: "cardPresentation",
    action,
    playerName,
    card,
    createdAt: Date.now(),
  };
  gameState.presentationEvents = [event, ...(gameState.presentationEvents || [])].slice(0, 12);
}

function queueGameStartPresentation() {
  const event = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: "gameStartPresentation",
    createdAt: Date.now(),
  };
  gameState.presentationEvents = [event, ...(gameState.presentationEvents || [])].slice(0, 12);
}

function queueQuestChallengePresentation(quest, source = "public", playerName = currentPlayer()?.name || "") {
  if (!quest) return;
  const event = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: "questChallengePresentation",
    source,
    playerName,
    quest,
    createdAt: Date.now(),
  };
  gameState.presentationEvents = [event, ...(gameState.presentationEvents || [])].slice(0, 12);
}

function showCardPresentation(event) {
  const card = event?.card;
  if (!card) return;
  const existing = document.querySelector(".cardPresentationOverlay");
  existing?.remove();
  const action = event.action || "獲得";
  const playerName = event.playerName || "プレイヤー";
  const typeLabel = TYPE_LABELS[card.cardType] || card.cardType || "カード";
  const overlay = document.createElement("div");
  overlay.className = `cardPresentationOverlay ${card.cardType || "card"}`;
  overlay.innerHTML = `
    <div class="cardPresentationWrap">
      <div class="cardPresentationBurst"></div>
      <div class="cardPresentationTitle">${escapeHtml(playerName)} ${escapeHtml(action)}</div>
      <div class="cardPresentationCard">
        <div class="cardPresentationBack">${escapeHtml(typeLabel)}</div>
        <div class="cardPresentationFront">
          ${cardArtPath(card) ? `<img src="${escapeHtml(cardArtPath(card))}" alt="">` : ""}
          <span>${escapeHtml(typeLabel)}</span>
          <strong>${escapeHtml(card.name || "カード")}</strong>
          <small>${escapeHtml([card.rank, card.cost != null ? `${card.cost}金` : ""].filter(Boolean).join(" / "))}</small>
        </div>
      </div>
    </div>
  `;
  document.body.append(overlay);
  window.setTimeout(() => overlay.querySelector(".cardPresentationWrap")?.classList.add("revealed"), 120);
  window.setTimeout(() => overlay.classList.add("vanishing"), 1350);
  window.setTimeout(() => overlay.remove(), 1850);
}

function showQuestChallengePresentation(event) {
  const quest = event?.quest;
  if (!quest) return;
  const existing = document.querySelector(".questChallengeOverlay");
  existing?.remove();
  const playerName = event.playerName || "プレイヤー";
  const sourceLabel = event.source === "hidden" ? "未公開クエスト" : "公開クエスト";
  const overlay = document.createElement("div");
  overlay.className = "questChallengeOverlay";
  overlay.innerHTML = `
    <div class="questChallengePanel">
      <div class="questChallengeAura"></div>
      <div class="questChallengeArt ${cardArtPath(quest) ? "" : "missing"}">
        ${cardArtPath(quest) ? `<img src="${escapeHtml(cardArtPath(quest))}" alt="">` : `<span>クエスト</span>`}
      </div>
      <div class="questChallengeText">
        <span>${escapeHtml(playerName)} が挑戦</span>
        <strong>${escapeHtml(quest.name || "クエスト")}</strong>
        <small>${escapeHtml([sourceLabel, quest.questType, quest.requirementText, quest.vp != null ? `VP ${quest.vp}` : ""].filter(Boolean).join(" / "))}</small>
      </div>
      <div class="questChallengeSeal">挑戦開始</div>
    </div>
  `;
  document.body.append(overlay);
  window.setTimeout(() => overlay.classList.add("shown"), 80);
  window.setTimeout(() => overlay.classList.add("closing"), 1650);
  window.setTimeout(() => overlay.remove(), 2100);
}

function gameStartCardThumb(card) {
  if (!card) return "";
  return `
    <div class="gameStartCardThumb ${cardArtPath(card) ? "" : "noArt"}">
      ${cardArtPath(card) ? `<img src="${escapeHtml(cardArtPath(card))}" alt="">` : ""}
      <span>${escapeHtml(TYPE_LABELS[card.cardType] || card.cardType || "カード")}</span>
      <strong>${escapeHtml(card.name || "カード")}</strong>
    </div>
  `;
}

function showGameStartPresentation() {
  const existing = document.querySelector(".gameStartOverlay");
  existing?.remove();
  const player = localPlayer();
  const overlay = document.createElement("div");
  overlay.className = "gameStartOverlay";
  overlay.innerHTML = `
    <div class="gameStartPanel">
      <div class="gameStartTitle">
        <span>Game Start</span>
        <strong>${escapeHtml(player?.name || currentPlayer()?.name || "プレイヤー")} の準備</strong>
      </div>
      <section>
        <h3>公開クエスト</h3>
        <div class="gameStartCardStrip">${gameState.publicQuests.slice(0, 3).map(gameStartCardThumb).join("")}</div>
      </section>
      <section>
        <h3>市場</h3>
        <div class="gameStartCardStrip">${gameState.market.slice(0, 6).map(gameStartCardThumb).join("")}</div>
      </section>
      <section>
        <h3>手札</h3>
        <div class="gameStartCardStrip hand">${(player?.hand || []).slice(0, 5).map(gameStartCardThumb).join("")}</div>
      </section>
    </div>
  `;
  document.body.append(overlay);
  window.setTimeout(() => overlay.classList.add("shown"), 80);
  window.setTimeout(() => overlay.classList.add("closing"), 2300);
  window.setTimeout(() => overlay.remove(), 2850);
}

function processPresentationEvents() {
  const events = Array.isArray(gameState.presentationEvents) ? gameState.presentationEvents : [];
  const freshEvents = events
    .filter((event) => event?.id && !shownPresentationEvents.has(event.id))
    .filter((event) => !event.createdAt || Date.now() - Number(event.createdAt) < 12000)
    .reverse();
  for (const event of freshEvents) {
    shownPresentationEvents.add(event.id);
    if (event.type === "cardPresentation") showCardPresentation(event);
    if (event.type === "gameStartPresentation") showGameStartPresentation();
    if (event.type === "questChallengePresentation") showQuestChallengePresentation(event);
  }
  while (shownPresentationEvents.size > 80) {
    shownPresentationEvents.delete(shownPresentationEvents.values().next().value);
  }
}

function triggerResultEffect(success) {
  const existing = document.querySelector(".questResultFx");
  existing?.remove();
  const fx = document.createElement("div");
  fx.className = `questResultFx ${success ? "success" : "failure"}`;
  fx.innerHTML = `<div class="questResultBanner">${success ? "成功" : "失敗"}</div>`;
  document.body.append(fx);
  document.body.classList.add(success ? "questSuccessFlash" : "questFailureFlash");
  window.setTimeout(() => {
    fx.remove();
    document.body.classList.remove("questSuccessFlash", "questFailureFlash");
  }, 1100);
}

async function animateAdventurerRemoval(card, mode = "retreat") {
  if (!card?.id) return;
  const node = document.querySelector(`.cardItem[data-id="${CSS.escape(card.id)}"]`);
  if (!node) return;
  node.classList.add(mode === "perish" ? "perishAnimation" : "retreatAnimation");
  await sleep(mode === "perish" ? 700 : 300);
}

function countUp(element, from, to, duration = 500) {
  if (!element) return Promise.resolve();
  const start = performance.now();
  return new Promise((resolve) => {
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = String(Math.round(from + (to - from) * eased));
      if (progress < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

function triggerWinnerEffect() {
  document.body.classList.add("winnerEffectActive");
  window.setTimeout(() => document.body.classList.remove("winnerEffectActive"), 1800);
}

function showGuildFlip(guild) {
  if (!guild) return;
  const existing = document.querySelector(".guildFlipOverlay");
  existing?.remove();
  const overlay = document.createElement("div");
  overlay.className = "guildFlipOverlay";
  overlay.innerHTML = `
    <div class="guildFlipWrapper">
      <div class="guildFlipCard">
        <div class="guildFlipFace guildFlipBack">Guild</div>
        <div class="guildFlipFace guildFlipFront">
          ${cardArtPath(guild) ? `<img src="${escapeHtml(cardArtPath(guild))}" alt="">` : ""}
          <strong>${escapeHtml(guild.name || "ギルドカード")}</strong>
          <span>${escapeHtml(guild.effect || guild.victoryCondition || "")}</span>
        </div>
      </div>
    </div>
  `;
  document.body.append(overlay);
  window.setTimeout(() => overlay.querySelector(".guildFlipWrapper")?.classList.add("flipped"), 1000);
  window.setTimeout(() => overlay.remove(), 2800);
}

async function showFinalScore() {
  if (!gameState.gameEnded || gameState.finalScoreShown) return;
  gameState.finalScoreShown = true;
  const scores = gameState.players.map((player, index) => ({ player, score: playerScore(player, index) }));
  const top = Math.max(...scores.map((item) => item.score.total));
  const overlay = document.createElement("div");
  overlay.className = "finalScoreOverlay";
  overlay.innerHTML = `
    <div class="finalScorePanel">
      <h2>最終精算</h2>
      <div class="finalScoreRows">
        ${scores
          .map(
            ({ player, score }, index) => `
              <div class="finalScoreRow ${score.total === top ? "winner" : ""}" data-score-index="${index}">
                <strong>${escapeHtml(player.name)}</strong>
                <span>Quest <b data-count="quest">${score.questVp}</b></span>
                <span>Guild <b data-count="guild">${score.guildVp}</b></span>
                <span>Total <b data-count="total">${score.total}</b></span>
              </div>
            `,
          )
          .join("")}
      </div>
      <button type="button" id="closeFinalScoreButton">閉じる</button>
    </div>
  `;
  document.body.append(overlay);
  for (const row of overlay.querySelectorAll(".finalScoreRow")) {
    const score = scores[Number(row.dataset.scoreIndex)].score;
    const quest = row.querySelector('[data-count="quest"]');
    const guild = row.querySelector('[data-count="guild"]');
    const total = row.querySelector('[data-count="total"]');
    quest.textContent = "0";
    guild.textContent = "0";
    total.textContent = "0";
    await countUp(quest, 0, score.questVp, 400);
    await countUp(guild, 0, score.guildVp, 400);
    await countUp(total, 0, score.total, 550);
  }
  triggerWinnerEffect();
  overlay.querySelector("#closeFinalScoreButton")?.addEventListener("click", () => overlay.remove());
}

function createCardNode(card, options = {}) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.id = card.id;
  const cardType = String(card.cardType || "unknown");
  node.dataset.cardType = cardType;
  node.dataset.rank = card.rank || card.questType || card.dangerType || "";
  node.classList.add(`cardType-${cardType.replace(/[^a-z0-9_-]/gi, "") || "unknown"}`);
  if (gameState.lastSelectedCardId === card.id) node.classList.add("selected", "just-selected");
  node.querySelector(".typeBadge").textContent = TYPE_LABELS[card.cardType] || card.cardType;
  const rank = node.querySelector(".rankBadge");
  rank.textContent = card.rank || card.questType || card.dangerType || "";
  rank.style.background = RANK_COLORS[card.rank] || "#475569";
  const title = node.querySelector("h2");
  title.textContent = card.name;
  node.querySelector(".cardId").textContent = card.id;
  const meta = node.querySelector(".meta");
  const entries = options.marketCard ? [] : options.boardCompact ? boardMetaEntries(card, options.boardMetaMode) : metaEntries(card);
  for (const [key, value] of entries) {
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = key;
    dd.textContent = value ?? "-";
    meta.append(dt, dd);
  }
  if (options.boardArt) {
    const artFrame = createBoardArtFrame(card, options.boardArt);
    node.insertBefore(artFrame, meta);
  }
  if (options.marketCard) {
    node.classList.add("marketBoardCard");
    const displayPlayerIndex = localPlayerIndex();
    const effectiveCost = marketPurchaseCost(options.marketIndex, displayPlayerIndex);
    const affordable = effectiveCost <= Number(localPlayer()?.money || 0);
    node.classList.add(affordable ? "affordable" : "unaffordable");
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", `${card.name} の市場操作を開く`);
    const cardTop = node.querySelector(".cardTop");
    const refreshCheck = document.createElement("input");
    refreshCheck.type = "checkbox";
    refreshCheck.className = "marketRefreshCheck";
    refreshCheck.dataset.index = options.marketIndex;
    refreshCheck.title = "購入アクションの市場1枚更新で選択";
    refreshCheck.disabled = currentReservationPlayerIndex() != null || gameState.gameEnded || gameState.marketRefreshUsed || !canChooseTurnAction("buy");
    refreshCheck.addEventListener("click", (event) => event.stopPropagation());
    refreshCheck.addEventListener("keydown", (event) => event.stopPropagation());
    cardTop?.append(refreshCheck);

    const costBadge = document.createElement("span");
    costBadge.className = "marketCostBadge";
    costBadge.textContent = effectiveCost;
    costBadge.title = effectiveCost < Number(card.cost || 0) ? `予約割引 ${Number(card.cost || 0)}→${effectiveCost}` : `コスト ${Number(card.cost || 0)}`;
    node.append(costBadge);

    const inlineMeta = document.createElement("p");
    inlineMeta.className = "marketInlineMeta";
    inlineMeta.textContent = marketInlineText(card);
    node.insertBefore(inlineMeta, meta);
  }
  if (options.questCard || options.handCard) {
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", `${card.name} の詳細を開く`);
  }
  if (options.questCard) {
    node.classList.add("questBoardCard");
  }
  if (options.handCard) {
    node.classList.add("handMiniCard");
  }
  renderCardEffects(node, card);
  if (options.compact) node.classList.add("compactCard");
  if (options.boardCompact) node.classList.add("boardCard");
  if (options.boardCompact && !options.marketCard && !options.questCard && !options.handCard) {
    const detail = document.createElement("button");
    detail.type = "button";
    detail.className = "cardDetailButton";
    detail.textContent = "詳細";
    detail.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openCardDetail(card);
    });
    node.append(detail);
  }
  return node;
}

function marketInlineText(card) {
  if (card.cardType === "adventurer") {
    return `能力 ${card.power ?? 0}/${card.intellect ?? 0}/${card.skill ?? 0} / 隊列 ${card.formationKeyword || "-"} / 運営 ${card.category || "-"}`;
  }
  if (card.cardType === "operation") {
    return `運営 ${card.category || "-"}`;
  }
  return boardMetaEntries(card)
    .map(([key, value]) => `${key} ${value ?? "-"}`)
    .join(" / ");
}

function createBoardArtFrame(card, mode = "market") {
  const frame = document.createElement("div");
  const modeClass =
    mode === "quest"
      ? "questBoardArtFrame"
      : mode === "hand"
        ? "handBoardArtFrame"
        : mode === "list"
          ? "listBoardArtFrame"
          : "marketBoardArtFrame";
  frame.className = `boardArtFrame ${modeClass}`;
  frame.setAttribute("aria-label", `${card.name} のイラスト枠`);

  const placeholder = document.createElement("div");
  placeholder.className = "boardArtPlaceholder";
  const type = TYPE_LABELS[card.cardType] || card.cardType || "カード";
  placeholder.innerHTML = `<span>${type}</span><strong>イラスト枠</strong>`;
  frame.append(placeholder);

  const artPath = cardArtPath(card);
  if (artPath) {
    frame.classList.add("hasBoardArt");
    const image = document.createElement("img");
    image.className = "boardArtImage";
    image.alt = `${card.name} イラスト`;
    image.loading = "lazy";
    image.addEventListener("load", () => {
      frame.classList.add("hasBoardArt");
      frame.classList.remove("missingBoardArt");
    });
    image.addEventListener("error", () => {
      frame.classList.remove("hasBoardArt");
      frame.classList.add("missingBoardArt");
    });
    image.src = artPath;
    frame.append(image);
  } else {
    frame.classList.add("missingBoardArt");
  }

  return frame;
}

function renderMarketAssistCard(card, index) {
  const player = currentPlayer();
  const cost = marketPurchaseCost(index, gameState.active);
  const baseCost = Number(card.cost || 0);
  const affordable = player.money >= cost;
  const actionAvailable = canChooseTurnAction("buy");
  const meta = metaEntries(card)
    .map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value ?? "-")}</dd>`)
    .join("");
  const effect =
    card.cardType === "adventurer"
      ? `
        <section class="marketAssistEffect"><h3>隊列効果</h3><p>${escapeHtml(card.formationEffect || "なし")}</p></section>
        <section class="marketAssistEffect"><h3>運営効果</h3><p>${escapeHtml(card.operationEffect || "なし")}</p></section>
      `
      : `<section class="marketAssistEffect"><h3>効果</h3><p>${escapeHtml(effectText(card) || "なし")}</p></section>`;

  return `
    <article class="marketAssistCard">
      <div class="marketAssistCardHeader">
        <div>
          <span class="marketAssistType">${escapeHtml(TYPE_LABELS[card.cardType] || card.cardType || "-")}</span>
          <span class="marketAssistRank" style="background:${escapeHtml(RANK_COLORS[card.rank] || "#475569")}">${escapeHtml(card.rank || "-")}</span>
        </div>
        <strong>${escapeHtml(card.name)}</strong>
        <small>${escapeHtml(card.id || "-")}</small>
      </div>
      <dl class="marketAssistMeta">${meta}</dl>
      <div class="marketAssistEffects">${effect}</div>
      ${card.flavorText ? `<p class="marketAssistFlavor">${escapeHtml(card.flavorText)}</p>` : ""}
      ${card.notes ? `<p class="marketAssistNotes">${escapeHtml(card.notes)}</p>` : ""}
      <button type="button" data-market-buy="${index}" ${affordable && actionAvailable ? "" : "disabled"}>
        ${cost}金で購入${cost < baseCost ? "（予約割引）" : ""}${affordable ? (actionAvailable ? "" : "（行動不可）") : "（不足）"}
      </button>
    </article>
  `;
}

function renderMarketAssistModal() {
  const modal = $("#marketAssistModal");
  const body = $("#marketAssistBody");
  if (!modal || !body) return;
  modal.classList.toggle("hidden", !gameState.marketAssistOpen);
  if (!gameState.marketAssistOpen) {
    body.innerHTML = "";
    return;
  }

  const player = currentPlayer();
  $("#marketAssistSummary").textContent = `${player.name} / 所持金 ${player.money} / 市場山札 ${gameState.marketDeck.length}`;
  body.innerHTML = gameState.market.length
    ? gameState.market.map((card, index) => renderMarketAssistCard(card, index)).join("")
    : `<div class="emptyState small">市場にカードがありません</div>`;
  body.querySelectorAll("button[data-market-buy]").forEach((button) => {
    button.addEventListener("click", () => buyMarket(Number(button.dataset.marketBuy)));
  });
}

function renderHandAssistCard(card, index) {
  const usedOperation = gameState.usedOperations.has(index);
  const canPresentPassive = canPresentHandPassive(card);
  const actionDisabled = gameState.gameEnded || currentReservationPlayerIndex() != null || !canOperateOnline();
  const meta = metaEntries(card)
    .map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value ?? "-")}</dd>`)
    .join("");
  const effect =
    card.cardType === "adventurer"
      ? `
        <section class="handAssistEffect"><h3>隊列効果</h3><p>${escapeHtml(card.formationEffect || "なし")}</p></section>
        <section class="handAssistEffect"><h3>運営効果</h3><p>${escapeHtml(card.operationEffect || "なし")}</p></section>
      `
      : `<section class="handAssistEffect"><h3>効果</h3><p>${escapeHtml(effectText(card) || "なし")}</p></section>`;

  return `
    <article class="handAssistCard" data-hand-card="${index}">
      <div class="handAssistCardHeader">
        <span class="handAssistMode">${card.cardType === "adventurer" ? "冒険者" : "運営効果"}</span>
        <div>
          <span class="handAssistType">${escapeHtml(TYPE_LABELS[card.cardType] || card.cardType || "-")}</span>
          <span class="handAssistRank" style="background:${escapeHtml(RANK_COLORS[card.rank] || "#475569")}">${escapeHtml(card.rank || card.questType || "-")}</span>
        </div>
        <strong>
          ${escapeHtml(card.name)}
          ${card.cardType === "adventurer" ? `<span class="handLeadershipMark" title="統率 ${card.leadership ?? 0}">${leadershipMark(card.leadership ?? 0)}</span>` : ""}
        </strong>
        <small>${escapeHtml(card.id || "-")}</small>
      </div>
      <dl class="handAssistMeta">${meta}</dl>
      <div class="handAssistEffects">${effect}</div>
      ${card.flavorText ? `<p class="handAssistFlavor">${escapeHtml(card.flavorText)}</p>` : ""}
      ${card.notes ? `<p class="handAssistNotes">${escapeHtml(card.notes)}</p>` : ""}
      <div class="handAssistActions">
        <button type="button" data-hand-detail="${index}">詳細</button>
        ${
          !actionDisabled && canPresentPassive
            ? `<button type="button" data-hand-passive="${index}" ${gameState.usedPassives.has(index) ? "disabled" : ""}>${gameState.usedPassives.has(index) ? "提示済み" : "提示"}</button>`
            : ""
        }
        ${
          !actionDisabled && canUseHandOperation(card)
            ? `<button type="button" data-hand-operation="${index}" ${usedOperation ? "disabled" : ""}>${usedOperation ? "使用済み" : "運営効果"}</button>`
            : ""
        }
        ${
          !actionDisabled && card.id === "OPR-001"
            ? `<button type="button" class="guildFundExileButton" data-hand-guild-fund-exile="${index}">除外</button>`
            : ""
        }
      </div>
    </article>
  `;
}

function renderHandAssistModal() {
  const modal = $("#handAssistModal");
  const body = $("#handAssistBody");
  if (!modal || !body) return;
  modal.classList.toggle("hidden", !gameState.handAssistOpen);
  if (!gameState.handAssistOpen) {
    body.innerHTML = "";
    return;
  }

  const player = localPlayer();
  $("#handAssistSummary").textContent = `${player.name} / 手札 ${player.hand.length} / 運営効果とカード詳細を確認できます`;
  body.innerHTML = player.hand.length
    ? player.hand.map((card, index) => renderHandAssistCard(card, index)).join("")
    : `<div class="emptyState small">手札がありません</div>`;

  body.querySelectorAll(".handAssistCard[data-hand-card]").forEach((cardNode) => {
    cardNode.addEventListener("click", (event) => {
      if (event.target.closest("button, input, label")) return;
      const index = Number(cardNode.dataset.handCard);
      const card = player.hand[index];
      if (card) openCardDetail(card);
    });
  });
  body.querySelectorAll("button[data-hand-detail]").forEach((button) => {
    button.addEventListener("click", () => {
      const card = player.hand[Number(button.dataset.handDetail)];
      if (card) openCardDetail(card);
    });
  });
  body.querySelectorAll("button[data-hand-operation]").forEach((button) => {
    button.addEventListener("click", () => useHandOperation(Number(button.dataset.handOperation)));
  });
  body.querySelectorAll("button[data-hand-guild-fund-exile]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.handGuildFundExile);
      const card = player.hand[index];
      if (card?.id === "OPR-001") applyGuildFundBookOperation(index, card, handOperationText(card), true);
    });
  });
  body.querySelectorAll("button[data-hand-passive]").forEach((button) => {
    button.addEventListener("click", () => useHandPassive(Number(button.dataset.handPassive)));
  });
}

function cardLine(card) {
  const cost = card.cost != null ? ` / ${card.cost}金` : "";
  return `${card.name} / ${TYPE_LABELS[card.cardType] || card.cardType || "-"} / ${card.rank || card.questType || "-"}${cost}`;
}

function selectedOperationChoiceValues() {
  return [...document.querySelectorAll("#operationChoiceBody input[data-choice]:checked")].map((input) => Number(input.value));
}

function selectedOperationRadioValue() {
  const input = document.querySelector("#operationChoiceBody input[data-choice-radio]:checked");
  return input ? Number(input.value) : null;
}

function openOperationChoice(config) {
  gameState.operationChoice = config;
  renderOperationChoiceModal();
}

function operationChoiceCards(config) {
  const player = config.playerIndex != null ? gameState.players[config.playerIndex] : currentPlayer();
  if (config.zone === "discard") return player.discard;
  if (config.zone === "market") return gameState.market;
  if (config.zone === "publicQuest") return gameState.publicQuests;
  if (config.zone === "questDeck") return gameState.questDeck;
  if (config.zone === "deckTop") return player.deck.slice(0, config.peekCount || 2);
  return player.hand;
}

function operationChoiceCandidate(card, config, index) {
  if (!card) return false;
  if (config.zone === "hand" && config.sourceCard && card === config.sourceCard) return false;
  if (config.excludeSource && config.zone !== "discard" && index === config.sourceIndex) return false;
  if (config.filterCardType && card.cardType !== config.filterCardType) return false;
  if (config.filterMoneyCategory && !isMoneyCategoryCard(card)) return false;
  if (config.maxCost != null && Number(card.cost || 0) > config.maxCost) return false;
  return true;
}

function operationChoiceDetailButton(ref, card) {
  return `<button type="button" class="miniButton" data-operation-detail="${escapeHtml(ref)}" ${card ? "" : "disabled"}>詳細</button>`;
}

function operationChoiceDetailCard(config, ref) {
  const [zone, rawIndex, rawSubIndex] = String(ref || "").split(":");
  const index = Number(rawIndex);
  const subIndex = Number(rawSubIndex);
  if (zone === "choice") return operationChoiceCards(config)[index];
  if (zone === "market") return gameState.market[index];
  if (zone === "marketDeck") return gameState.marketDeck[index];
  if (zone === "questDeck") return gameState.questDeck[index];
  if (zone === "deckTop") return currentPlayer().deck[index];
  if (zone === "dangerDeck") return gameState.dangerDeck[index];
  if (zone === "dangerResult") return gameState.lastResult?.dangers?.[index];
  if (zone === "party") return gameState.lastResult?.party?.[index];
  if (zone === "hand") return currentPlayer().hand[index];
  if (zone === "opponentHand") return gameState.players?.[index]?.hand?.[subIndex];
  return null;
}

function bindOperationChoiceDetailButtons(config, body) {
  body.querySelectorAll("button[data-operation-detail]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      const card = operationChoiceDetailCard(config, button.dataset.operationDetail);
      if (card) openCardDetail(card);
    });
  });
}

function renderOperationChoiceModal() {
  const modal = $("#operationChoiceModal");
  const body = $("#operationChoiceBody");
  if (!modal || !body) return;
  const config = gameState.operationChoice;
  modal.classList.toggle("hidden", !config);
  if (!config) {
    body.innerHTML = "";
    return;
  }

  $("#operationChoiceTitle").textContent = config.title || "運営効果処理";
  $("#operationChoiceSummary").textContent = config.summary || "";

  if (config.kind === "message") {
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="buttonRow">
        <button type="button" id="operationChoiceDoneButton">確認済み</button>
      </div>
    `;
    $("#operationChoiceDoneButton").addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "marketCardAction") {
    const card = gameState.market[config.index];
    const cost = marketPurchaseCost(config.index, gameState.active);
    const baseCost = Number(card?.cost || 0);
    const canBuy = Boolean(card) && !gameState.gameEnded && currentPlayer().money >= cost && canChooseTurnAction("buy");
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(card ? cardLine(card) : "市場カードがありません")}</div>
      <div class="buttonRow">
        <button type="button" id="marketCardDetailButton" ${card ? "" : "disabled"}>詳細を見る</button>
        <button type="button" id="marketCardBuyButton" ${canBuy ? "" : "disabled"}>${cost}金で購入${
          cost < baseCost ? "（予約割引）" : ""
        }</button>
        <button type="button" id="marketCardCloseButton">閉じる</button>
      </div>
    `;
    $("#marketCardDetailButton")?.addEventListener("click", () => {
      gameState.operationChoice = null;
      renderOperationChoiceModal();
      if (card) openCardDetail(card);
    });
    $("#marketCardBuyButton")?.addEventListener("click", () => {
      const index = config.index;
      gameState.operationChoice = null;
      renderOperationChoiceModal();
      buyMarket(index);
    });
    $("#marketCardCloseButton")?.addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "marketSwap") {
    const top = gameState.marketDeck[0];
    const marketRows = gameState.market
      .map(
        (card, index) => `
          <div class="operationChoiceRow">
            <label>
              <input type="radio" name="operationMarketChoice" data-choice-radio value="${index}">
              <span>${escapeHtml(cardLine(card))}</span>
            </label>
            ${operationChoiceDetailButton(`market:${index}`, card)}
          </div>
        `,
      )
      .join("");
    body.innerHTML = `
      <div class="operationChoiceNote">市場山札の一番上: ${escapeHtml(top ? cardLine(top) : "なし")} ${operationChoiceDetailButton("marketDeck:0", top)}</div>
      <div class="operationChoiceList">${marketRows || `<div class="emptyState small">市場カードがありません</div>`}</div>
      <div class="buttonRow">
        <button type="button" id="operationChoiceConfirmButton">選んだ市場カードと入れ替え</button>
        <button type="button" id="operationChoiceSkipButton">入れ替えない</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#operationChoiceConfirmButton").addEventListener("click", confirmOperationChoice);
    $("#operationChoiceSkipButton").addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "marketRefreshOne") {
    const marketRows = gameState.market
      .map(
        (card, index) => `
          <div class="operationChoiceRow">
            <label>
              <input type="radio" name="operationMarketRefreshChoice" data-choice-radio value="${index}">
              <span>${escapeHtml(cardLine(card))}</span>
            </label>
            ${operationChoiceDetailButton(`market:${index}`, card)}
          </div>
        `,
      )
      .join("");
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="operationChoiceList">${marketRows || `<div class="emptyState small">市場カードがありません</div>`}</div>
      <div class="buttonRow">
        <button type="button" id="marketRefreshConfirmButton" ${gameState.market.length ? "" : "disabled"}>選んだ市場カードをリフレッシュ</button>
        <button type="button" id="operationChoiceSkipButton">リフレッシュしない</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#marketRefreshConfirmButton")?.addEventListener("click", confirmMarketRefreshOneChoice);
    $("#operationChoiceSkipButton")?.addEventListener("click", skipMarketRefreshOneChoice);
    return;
  }

  if (config.kind === "dangerDeckTopPlacement") {
    const top = gameState.dangerDeck[0];
    body.innerHTML = `
      <div class="operationChoiceNote">
        危険カード山札の一番上: ${escapeHtml(top ? cardLine(top) : "なし")}
        ${operationChoiceDetailButton("dangerDeck:0", top)}
      </div>
      <div class="buttonRow">
        <button type="button" id="dangerDeckKeepTopButton" ${top ? "" : "disabled"}>上に戻す</button>
        <button type="button" id="dangerDeckMoveBottomButton" ${top ? "" : "disabled"}>下に戻す</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#dangerDeckKeepTopButton")?.addEventListener("click", () => confirmDangerDeckTopPlacement("top"));
    $("#dangerDeckMoveBottomButton")?.addEventListener("click", () => confirmDangerDeckTopPlacement("bottom"));
    return;
  }

  if (config.kind === "deckTopPlacement") {
    const cards = config.deckType === "quest" ? gameState.questDeck : currentPlayer().deck;
    const top = cards[0];
    const detailRef = config.deckType === "quest" ? "questDeck:0" : "deckTop:0";
    const canMoveBottom = top && config.allowBottom !== false && cards.length >= 2;
    body.innerHTML = `
      <div class="operationChoiceNote">
        ${escapeHtml(config.deckLabel || "山札")}の一番上: ${escapeHtml(top ? cardLine(top) : "なし")}
        ${operationChoiceDetailButton(detailRef, top)}
      </div>
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="buttonRow">
        <button type="button" id="deckTopKeepButton" ${top ? "" : "disabled"}>${escapeHtml(config.keepLabel || "上に戻す")}</button>
        ${
          config.allowBottom === false
            ? ""
            : `<button type="button" id="deckTopMoveBottomButton" ${canMoveBottom ? "" : "disabled"}>下に戻す</button>`
        }
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#deckTopKeepButton")?.addEventListener("click", () => confirmDeckTopPlacement("top"));
    $("#deckTopMoveBottomButton")?.addEventListener("click", () => confirmDeckTopPlacement("bottom"));
    return;
  }

  if (config.kind === "dangerRerollChoice") {
    const danger = gameState.lastResult?.dangers?.[config.dangerIndex] || config.danger;
    body.innerHTML = `
      <div class="operationChoiceNote">
        公開された危険カード: ${escapeHtml(danger ? cardLine(danger) : "なし")}
        ${operationChoiceDetailButton(`dangerResult:${config.dangerIndex}`, danger)}
      </div>
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="buttonRow">
        <button type="button" id="dangerRerollKeepButton">このまま処理</button>
        <button type="button" id="dangerRerollButton" ${gameState.dangerDeck.length ? "" : "disabled"}>引き直す</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#dangerRerollKeepButton")?.addEventListener("click", () => confirmDangerRerollChoice(false));
    $("#dangerRerollButton")?.addEventListener("click", () => confirmDangerRerollChoice(true));
    return;
  }

  if (config.kind === "dangerDeckTopTwoOrder") {
    const cards = gameState.dangerDeck.slice(0, 2);
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="operationChoiceList">
        ${
          cards
            .map(
              (card, index) => `
                <div class="operationChoiceRow">
                  <span>${index + 1}. ${escapeHtml(cardLine(card))}</span>
                  ${operationChoiceDetailButton(`dangerDeck:${index}`, card)}
                </div>
              `,
            )
            .join("") || `<div class="emptyState small">危険カード山札がありません</div>`
        }
      </div>
      <div class="buttonRow">
        <button type="button" id="dangerDeckKeepOrderButton" ${cards.length ? "" : "disabled"}>この順で戻す</button>
        <button type="button" id="dangerDeckSwapOrderButton" ${cards.length >= 2 ? "" : "disabled"}>上下を入れ替える</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#dangerDeckKeepOrderButton")?.addEventListener("click", () => confirmDangerDeckTopTwoOrder(false));
    $("#dangerDeckSwapOrderButton")?.addEventListener("click", () => confirmDangerDeckTopTwoOrder(true));
    return;
  }

  if (config.kind === "dangerFormationSwap") {
    const result = gameState.lastResult;
    const party = result?.party || [];
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="operationChoiceList">
        ${
          party
            .map(
              (card, index) => `
                <div class="operationChoiceRow">
                  <span>${index + 1}. ${escapeHtml(cardLine(card))}</span>
                  ${operationChoiceDetailButton(`party:${index}`, card)}
                </div>
              `,
            )
            .join("") || `<div class="emptyState small">隊列がありません</div>`
        }
      </div>
      <div class="buttonRow">
        <button type="button" id="dangerFormationSwapButton" ${party.length >= 2 ? "" : "disabled"}>先頭と最後尾を入れ替える</button>
        <button type="button" id="dangerFormationSwapDoneButton">処理しない</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#dangerFormationSwapButton")?.addEventListener("click", confirmDangerFormationSwap);
    $("#dangerFormationSwapDoneButton")?.addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "sourceExileChoice") {
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="buttonRow">
        <button type="button" id="sourceExileConfirmButton">このカードを除外</button>
        <button type="button" id="sourceExileDeclineButton">捨て札に置く</button>
      </div>
    `;
    $("#sourceExileConfirmButton")?.addEventListener("click", () => confirmSourceExileChoice(true));
    $("#sourceExileDeclineButton")?.addEventListener("click", () => confirmSourceExileChoice(false));
    return;
  }

  if (config.kind === "opponentRandomDiscard") {
    const targets = otherPlayers();
    const targetOptions = targets
      .map(({ player, index }) => `<option value="${index}">${escapeHtml(player.name)}（手札 ${player.hand.length}）</option>`)
      .join("");
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <label class="fieldLabel" for="operationTargetPlayer">対象プレイヤー</label>
      <select id="operationTargetPlayer" class="compactSelect">${targetOptions}</select>
      <div class="buttonRow">
        <button type="button" id="opponentRandomDiscardConfirmButton" ${targets.length ? "" : "disabled"}>ランダムに1枚捨て札</button>
        <button type="button" id="operationChoiceSkipButton">閉じる</button>
      </div>
    `;
    $("#opponentRandomDiscardConfirmButton")?.addEventListener("click", confirmOpponentRandomDiscardOperation);
    $("#operationChoiceSkipButton")?.addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "opponentHandDiscardChoice") {
    const targets = otherPlayers();
    if (!Number.isInteger(config.targetPlayerIndex) || !gameState.players[config.targetPlayerIndex] || config.targetPlayerIndex === gameState.active) {
      config.targetPlayerIndex = targets[0]?.index ?? null;
    }
    const target = gameState.players[config.targetPlayerIndex];
    const targetOptions = targets
      .map(
        ({ player, index }) =>
          `<option value="${index}" ${index === config.targetPlayerIndex ? "selected" : ""}>${escapeHtml(player.name)}（手札 ${player.hand.length}）</option>`,
      )
      .join("");
    const rows = target?.hand
      .map(
        (card, handIndex) => `
          <div class="operationChoiceRow">
            <label>
              <input type="radio" name="opponentHandChoice" data-choice-radio value="${handIndex}">
              <span>${escapeHtml(cardLine(card))}</span>
            </label>
            ${operationChoiceDetailButton(`opponentHand:${config.targetPlayerIndex}:${handIndex}`, card)}
          </div>
        `,
      )
      .join("");
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <label class="fieldLabel" for="operationTargetPlayer">対象プレイヤー</label>
      <select id="operationTargetPlayer" class="compactSelect">${targetOptions}</select>
      <div class="operationChoiceList">${rows || `<div class="emptyState small">対象プレイヤーの手札がありません</div>`}</div>
      <div class="buttonRow">
        <button type="button" id="opponentHandDiscardConfirmButton" ${targets.length ? "" : "disabled"}>選んだカードを捨て札</button>
        <button type="button" id="operationChoiceSkipButton">閉じる</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#operationTargetPlayer")?.addEventListener("change", (event) => {
      config.targetPlayerIndex = Number(event.target.value);
      renderOperationChoiceModal();
    });
    $("#opponentHandDiscardConfirmButton")?.addEventListener("click", confirmOpponentHandDiscardChoice);
    $("#operationChoiceSkipButton")?.addEventListener("click", closeOperationChoice);
    return;
  }

  if (config.kind === "handAdventurerToAnyDiscard") {
    const playerOptions = gameState.players
      .map((player, index) => `<option value="${index}">${escapeHtml(player.name)}</option>`)
      .join("");
    const rows = currentPlayer().hand
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => card?.cardType === "adventurer")
      .map(
        ({ card, index }) => `
          <div class="operationChoiceRow">
            <label>
              <input type="radio" name="handAdventurerChoice" data-choice-radio value="${index}">
              <span>${escapeHtml(cardLine(card))}</span>
            </label>
            ${operationChoiceDetailButton(`hand:${index}`, card)}
          </div>
        `,
      )
      .join("");
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <label class="fieldLabel" for="operationDestinationPlayer">置き先</label>
      <select id="operationDestinationPlayer" class="compactSelect">${playerOptions}</select>
      <div class="operationChoiceList">${rows || `<div class="emptyState small">手札に冒険者カードがありません</div>`}</div>
      <div class="buttonRow">
        <button type="button" id="operationChoiceConfirmButton" ${rows ? "" : "disabled"}>選択して処理</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#operationChoiceConfirmButton")?.addEventListener("click", confirmHandAdventurerToAnyDiscard);
    return;
  }

  if (config.kind === "dangerInterruption") {
    const context = config.context;
    const stage = config.stage;
    const candidates = stageInterventions(config.interventions || [], stage);
    const targetText = context.targets.length
      ? context.targets.map((target) => `${target.partyIndex + 1}. ${target.card.name}`).join(" / ")
      : "対象なし";
    const partyTargetSelect =
      stage === "targetChange"
        ? `
          <label class="fieldLabel" for="dangerInterventionTargetSelect">変更後の対象</label>
          <select id="dangerInterventionTargetSelect" class="compactSelect">
            ${
              (context.result?.party || [])
                .map((card, index) => `<option value="${index}">${index + 1}. ${escapeHtml(card.name)}</option>`)
                .join("")
            }
          </select>
        `
        : "";
    body.innerHTML = `
      <div class="operationChoiceNote">
        ${escapeHtml(context.danger.name)} / ${escapeHtml(dangerActionLabel(context.kind))}<br>
        対象: ${escapeHtml(targetText)}<br>
        確認段階: ${escapeHtml(DANGER_INTERRUPTION_LABELS[stage] || stage)}
      </div>
      ${partyTargetSelect}
      <div class="operationChoiceList">
        ${
          candidates
            .map(
              (item, index) => `
                <label class="operationChoiceRow">
                  <input type="radio" name="dangerInterventionChoice" data-choice-radio value="${index}">
                  <span>${escapeHtml(item.card.name)} / ${escapeHtml(item.card.formationKeyword || "隊列効果")} / ${escapeHtml(item.effect)}</span>
                </label>
              `,
            )
            .join("") || `<div class="emptyState small">この段階で確認する隊列効果はありません</div>`
        }
      </div>
      <div class="buttonRow">
        <button type="button" id="dangerInterventionApplyButton" ${candidates.length ? "" : "disabled"}>選択した効果を適用</button>
        <button type="button" id="dangerInterventionSkipButton">この段階をスキップ</button>
      </div>
    `;
    $("#dangerInterventionApplyButton")?.addEventListener("click", () => confirmDangerIntervention(true));
    $("#dangerInterventionSkipButton")?.addEventListener("click", () => confirmDangerIntervention(false));
    return;
  }

  if (config.kind === "dangerTargetChoice") {
    const context = config.context;
    const candidates = context.targets || [];
    body.innerHTML = `
      <div class="operationChoiceNote">
        ${escapeHtml(context.danger.name)} / ${escapeHtml(dangerActionLabel(context.kind))}<br>
        任意対象を1人選んでください
      </div>
      <div class="operationChoiceList">
        ${
          candidates
            .map(
              (target, index) => `
                <label class="operationChoiceRow">
                  <input type="radio" name="dangerTargetChoice" data-choice-radio value="${index}">
                  <span>${escapeHtml(`${target.partyIndex + 1}. ${target.card.name}`)}</span>
                </label>
              `,
            )
            .join("") || `<div class="emptyState small">対象候補がありません</div>`
        }
      </div>
      <div class="buttonRow">
        <button type="button" id="dangerTargetChoiceConfirmButton" ${candidates.length ? "" : "disabled"}>選択した対象で処理</button>
        <button type="button" id="dangerTargetChoiceCancelButton">処理しない</button>
      </div>
    `;
    $("#dangerTargetChoiceConfirmButton")?.addEventListener("click", confirmDangerTargetChoice);
    $("#dangerTargetChoiceCancelButton")?.addEventListener("click", skipDangerTargetChoice);
    return;
  }

  if (config.kind === "partyReplacementAdventurer") {
    const candidates = partyReplacementCandidates();
    body.innerHTML = `
      <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
      <div class="operationChoiceList">
        ${
          candidates
            .map(
              ({ card, handIndex }) => `
                <div class="operationChoiceRow">
                  <label>
                    <input type="radio" name="partyReplacementChoice" data-choice-radio value="${handIndex}">
                    <span>${escapeHtml(cardLine(card))}</span>
                  </label>
                  ${operationChoiceDetailButton(`hand:${handIndex}`, card)}
                </div>
              `,
            )
            .join("") || `<div class="emptyState small">交代できる手札の冒険者がありません</div>`
        }
      </div>
      <div class="buttonRow">
        <button type="button" id="partyReplacementConfirmButton" ${candidates.length ? "" : "disabled"}>選んだ冒険者を参加</button>
        <button type="button" id="partyReplacementSkipButton">交代しない</button>
      </div>
    `;
    bindOperationChoiceDetailButtons(config, body);
    $("#partyReplacementConfirmButton")?.addEventListener("click", confirmPartyReplacementAdventurer);
    $("#partyReplacementSkipButton")?.addEventListener("click", skipPartyReplacementAdventurer);
    return;
  }

  const cards = operationChoiceCards(config);
  const rows = cards
    .map((card, index) => ({ card, index }))
    .filter(({ card, index }) => operationChoiceCandidate(card, config, index))
    .map(
      ({ card, index }) => `
        <div class="operationChoiceRow">
          <label>
            <input type="checkbox" data-choice value="${index}">
            <span>${escapeHtml(cardLine(card))}</span>
          </label>
          ${operationChoiceDetailButton(`choice:${index}`, card)}
        </div>
      `,
    )
    .join("");
  body.innerHTML = `
    <div class="operationChoiceNote">${escapeHtml(config.message || "")}</div>
    <div class="operationChoiceList">${rows || `<div class="emptyState small">候補カードがありません</div>`}</div>
    <div class="buttonRow">
      <button type="button" id="operationChoiceConfirmButton">選択して処理</button>
      ${config.optional ? `<button type="button" id="operationChoiceSkipButton">処理しない</button>` : ""}
    </div>
  `;
  bindOperationChoiceDetailButtons(config, body);
  $("#operationChoiceConfirmButton").addEventListener("click", confirmOperationChoice);
  $("#operationChoiceSkipButton")?.addEventListener("click", skipOperationChoice);
}

function markOperationUsed(sourceIndex, sourceCard) {
  if (sourceIndex == null || !sourceCard) return;
  const player = currentPlayer();
  let handIndex = player.hand[sourceIndex] === sourceCard ? sourceIndex : -1;
  if (handIndex < 0) handIndex = player.hand.findIndex((card) => card === sourceCard);
  if (handIndex < 0) return;
  player.hand.splice(handIndex, 1);
  player.discard.push(sourceCard);
  gameState.selectedHand = new Set();
  gameState.questPartySelection = [];
  gameState.usedOperations = new Set();
}

function moveSelectedFromZone(config, selected) {
  const player = config.playerIndex != null ? gameState.players[config.playerIndex] : currentPlayer();
  if (config.zone === "publicQuest" && config.destination === "questDeckBottom") {
    const moved = [];
    for (const index of selected.sort((a, b) => b - a)) {
      const card = gameState.publicQuests.splice(index, 1)[0];
      if (card) {
        gameState.questDeck.push(card);
        moved.push(card.name);
      }
    }
    if (moved.length) refillGameQuests();
    return moved.reverse();
  }
  if (config.zone === "deckTop") {
    if (config.moveUnselectedPeekToDiscard) {
      const peekCount = config.peekCount || 0;
      const peeked = player.deck.splice(0, peekCount);
      const selectedSet = new Set(selected);
      const moved = [];
      peeked.forEach((card, index) => {
        if (!card) return;
        if (selectedSet.has(index)) {
          if (config.destination === "hand") player.hand.push(card);
          else if (config.destination === "discard") player.discard.push(card);
          else player.exile.push(card);
          moved.push(card.name);
        } else {
          player.discard.push(card);
        }
      });
      return moved;
    }
    const moved = [];
    for (const index of selected.sort((a, b) => b - a)) {
      const card = player.deck.splice(index, 1)[0];
      if (card) {
        if (config.destination === "hand") player.hand.push(card);
        else if (config.destination === "discard") player.discard.push(card);
        else player.exile.push(card);
        moved.push(card.name);
      }
    }
    return moved.reverse();
  }
  if (config.zone === "questDeck") {
    const moved = [];
    for (const index of selected.sort((a, b) => b - a)) {
      const card = gameState.questDeck.splice(index, 1)[0];
      if (card) {
        const destination = config.destination === "hand" ? player.hand : config.destination === "exile" ? player.exile : player.discard;
        destination.push(card);
        moved.push(card.name);
      }
    }
    return moved.reverse();
  }
  const zone = config.zone === "discard" ? player.discard : config.zone === "market" ? gameState.market : player.hand;
  const destination = config.destination === "discard" ? player.discard : player.exile;
  const moved = [];
  for (const index of selected.sort((a, b) => b - a)) {
    const card = config.zone === "market" ? removeMarketCardAt(index) : zone.splice(index, 1)[0];
    if (card) {
      destination.push(card);
      moved.push(card.name);
    }
  }
  if (config.zone === "market" && moved.length) refillGameMarket();
  return moved.reverse();
}

function finishChoiceOperation(config, logs) {
  const player = config.playerIndex != null ? gameState.players[config.playerIndex] : currentPlayer();
  if (config.gainMoneyPerMoved && config.movedCount) {
    const gained = config.gainMoneyPerMoved * config.movedCount;
    player.money += gained;
    logs.push(`${gained}金`);
  }
  if (config.gainMoney) {
    player.money += config.gainMoney;
    logs.push(`${config.gainMoney}金`);
  }
  if (config.drawCount) {
    drawCards(player, config.drawCount);
    logs.push(`${config.drawCount}枚ドロー`);
  }
  if (config.exileSourceOnFinish && config.sourceIndex != null) {
    const current = currentPlayer();
    let sourceHandIndex = current.hand[config.sourceIndex] === config.sourceCard ? config.sourceIndex : -1;
    if (sourceHandIndex < 0) sourceHandIndex = current.hand.findIndex((card) => card === config.sourceCard);
    if (sourceHandIndex >= 0) {
      current.hand.splice(sourceHandIndex, 1);
      current.exile.push(config.sourceCard);
      logs.push(`${config.sourceCard.name}を除外`);
    }
  } else if (!config.postOnly) {
    markOperationUsed(config.sourceIndex, config.sourceCard);
  }
  if (config.afterChoiceAction === "opponentRandomDiscardExileAdventurer") {
    gameState.operationChoice = null;
    startInterferenceSequence({
      kind: "randomDiscardExileAdventurer",
      sourceCard: config.sourceCard,
      sourceName: config.sourceName,
      summary: config.summary,
      logs,
      targetQueue: otherPlayers().map((entry) => entry.index),
      markOperationUsed: false,
    });
    return;
  }
  addGameLog(
    `${player.name}: ${config.sourceName} の${config.postOnly ? "追加処理" : "運営効果を使用"} - ${logs.join("、") || "処理なし"}`,
  );
  gameState.operationChoice = null;
  if (gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
  renderGame();
}

function confirmOperationChoice() {
  const config = gameState.operationChoice;
  if (!config) return;
  if (config.kind === "dangerInterruption") {
    confirmDangerIntervention(true);
    return;
  }
  if (config.kind === "dangerTargetChoice") {
    confirmDangerTargetChoice();
    return;
  }
  const player = currentPlayer();

  if (config.kind === "marketSwap") {
    const marketIndex = selectedOperationRadioValue();
    if (marketIndex == null || !gameState.market[marketIndex] || !gameState.marketDeck[0]) {
      addGameLog("市場入れ替え: カードを選択してください");
      renderOperationChoiceModal();
      return;
    }
    const top = gameState.marketDeck.shift();
    clearMarketReservationAt(marketIndex);
    const old = gameState.market.splice(marketIndex, 1, top)[0];
    gameState.marketDeck.unshift(old);
    addGameLog(`${player.name}: 市場入れ替え - ${old.name} と ${top.name}`);
    gameState.operationChoice = null;
    renderGame();
    return;
  }
  if (config.kind === "dangerDeckTopPlacement") {
    confirmDangerDeckTopPlacement("top");
    return;
  }
  if (config.kind === "opponentRandomDiscard") {
    confirmOpponentRandomDiscardOperation();
    return;
  }
  if (config.kind === "opponentHandDiscardChoice") {
    confirmOpponentHandDiscardChoice();
    return;
  }

  const selected = selectedOperationChoiceValues();
  const candidateCount = operationChoiceCards(config)
    .map((card, index) => ({ card, index }))
    .filter(({ card, index }) => operationChoiceCandidate(card, config, index)).length;
  if (candidateCount === 0) {
    if (config.abortOnNoCandidates) {
      addGameLog(`${config.title || "運営効果"}: 候補カードがないため処理できません`);
      renderOperationChoiceModal();
      return;
    }
    finishChoiceOperation(config, ["候補なし"]);
    return;
  }
  const min = config.min ?? config.count ?? 0;
  const max = config.max ?? config.count ?? selected.length;
  if (selected.length < min || selected.length > max) {
    addGameLog(`${config.title || "運営効果"}: ${min === max ? `${min}枚` : `${min}-${max}枚`}選択してください`);
    renderOperationChoiceModal();
    return;
  }

  if (shouldOfferInterferenceShieldForChoice(config, selected)) {
    config.pendingShieldSelected = [...selected];
    openInterferenceShieldChoice(config.playerIndex, { kind: "operationChoiceSelection" });
    return;
  }

  const acquiredCards =
    config.zone === "market" && config.destination === "discard"
      ? selected.map((index) => operationChoiceCards(config)[index]).filter(Boolean)
      : [];
  const moved = moveSelectedFromZone(config, selected);
  const action = config.destination === "discard" ? "捨て札" : config.destination === "questDeckBottom" ? "未公開クエスト山札の一番下" : "除外";
  const logs = moved.length ? [`${moved.join("、")}を${action}`] : [];
  for (const card of acquiredCards) queueCardPresentation(card, "市場から獲得", player.name);
  if (config.gainMoneyPerMoved) config.movedCount = moved.length;
  finishChoiceOperation(config, logs);
}

function isInterferenceOperationCard(card) {
  return ["operation", "quest"].includes(card?.cardType) && String(card.category || "").includes("妨害");
}

function shouldOfferInterferenceShieldForChoice(config, selected) {
  return Boolean(
    config?.zone === "hand" &&
      (config.destination === "discard" || config.destination === "exile") &&
      config.playerIndex != null &&
      config.playerIndex !== gameState.active &&
      selected.length === 1 &&
      !config.interferenceShieldBypassed &&
      isInterferenceOperationCard(config.sourceCard) &&
      availableInterferenceShields(config.playerIndex).length > 0,
  );
}

function resolveShieldedOperationChoice(applyEffect, shieldCardName = "") {
  const config = gameState.operationChoice;
  if (!config || config.kind === "opponentRandomDiscard" || config.kind === "opponentHandDiscardChoice") return;
  const selected = config.pendingShieldSelected || [];
  config.pendingShieldSelected = null;
  if (applyEffect) {
    config.interferenceShieldBypassed = true;
    const moved = moveSelectedFromZone(config, selected);
    const action =
      config.destination === "discard" ? "捨て札" : config.destination === "questDeckBottom" ? "未公開クエスト山札の一番下" : "除外";
    const logs = moved.length ? [`${moved.join("、")}を${action}`] : [];
    if (config.gainMoneyPerMoved) config.movedCount = moved.length;
    finishChoiceOperation(config, logs);
    return;
  }
  const target = gameState.players[config.playerIndex];
  finishChoiceOperation(config, [`${target?.name || "対象"}: ${shieldCardName || "防御カード"}で妨害効果を無効化`]);
}

function finishOpponentInterferenceOperation(config, logs) {
  const player = currentPlayer();
  if (config.kind === "opponentHandDiscardChoice") {
    const gained = config.gainMoney ?? moneyFromCard(config.sourceCard);
    if (gained > 0) {
      player.money += gained;
      logs.push(`${gained}金`);
    }
  }
  addAutomationActionFlags(config.sourceCard, config.summary, logs);
  markOperationUsed(config.sourceIndex, config.sourceCard);
  addGameLog(`${player.name}: ${config.sourceName} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  gameState.operationChoice = null;
  renderGame();
}

function applyInterferenceSequenceTarget(sequence, targetIndex) {
  const target = gameState.players[targetIndex];
  if (!target) return;
  const logs = sequence.logs || [];
  if (sequence.kind === "spyReport") {
    const revealed = drawPlayerDeckCard(target);
    if (!revealed) {
      logs.push(`${target.name}: 山札なし`);
    } else if (revealed.cardType === "operation") {
      target.exile.push(revealed);
      logs.push(`${target.name}: ${revealed.name}を公開して除外`);
    } else {
      target.discard.push(revealed);
      logs.push(`${target.name}: ${revealed.name}を公開して捨て札`);
    }
  } else if (sequence.kind === "randomDiscardExileAdventurer") {
    if (!target.hand.length) {
      logs.push(`${target.name}: 手札なし`);
    } else {
      const handIndex = Math.floor(Math.random() * target.hand.length);
      const [card] = target.hand.splice(handIndex, 1);
      if (card.cardType === "adventurer") {
        target.exile.push(card);
        logs.push(`${target.name}: ${card.name}をランダム捨て札後、冒険者のため除外`);
      } else {
        target.discard.push(card);
        logs.push(`${target.name}: ${card.name}をランダム捨て札`);
      }
    }
  }
}

function finishInterferenceSequence() {
  const sequence = gameState.interferenceSequence;
  if (!sequence) return;
  const player = currentPlayer();
  const logs = sequence.logs || [];
  if (sequence.markOperationUsed) markOperationUsed(sequence.sourceIndex, sequence.sourceCard);
  addAutomationActionFlags(sequence.sourceCard, sequence.summary || sequence.sourceCard?.effect || "", logs);
  addGameLog(`${player.name}: ${sequence.sourceName} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  gameState.interferenceSequence = null;
  gameState.operationChoice = null;
  renderGame();
}

function continueInterferenceSequence() {
  const sequence = gameState.interferenceSequence;
  if (!sequence) return;
  while (sequence.targetQueue.length > 0) {
    const targetIndex = sequence.targetQueue.shift();
    const target = gameState.players[targetIndex];
    if (!target) continue;
    if (isInterferenceOperationCard(sequence.sourceCard) && availableInterferenceShields(targetIndex).length > 0) {
      sequence.pendingTargetIndex = targetIndex;
      openInterferenceShieldChoice(targetIndex, { kind: "interferenceSequence" });
      return;
    }
    applyInterferenceSequenceTarget(sequence, targetIndex);
  }
  finishInterferenceSequence();
}

function startInterferenceSequence(sequence) {
  gameState.interferenceSequence = {
    ...sequence,
    logs: sequence.logs || [],
    targetQueue: [...(sequence.targetQueue || [])],
    pendingTargetIndex: null,
  };
  continueInterferenceSequence();
}

function resolveInterferenceSequenceTarget(applyEffect, shieldCardName = "") {
  const sequence = gameState.interferenceSequence;
  if (!sequence) return;
  const targetIndex = sequence.pendingTargetIndex;
  const target = gameState.players[targetIndex];
  sequence.pendingTargetIndex = null;
  if (applyEffect) {
    applyInterferenceSequenceTarget(sequence, targetIndex);
  } else {
    sequence.logs.push(`${target?.name || "対象"}: ${shieldCardName || "防御カード"}で妨害効果を無効化`);
  }
  continueInterferenceSequence();
}

function confirmOpponentRandomDiscardOperation() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "opponentRandomDiscard") return;
  const targetIndex = Number($("#operationTargetPlayer")?.value);
  const target = gameState.players[targetIndex];
  const logs = [];
  if (!target || targetIndex === gameState.active) {
    addGameLog(`${config.title || "根回し"}: 対象プレイヤーを選択してください`);
    renderOperationChoiceModal();
    return;
  }
  if (
    !config.interferenceShieldBypassed &&
    isInterferenceOperationCard(config.sourceCard) &&
    openInterferenceShieldChoice(targetIndex, { kind: "opponentRandomDiscardOperation" })
  ) {
    return;
  }
  if (target.hand.length === 0) {
    logs.push(`${target.name}: 手札なし`);
  } else {
    const handIndex = Math.floor(Math.random() * target.hand.length);
    const [card] = target.hand.splice(handIndex, 1);
    target.discard.push(card);
    logs.push(`${target.name}: ${card.name}をランダムに捨て札`);
  }
  finishOpponentInterferenceOperation(config, logs);
}

function confirmOpponentHandDiscardChoice() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "opponentHandDiscardChoice") return;
  const targetIndex = Number($("#operationTargetPlayer")?.value);
  const target = gameState.players[targetIndex];
  const selected = selectedOperationRadioValue();
  const logs = [];
  if (!target || targetIndex === gameState.active) {
    addGameLog(`${config.title || "密告状"}: 対象プレイヤーを選択してください`);
    renderOperationChoiceModal();
    return;
  }
  if (target.hand.length > 0 && selected == null) {
    addGameLog(`${config.title || "密告状"}: 捨て札にする手札を1枚選択してください`);
    renderOperationChoiceModal();
    return;
  }
  if (
    !config.interferenceShieldBypassed &&
    isInterferenceOperationCard(config.sourceCard) &&
    openInterferenceShieldChoice(targetIndex, { kind: "opponentHandDiscardOperation" })
  ) {
    return;
  }
  if (target.hand.length === 0) {
    logs.push(`${target.name}: 手札なし`);
  } else {
    const [card] = target.hand.splice(selected, 1);
    if (card) {
      target.discard.push(card);
      logs.push(`${target.name}: ${card.name}を捨て札`);
    }
  }
  finishOpponentInterferenceOperation(config, logs);
}

function refreshMarketCardAt(index) {
  const card = removeMarketCardAt(index);
  if (!card) return null;
  gameState.marketDeck.push(card);
  refillGameMarket();
  return card;
}

function finishMarketRefreshOneChoice(refresh) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "marketRefreshOne") return;
  const player = currentPlayer();
  const logs = [...(config.logs || [])];
  if (refresh) {
    const marketIndex = selectedOperationRadioValue();
    if (marketIndex == null || !gameState.market[marketIndex]) {
      addGameLog(`${config.title || "市場リフレッシュ"}: 市場カードを1枚選択してください`);
      renderOperationChoiceModal();
      return;
    }
    const refreshed = refreshMarketCardAt(marketIndex);
    if (refreshed) logs.push(`${refreshed.name}を市場リフレッシュ`);
  } else {
    logs.push("市場リフレッシュなし");
  }
  markOperationUsed(config.sourceIndex, config.sourceCard);
  addGameLog(`${player.name}: ${config.sourceName} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  gameState.operationChoice = null;
  renderGame();
}

function confirmMarketRefreshOneChoice() {
  finishMarketRefreshOneChoice(true);
}

function skipMarketRefreshOneChoice() {
  finishMarketRefreshOneChoice(false);
}

function finishSourceCardToZone(config, exileSource) {
  const player = currentPlayer();
  const handIndex = player.hand[config.sourceIndex] === config.sourceCard
    ? config.sourceIndex
    : player.hand.findIndex((card) => card === config.sourceCard);
  if (handIndex < 0) return null;
  const [sourceCard] = player.hand.splice(handIndex, 1);
  if (exileSource) player.exile.push(sourceCard);
  else player.discard.push(sourceCard);
  gameState.selectedHand = new Set();
  gameState.questPartySelection = [];
  gameState.usedOperations = new Set();
  return sourceCard;
}

function confirmSourceExileChoice(exileSource) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "sourceExileChoice") return;
  const player = currentPlayer();
  const logs = [...(config.logs || [])];
  const moved = finishSourceCardToZone(config, exileSource);
  if (moved) logs.push(`${moved.name}を${exileSource ? "除外" : "捨て札"}`);
  addGameLog(`${player.name}: ${config.sourceName} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  gameState.operationChoice = null;
  renderGame();
}

function confirmDangerDeckTopPlacement(destination) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerDeckTopPlacement") return;
  const player = currentPlayer();
  const card = gameState.dangerDeck[0];
  const logs = [];
  if (card && destination === "bottom") {
    gameState.dangerDeck.shift();
    gameState.dangerDeck.push(card);
    logs.push(`${card.name}を危険山札の下へ`);
  } else if (card) {
    logs.push(`${card.name}を危険山札の上に戻す`);
  } else {
    logs.push("危険山札なし");
  }
  if (config.gainMoney) {
    player.money += config.gainMoney;
    logs.push(`${config.gainMoney}金`);
  }
  if (config.sourceType === "formation") {
    if (config.formationUseKey) gameState.usedFormationEffects.add(config.formationUseKey);
    addGameLog(`${player.name}: ${config.sourceName} の隊列効果を使用 - ${logs.join("、")}`);
  } else {
    markOperationUsed(config.sourceIndex, config.sourceCard);
    addGameLog(`${player.name}: ${config.sourceName} の運営効果を使用 - ${logs.join("、")}`);
  }
  const continueAfter = config.continueAfter;
  gameState.operationChoice = null;
  if (continueAfter === "drawDangerForQuest") {
    drawDangerForQuestModal({ skipPreDangerFormation: true });
    return;
  }
  renderGame();
}

function confirmDeckTopPlacement(destination) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "deckTopPlacement") return;
  const player = currentPlayer();
  const deck = config.deckType === "quest" ? gameState.questDeck : player.deck;
  const card = deck[0];
  const logs = [];
  if (card && destination === "bottom" && config.allowBottom !== false) {
    deck.shift();
    deck.push(card);
    logs.push(`${card.name}を${config.deckLabel || "山札"}の下へ`);
  } else if (card) {
    logs.push(`${card.name}を確認して${config.deckLabel || "山札"}の上へ戻す`);
  } else {
    logs.push(`${config.deckLabel || "山札"}なし`);
  }
  if (config.drawCount) {
    drawCards(player, config.drawCount);
    logs.push(`${config.drawCount}枚ドロー`);
  }
  if (!config.postOnly) markOperationUsed(config.sourceIndex, config.sourceCard);
  addGameLog(
    `${player.name}: ${config.sourceName} の${config.postOnly ? "追加処理" : "運営効果を使用"} - ${logs.join("、")}`,
  );
  gameState.operationChoice = null;
  renderGame();
}

function confirmDangerDeckTopTwoOrder(swap = false) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerDeckTopTwoOrder") return;
  const cards = gameState.dangerDeck.slice(0, 2);
  if (swap && cards.length >= 2) {
    [gameState.dangerDeck[0], gameState.dangerDeck[1]] = [gameState.dangerDeck[1], gameState.dangerDeck[0]];
  }
  addGameLog(
    `${config.sourceName || "危険カード"}: 危険山札確認 - ${
      gameState.dangerDeck
        .slice(0, Math.min(2, gameState.dangerDeck.length))
        .map((card, index) => `${index + 1}. ${card.name}`)
        .join(" / ") || "危険山札なし"
    }`,
  );
  gameState.operationChoice = null;
  renderGame();
}

function processRevealedQuestDanger(danger, source = "クエスト危険カード") {
  if (!danger) {
    renderGame();
    return;
  }
  showDangerFlip(danger);
  openPassiveWindow("danger", danger.name);
  applyDangerAutomationQueue([danger], source, "公開時", gameState.lastResult);
  renderGame();
}

function openDangerRerollChoice(danger) {
  const result = gameState.lastResult;
  const item = dangerRerollFormation(result);
  if (!item || !danger || !gameState.dangerDeck.length) return false;
  const dangerIndex = (result.dangers || []).lastIndexOf(danger);
  if (dangerIndex < 0) return false;
  gameState.operationChoice = {
    kind: "dangerRerollChoice",
    title: `${item.card.name}: 危険カード引き直し`,
    summary: item.effect,
    message: `${item.card.name} の隊列効果で、${danger.name} の効果を発動する前に危険カードを1枚引き直せます。`,
    sourceType: "formation",
    sourceCard: item.card,
    sourceName: item.card.name,
    partyIndex: item.partyIndex,
    danger,
    dangerIndex,
  };
  addGameLog(`${currentPlayer().name}: ${item.card.name} の隊列効果で ${danger.name} の引き直しを確認`);
  renderGame();
  return true;
}

function replaceQuestDangerAt(index, replacement) {
  const previous = gameState.lastResult;
  if (!previous || !replacement || index < 0) return null;
  const previousEntries = previous.partyEntries || [];
  const dangers = [...(previous.dangers || [])];
  dangers[index] = replacement;
  const next = evaluateQuestWithParty(previous.quest, previous.party, dangers, {
    temporaryStatNullifies: previous.temporaryStatNullifies || [],
    processedDangerAutomationKeys: previous.processedDangerAutomationKeys || [],
    forcedQuestResult: previous.forcedQuestResult || null,
  });
  next.partyEntries = previousEntries;
  next.playerIndex = previous.playerIndex ?? gameState.active;
  next.questSource = previous.questSource;
  next.questPublicIndex = previous.questPublicIndex;
  next.questFinalized = false;
  next.dangerCountAdjustment = previous.dangerCountAdjustment || 0;
  next.hiddenQuestDangerReductionApplied = previous.hiddenQuestDangerReductionApplied || null;
  next.dangerCountReductionApplied = previous.dangerCountReductionApplied || [];
  gameState.lastResult = next;
  syncFormationEffectState(next);
  return next;
}

function confirmDangerRerollChoice(reroll) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerRerollChoice") return;
  const player = currentPlayer();
  const original = gameState.lastResult?.dangers?.[config.dangerIndex] || config.danger;
  gameState.operationChoice = null;
  if (!reroll) {
    addGameLog(`${player.name}: ${config.sourceName} の隊列効果 - ${original?.name || "危険カード"} をこのまま処理`);
    processRevealedQuestDanger(original);
    return;
  }
  const replacement = draw(gameState.dangerDeck);
  if (!replacement) {
    addGameLog(`${player.name}: ${config.sourceName} の隊列効果 - 引き直そうとしたが危険山札がありません`);
    processRevealedQuestDanger(original);
    return;
  }
  gameState.dangerDiscard.push(replacement);
  replaceQuestDangerAt(config.dangerIndex, replacement);
  addGameLog(`${player.name}: ${config.sourceName} の隊列効果 - ${original.name} を引き直し、${replacement.name} を公開`);
  processRevealedQuestDanger(replacement);
}

function confirmDangerFormationSwap() {
  const config = gameState.operationChoice;
  const result = gameState.lastResult;
  if (!config || config.kind !== "dangerFormationSwap" || !result?.partyEntries?.length) return;
  const lastIndex = result.partyEntries.length - 1;
  if (lastIndex > 0) {
    [result.partyEntries[0], result.partyEntries[lastIndex]] = [result.partyEntries[lastIndex], result.partyEntries[0]];
    refreshQuestPartyFromEntries(result);
    reevaluateLastQuestResult();
    addGameLog(`${config.sourceName || "混乱"}: 隊列の先頭と最後尾を入れ替え`);
  } else {
    addGameLog(`${config.sourceName || "混乱"}: 入れ替える隊列がありません`);
  }
  gameState.operationChoice = null;
  renderGame();
}

function confirmHandAdventurerToAnyDiscard() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "handAdventurerToAnyDiscard") return;
  const handIndex = selectedOperationRadioValue();
  const destinationPlayerIndex = Number($("#operationDestinationPlayer")?.value ?? gameState.active);
  const source = currentPlayer();
  const destination = gameState.players[destinationPlayerIndex] || source;
  const card = source.hand[handIndex];
  if (!card || card.cardType !== "adventurer") {
    addGameLog(`${config.sourceName}: 手札の冒険者カードを選択してください`);
    renderOperationChoiceModal();
    return;
  }
  source.hand.splice(handIndex, 1);
  destination.discard.push(card);
  addGameLog(`${source.name}: ${config.sourceName} の処理 - ${card.name}を${destination.name}の捨て札へ`);
  gameState.operationChoice = null;
  renderGame();
}

function nextDangerInterruptionStage(config) {
  const currentIndex = DANGER_INTERRUPTION_ORDER.indexOf(config.stage);
  for (let index = currentIndex + 1; index < DANGER_INTERRUPTION_ORDER.length; index += 1) {
    const stage = DANGER_INTERRUPTION_ORDER[index];
    if (stageInterventions(config.interventions || [], stage).length > 0) return stage;
  }
  return null;
}

function finishDangerInterruption(config) {
  const context = config.context;
  gameState.operationChoice = null;
  gameState.dangerInterruption = null;
  const appliedLogs = applyDangerResolutionContext(context);
  const finalAction = context.cancelled ? "無効化済み" : dangerActionLabel(context.kind);
  addGameLog(
    `${context.source}: ${context.danger.name} の割り込み確認完了 - 最終処理 ${finalAction} / 対象 ${
      context.targets.map((target) => target.card.name).join("、") || "なし"
    }${appliedLogs.length ? `（${appliedLogs.join("、")}）` : ""}`,
  );
  if (context.temporaryStatNullify) {
    addGameLog(`${context.source}: 能力無効化はクエスト判定中の一時補正として扱います（カード本体の能力値は変更しません）`);
  }
  if (!context.cancelled && context.pendingPartyReplacement && context.kind === "leave") {
    openPartyReplacementChoice(context.pendingPartyReplacement);
  }
  renderGame();
}

function confirmDangerIntervention(apply) {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerInterruption") return;
  const candidates = stageInterventions(config.interventions || [], config.stage);
  const selected = selectedOperationRadioValue();

  if (apply && (selected == null || !candidates[selected])) {
    addGameLog(`${config.title || "危険割り込み"}: 効果を選択してください`);
    renderOperationChoiceModal();
    return;
  }

  if (apply) {
    const item = candidates[selected];
    const applied = applyDangerInterventionItem(config.context, item);
    if (!applied) {
      renderOperationChoiceModal();
      return;
    }
    if (item.limited) gameState.usedFormationEffects.add(formationUseKey(item.partyIndex));
  }

  const nextStage = nextDangerInterruptionStage(config);
  if (nextStage) {
    gameState.operationChoice = { ...config, stage: nextStage };
    renderGame();
    return;
  }
  finishDangerInterruption(config);
}

function applyDangerInterventionItem(context, item) {
  const label = DANGER_INTERRUPTION_LABELS[item.interventionKind] || item.interventionKind;
  if (item.interventionKind === "targetChange") {
    const targetIndex = Number($("#dangerInterventionTargetSelect")?.value ?? -1);
    const changedTarget = partyTargetByIndex(context.result, targetIndex);
    if (changedTarget) {
      if (formationEffectRequiresDifferentDestination(item.effect || "") && changedTarget.partyIndex === item.partyIndex) {
        addGameLog(`${context.source}: ${item.card.name} の${label}は別の冒険者を選んでください`);
        return false;
      }
      context.targets = [changedTarget];
      addGameLog(`${context.source}: ${item.card.name} の${label}により対象を ${changedTarget.card.name} に変更`);
    } else {
      addGameLog(`${context.source}: ${item.card.name} の${label}は変更先を取得できませんでした`);
      return false;
    }
    return true;
  }
  if (item.interventionKind === "exileAsLeave") {
    const target = partyTargetByIndex(context.result, item.partyIndex);
    if (!target || !context.targets.some((current) => current.partyIndex === item.partyIndex)) {
      addGameLog(`${context.source}: ${item.card.name} の${label}は対象外です`);
      return false;
    }
    context.targetKindOverrides = context.targetKindOverrides || {};
    context.targetKindOverrides[item.partyIndex] = "leave";
    addGameLog(`${context.source}: ${item.card.name} の${label}により ${target.card.name} は離脱扱い`);
    return true;
  }
  if (item.interventionKind === "substitute") {
    const substituteTarget = partyTargetByIndex(context.result, item.partyIndex);
    if (substituteTarget) {
      if (formationEffectReplacesSelfWithHandAdventurer(item.effect || "")) {
        context.pendingPartyReplacement = {
          partyIndex: item.partyIndex,
          sourceCardId: item.card.id,
          sourceCardName: item.card.name,
          effect: item.effect,
        };
        addGameLog(`${context.source}: ${item.card.name} の${label}により離脱後の交代冒険者を選択可能`);
        return true;
      }
      context.targets = [substituteTarget];
      addGameLog(`${context.source}: ${item.card.name} の${label}により対象を身代わりカードに固定`);
    } else {
      addGameLog(`${context.source}: ${item.card.name} の${label}は身代わり対象を取得できませんでした`);
      return false;
    }
    return true;
  }
  if (item.interventionKind === "nullify") {
    context.cancelled = true;
    if (isCelesPartyLeaveExileShieldEffect(item.effect || "") && context.result) {
      context.result.partyLeaveExileShield = {
        sourceCardId: item.card.id,
        sourceName: item.card.name,
      };
      addGameLog(
        `${context.source}: ${item.card.name} の${label}により ${context.danger.name} の対象効果を無効化。このクエスト中、パーティの離脱・除外を無効化`,
      );
      return true;
    }
    addGameLog(`${context.source}: ${item.card.name} の${label}により ${context.danger.name} の対象効果を無効化`);
    return true;
  }
  return false;
}

function confirmDangerTargetChoice() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerTargetChoice") return;
  const selected = selectedOperationRadioValue();
  const target = config.context.targets?.[selected];
  if (!target) {
    addGameLog(`${config.context.danger.name}: 対象を選択してください`);
    renderOperationChoiceModal();
    return;
  }
  config.context.targets = [target];
  finishDangerInterruption(config);
}

function confirmPartyReplacementAdventurer() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "partyReplacementAdventurer") return;
  const handIndex = selectedOperationRadioValue();
  const pending = config.pending || {};
  const card = insertHandAdventurerIntoQuestParty(handIndex, pending.partyIndex);
  if (!card) {
    addGameLog(`${pending.sourceCardName || "交代効果"}: クエスト参加中ではない手札の冒険者を選んでください`);
    renderOperationChoiceModal();
    return;
  }
  addGameLog(`${pending.sourceCardName}: ${card.name} が代わりに隊列へ参加`);
  gameState.operationChoice = null;
  gameState.dangerInterruption = null;
  gameState.questModalOpen = true;
  renderGame();
}

function skipPartyReplacementAdventurer() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "partyReplacementAdventurer") return;
  addGameLog(`${config.pending?.sourceCardName || "交代効果"}: 交代冒険者を参加させませんでした`);
  gameState.operationChoice = null;
  gameState.dangerInterruption = null;
  renderGame();
}

function skipDangerTargetChoice() {
  const config = gameState.operationChoice;
  if (!config || config.kind !== "dangerTargetChoice") return;
  const context = config.context;
  const condition = `${context.danger.automationCondition || ""} ${context.danger.effect || ""}`;
  context.cancelled = true;
  if (condition.includes("除外しない場合") && gameState.lastResult) {
    gameState.lastResult.forcedQuestResult = "failure";
    gameState.lastResult.success = false;
    addGameLog(`${context.danger.name}: 除外しないためクエストを失敗に変更`);
  }
  finishDangerInterruption(config);
}

function skipOperationChoice() {
  const config = gameState.operationChoice;
  if (!config) return;
  if (config.markUsedOnSkip) markOperationUsed(config.sourceIndex, config.sourceCard);
  addGameLog(`${currentPlayer().name}: ${config.sourceName} の任意処理をスキップ`);
  gameState.operationChoice = null;
  if (gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
  renderGame();
}

function filteredCards() {
  const q = viewerState.query.trim().toLowerCase();
  return allCards.filter((card) => {
    if (viewerState.type !== "all" && card.cardType !== viewerState.type) return false;
    if (viewerState.rank !== "all" && card.rank !== viewerState.rank) return false;
    if (
      viewerState.dangerAutomation !== "all" &&
      (card.cardType !== "danger" || card.automationMode !== viewerState.dangerAutomation)
    ) {
      return false;
    }
    if (q && !textOf(card).includes(q)) return false;
    return true;
  });
}

function renderCards() {
  const cards = filteredCards();
  const counts = new Map();
  for (const card of allCards) counts.set(card.cardType, (counts.get(card.cardType) || 0) + 1);
  stats.innerHTML = "";
  const total = document.createElement("span");
  total.className = "statPill";
  total.textContent = `表示 ${cards.length} / 全${allCards.length}`;
  stats.append(total);
  for (const [type, label] of Object.entries(TYPE_LABELS)) {
    const pill = document.createElement("span");
    pill.className = "statPill";
    pill.textContent = `${label} ${counts.get(type) || 0}`;
    stats.append(pill);
  }
  grid.innerHTML = "";
  for (const card of cards) grid.append(createCardNode(card, { boardArt: "list" }));
}

function parseRequirement(value) {
  if (value == null || value === "") return 0;
  const match = String(value).match(/-?\d+/);
  return match ? Number(match[0]) : 0;
}

function normalizeStatKey(stat) {
  const text = stat || "";
  if (text.includes("武力") || text === "power") return "power";
  if (text.includes("知力") || text === "intellect") return "intellect";
  if (text.includes("技巧") || text === "skill") return "skill";
  return null;
}

function cardStatForQuest(card, key, index, temporaryStatNullifies = []) {
  const blocked = temporaryStatNullifies.some((item) => {
    const statKey = normalizeStatKey(item.stat);
    const targetMatches = item.cardId != null || item.card != null
      ? item.cardId === card.id || item.card === card
      : item.partyIndex === index;
    return (
      statKey === key &&
      targetMatches
    );
  });
  return blocked ? 0 : Number(card[key] || 0);
}

function partyTotals(cards, temporaryStatNullifies = []) {
  return cards.reduce(
    (totals, card, index) => ({
      power: totals.power + cardStatForQuest(card, "power", index, temporaryStatNullifies),
      intellect: totals.intellect + cardStatForQuest(card, "intellect", index, temporaryStatNullifies),
      skill: totals.skill + cardStatForQuest(card, "skill", index, temporaryStatNullifies),
      leadership: totals.leadership + Number(card.leadership || 0),
    }),
    { power: 0, intellect: 0, skill: 0, leadership: 0 },
  );
}

function evaluateQuestWithParty(quest, party, danger = null, options = {}) {
  const dangers = Array.isArray(danger) ? danger.filter(Boolean) : danger ? [danger] : [];
  const temporaryStatNullifies = options.temporaryStatNullifies || [];
  const totals = partyTotals(party, temporaryStatNullifies);
  const checks = [
    ["武力", totals.power, parseRequirement(quest.powerReq)],
    ["知力", totals.intellect, parseRequirement(quest.intellectReq)],
    ["技巧", totals.skill, parseRequirement(quest.skillReq)],
  ];
  const rawSuccess = checks.every(([, actual, required]) => actual >= required);
  const success =
    options.forcedQuestResult === "success" ? true : options.forcedQuestResult === "failure" ? false : rawSuccess;
  const effects = [];
  for (const [index, card] of party.entries()) {
    if (card.formationEffect) {
      effects.push(`隊列${index + 1}: ${card.name} / ${card.formationKeyword || "隊列効果"} - ${card.formationEffect}`);
    }
    if (card.operationEffect) effects.push(`運営: ${card.name} - ${card.operationEffect}`);
  }
  for (const item of dangers) effects.push(`危険: ${item.name} - ${item.effect || ""}`);
  if (quest.rewardEffect) effects.push(`報酬: ${quest.name} - ${quest.rewardEffect}`);
  if (quest.specialCondition && quest.specialCondition !== "なし") effects.push(`特殊条件: ${quest.specialCondition}`);
  return {
    quest,
    party,
    danger: dangers[0] || null,
    dangers,
    temporaryStatNullifies,
    processedDangerAutomationKeys: options.processedDangerAutomationKeys || [],
    forcedQuestResult: options.forcedQuestResult || null,
    totals,
    checks,
    success,
    effects,
  };
}

function renderEvaluation(result) {
  if (!result) {
    return `<div class="emptyState small">クエストに挑戦すると結果が表示されます</div>`;
  }
  const statusClass = result.success ? "success" : "failure";
  const dangerLimit = questDangerCount(result.quest, result);
  const drawnDangers = result.dangers || [];
  const dangerComplete = drawnDangers.length >= dangerLimit;
  const statusText = dangerComplete ? (result.success ? "成功" : "失敗") : "危険処理中";
  const checkText = result.checks.map(([label, actual, required]) => `${label} ${actual}/${required}`).join("　");
  return `
    <div class="resultBanner ${dangerComplete ? (result.success ? "success" : "failure") : "pending"}">
      <strong>${statusText}</strong>
      <span>${checkText}</span>
    </div>
    <div class="resultMetrics">
      <span>人数 ${result.party.length}/7</span>
      <span>統率合計 ${result.totals.leadership}</span>
      <span>VP ${result.quest.vp ?? "-"}</span>
      <span>危険 ${result.dangers?.length || 0}/${dangerLimit}</span>
    </div>
    <dl class="resultDetails">
      <dt>クエスト</dt><dd>${escapeHtml(result.quest.name)} / ${escapeHtml(result.quest.questType)} / ${escapeHtml(result.quest.requirementText)}</dd>
      <dt>危険カード</dt><dd>${
        result.dangers?.length
          ? result.dangers.map((item) => `${escapeHtml(item.name)} / ${escapeHtml(item.dangerType || "-")} / ${escapeHtml(item.target || "-")}`).join("<br>")
          : "なし"
      }</dd>
    </dl>
    <div class="effectList">
      <h3>手動確認する効果</h3>
      ${
        result.effects.length
          ? `<ul>${result.effects.map((row) => `<li>${escapeHtml(row)}</li>`).join("")}</ul>`
          : `<p>確認対象の効果はありません</p>`
      }
    </div>
  `;
}

function renderQuestDangerRevealCard(danger, index, total) {
  const isLatest = index === total - 1;
  const artPath = cardArtPath(danger);
  const image = artPath
    ? `<img class="questDangerRevealImage" src="${escapeHtml(artPath)}" alt="${escapeHtml(danger.name)} イラスト" loading="lazy">`
    : `<div class="questDangerRevealPlaceholder"><span>危険</span><strong>イラスト未実装</strong></div>`;
  return `
    <article class="questDangerRevealCard ${isLatest ? "latest" : ""}">
      <div class="questDangerRevealArt">${image}</div>
      <div class="questDangerRevealText">
        <div class="detailHeaderLine">
          <span>${index + 1}枚目</span>
          <span>${escapeHtml(danger.dangerType || "危険")}</span>
          <span>${escapeHtml(danger.rank || "-")}</span>
        </div>
        <strong>${escapeHtml(danger.name)}</strong>
        <p>${escapeHtml(danger.effect || "効果なし")}</p>
      </div>
    </article>
  `;
}

function renderQuestShowcase(quest) {
  if (!quest) return "";
  const artPath = cardArtPath(quest);
  return `
    <div class="questShowcase">
      <div class="questShowcaseArt ${artPath ? "" : "missing"}">
        ${artPath ? `<img src="${escapeHtml(artPath)}" alt="">` : `<span>クエスト</span>`}
      </div>
      <div class="questShowcaseText">
        <span>${escapeHtml(quest.questType || "クエスト")}</span>
        <strong>${escapeHtml(quest.name || "クエスト")}</strong>
        <small>${escapeHtml([quest.requirementText, quest.vp != null ? `VP ${quest.vp}` : ""].filter(Boolean).join(" / "))}</small>
      </div>
    </div>
  `;
}

function formationAuraType(card) {
  const text = `${card?.formationKeyword || ""} ${card?.formationEffect || ""}`;
  if (!String(text).trim()) return "";
  if (/無効|受けない|離脱しない|身代わり|対象を|変更/.test(text)) return "guard";
  if (/危険|引き直|山札|確認|減ら/.test(text)) return "danger";
  if (/手札|ドロー|引く|参加|入れ替|代わり/.test(text)) return "tactics";
  if (/成功|VP|金|報酬|獲得/.test(text)) return "reward";
  return "support";
}

function portraitHasDebuff(card, partyIndex, result = gameState.lastResult) {
  const list = result?.temporaryStatNullifies || [];
  return list.some((item) => item.partyIndex === partyIndex || (card?.id && item.cardId === card.id));
}

function debuffLabel(card, partyIndex, result = gameState.lastResult) {
  const item = (result?.temporaryStatNullifies || []).find((entry) => entry.partyIndex === partyIndex || (card?.id && entry.cardId === card.id));
  return item?.stat ? `${item.stat}0` : "弱体";
}

function renderQuestPartyPortraits(entries, result = null) {
  const list = (entries || []).filter((entry) => entry?.card);
  if (!list.length) return "";
  return `
    <div class="questPartyPortraits" aria-label="挑戦する冒険者">
      ${list
        .map(({ card }, index) => {
          const position = index === 0 ? "先頭" : index === list.length - 1 ? "最後尾" : `${index + 1}番`;
          const auraType = formationAuraType(card);
          const debuffed = portraitHasDebuff(card, index, result);
          const artPath = cardArtPath(card);
          const classes = [
            "questPartyPortrait",
            artPath ? "" : "missing",
            auraType ? `hasAura aura-${auraType}` : "",
            debuffed ? "debuffed" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `
            <div class="${classes}" title="${escapeHtml(card.formationEffect || "隊列効果なし")}">
              ${artPath ? `<img src="${escapeHtml(artPath)}" alt="">` : `<span>${escapeHtml(card.name?.slice(0, 2) || "冒険")}</span>`}
              <small>${escapeHtml(position)}</small>
              ${auraType ? `<em>${escapeHtml(card.formationKeyword || "隊列")}</em>` : ""}
              ${debuffed ? `<b>${escapeHtml(debuffLabel(card, index, result))}</b>` : ""}
              <strong>${escapeHtml(card.name || "冒険者")}</strong>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function drawDangerForQuestModal(options = {}) {
  if (!requireOnlineTurn()) return;
  if (!gameState.lastResult || gameState.lastResult.questFinalized) return;
  const limit = questDangerCount(gameState.lastResult.quest, gameState.lastResult);
  const existing = gameState.lastResult.dangers || [];
  if (existing.length >= limit) {
    addGameLog("このクエストで引く危険カード枚数は上限に達しています");
    renderGame();
    return;
  }
  if (!options?.skipPreDangerFormation && openPreDangerDeckPlacementFormation()) return;
  const danger = draw(gameState.dangerDeck);
  if (!danger) {
    addGameLog("危険カード山札がありません");
    renderGame();
    return;
  }
  const previous = gameState.lastResult;
  const previousEntries = previous.partyEntries || [];
  gameState.dangerDiscard.push(danger);
  gameState.lastResult = evaluateQuestWithParty(previous.quest, previous.party, [...existing, danger], {
    temporaryStatNullifies: previous.temporaryStatNullifies || [],
    processedDangerAutomationKeys: previous.processedDangerAutomationKeys || [],
  });
  gameState.lastResult.partyEntries = gameState.lastResult.party.map((card, index) => ({
    card,
    handIndex: previousEntries[index]?.handIndex ?? index,
  }));
  gameState.lastResult.playerIndex = previous.playerIndex ?? gameState.active;
  gameState.lastResult.questSource = previous.questSource;
  gameState.lastResult.questPublicIndex = previous.questPublicIndex;
  gameState.lastResult.questFinalized = false;
  gameState.lastResult.dangerCountAdjustment = previous.dangerCountAdjustment || 0;
  gameState.lastResult.hiddenQuestDangerReductionApplied = previous.hiddenQuestDangerReductionApplied || null;
  syncFormationEffectState(gameState.lastResult);
  gameState.questModalOpen = true;
  addGameLog(`${currentPlayer().name}: クエスト処理で危険カード「${danger.name}」を公開`);
  if (!options?.skipDangerRerollFormation && openDangerRerollChoice(danger)) return;
  processRevealedQuestDanger(danger);
}

function moveQuestPartyCard(handIndex, destination) {
  const player = currentPlayer();
  const card = player.hand[handIndex];
  if (!card) {
    addGameLog("隊列カードが見つかりません。手札移動後は盤面を確認してください");
    renderGame();
    return;
  }
  player.hand.splice(handIndex, 1);
  player[destination].push(card);
  gameState.selectedHand = new Set();
  gameState.usedOperations = new Set();
  gameState.usedPassives = new Set();
  const label = destination === "discard" ? "離脱として捨て札" : "除外";
  addGameLog(`${player.name}: クエスト処理で「${card.name}」を${label}へ`);
  openPassiveWindow(destination === "discard" ? "leave" : "exile", card.name);
  gameState.questModalOpen = true;
  renderGame();
}

function logAbilityNullified(handIndex) {
  const player = currentPlayer();
  const card = player.hand[handIndex];
  addGameLog(`${player.name}: ${card?.name || "隊列カード"} の能力無効化を手動メモ`);
  openPassiveWindow("nullify", card?.name || "隊列カード");
  renderGame();
}

function questPartyEntryAt(partyIndex) {
  return gameState.lastResult?.partyEntries?.[partyIndex] || null;
}

function movePartyHandCard(partyIndex, destination) {
  const player = currentPlayer();
  const entry = questPartyEntryAt(partyIndex);
  const handIndex = entry?.handIndex;
  if (handIndex == null || player.hand[handIndex] !== entry.card) return null;
  const card = player.hand.splice(handIndex, 1)[0];
  if (destination === "deckTop") player.deck.unshift(card);
  else player[destination].push(card);
  gameState.lastResult.partyEntries.forEach((item) => {
    if (item.handIndex > handIndex) item.handIndex -= 1;
  });
  return card;
}

function refreshQuestPartyFromEntries(result = gameState.lastResult) {
  if (!result) return null;
  result.party = (result.partyEntries || []).map((entry) => entry.card);
  return result.party;
}

function reevaluateLastQuestResult() {
  const result = gameState.lastResult;
  if (!result) return null;
  const partyEntries = result.partyEntries || [];
  const party = partyEntries.map((entry) => entry.card);
  const next = evaluateQuestWithParty(result.quest, party, result.dangers || [], {
    temporaryStatNullifies: result.temporaryStatNullifies || [],
    processedDangerAutomationKeys: result.processedDangerAutomationKeys || [],
    forcedQuestResult: result.forcedQuestResult || null,
  });
  next.partyEntries = partyEntries;
  next.playerIndex = result.playerIndex ?? gameState.active;
  next.questSource = result.questSource;
  next.questPublicIndex = result.questPublicIndex;
  next.questFinalized = result.questFinalized;
  next.dangerCountAdjustment = result.dangerCountAdjustment || 0;
  next.hiddenQuestDangerReductionApplied = result.hiddenQuestDangerReductionApplied || null;
  gameState.lastResult = next;
  syncFormationEffectState(next);
  return next;
}

function moveDangerTargetToDestination(target, destination) {
  const result = gameState.lastResult;
  const player = currentPlayer();
  if (!result || !target) return null;
  const partyIndex = target.partyIndex;
  const entry = result.partyEntries?.[partyIndex];
  if (!entry) return null;
  const handIndex = entry.handIndex;
  const card = entry.card;
  if (handIndex != null && player.hand[handIndex] === card) {
    player.hand.splice(handIndex, 1);
    if (destination === "discard" || destination === "exile") player[destination].push(card);
    result.partyEntries.forEach((item) => {
      if (item.handIndex > handIndex) item.handIndex -= 1;
    });
  } else if (destination === "discard" || destination === "exile") {
    player[destination].push(card);
  }
  result.partyEntries.splice(partyIndex, 1);
  refreshQuestPartyFromEntries(result);
  return card;
}

function applyDeckAdventurerJoinAfterDanger(card, partyIndex) {
  const effect = card?.formationEffect || "";
  if (!formationEffectRevealsDeckAdventurer(effect)) return null;
  const result = gameState.lastResult;
  const player = currentPlayer();
  if (!result || !player) return null;
  const revealed = drawPlayerDeckCard(player);
  if (!revealed) return `${card.name}: 山札がないため追加参加なし`;
  if (revealed.cardType !== "adventurer") {
    player.discard.push(revealed);
    return `${card.name}: 山札から ${revealed.name} を公開（冒険者ではないため捨て札）`;
  }
  player.hand.push(revealed);
  const handIndex = player.hand.length - 1;
  const nextIndex = Math.max(0, Math.min(Number(partyIndex || 0), result.partyEntries?.length ?? 0));
  result.partyEntries = result.partyEntries || [];
  result.partyEntries.splice(nextIndex, 0, { card: revealed, handIndex });
  refreshQuestPartyFromEntries(result);
  return `${card.name}: 山札から ${revealed.name} を公開し隊列${nextIndex + 1}番目に参加`;
}

function participatingHandIndexes(result = gameState.lastResult) {
  return new Set((result?.partyEntries || []).map((entry) => entry.handIndex).filter((index) => Number.isInteger(index)));
}

function partyReplacementCandidates(result = gameState.lastResult) {
  const player = currentPlayer();
  const participating = participatingHandIndexes(result);
  return player.hand
    .map((card, handIndex) => ({ card, handIndex }))
    .filter(({ card, handIndex }) => card?.cardType === "adventurer" && !participating.has(handIndex));
}

function openPartyReplacementChoice(pending) {
  const candidates = partyReplacementCandidates();
  gameState.operationChoice = {
    kind: "partyReplacementAdventurer",
    title: `${pending.sourceCardName}: 交代冒険者選択`,
    summary: pending.effect || "",
    message: `${pending.sourceCardName} が離脱しました。手札から、現在クエストに参加していない冒険者を1人選んで同じ位置に参加させられます。`,
    pending,
  };
  if (!candidates.length) {
    addGameLog(`${pending.sourceCardName}: 交代できる手札の冒険者がありません`);
  }
}

function insertHandAdventurerIntoQuestParty(handIndex, partyIndex) {
  const result = gameState.lastResult;
  const player = currentPlayer();
  const card = player.hand[handIndex];
  if (!result || !card || card.cardType !== "adventurer") return null;
  if (participatingHandIndexes(result).has(handIndex)) return null;
  const entry = { card, handIndex };
  const nextIndex = Math.max(0, Math.min(Number(partyIndex || 0), result.partyEntries?.length ?? 0));
  result.partyEntries = result.partyEntries || [];
  result.partyEntries.splice(nextIndex, 0, entry);
  refreshQuestPartyFromEntries(result);
  reevaluateLastQuestResult();
  return card;
}

function applyAfterQuestParticipantExile(result) {
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  if (!modifiers.afterQuestExileParticipants || !result?.partyEntries?.length) return [];
  modifiers.afterQuestExileParticipants = false;
  const logs = [];
  const targets = result.partyEntries.map((entry, partyIndex) => ({
    partyIndex,
    card: entry.card,
    handIndex: entry.handIndex,
  }));
  for (const target of targets.sort((a, b) => b.partyIndex - a.partyIndex)) {
    const moved = moveDangerTargetToDestination(target, "exile");
    if (moved) logs.push(`${moved.name}を除外`);
  }
  reevaluateLastQuestResult();
  return logs;
}

function applyDangerResolutionContext(context) {
  const result = gameState.lastResult;
  if (!result || !context || context.applied) return [];
  context.applied = true;
  const logs = [];
  if (context.cancelled) {
    logs.push(`${context.danger.name} の対象効果を無効化`);
    return logs;
  }
  const celesShield = celesPartyLeaveExileShield(result);
  if (celesShield && dangerContextIncludesLeaveExile(context)) {
    logs.push(`${celesShield.sourceName} により離脱・除外を無効化`);
    return logs;
  }

  const targets = uniqueDangerTargets(context.targets || []).sort((a, b) => b.partyIndex - a.partyIndex);
  if (context.kind === "leave" || context.kind === "exile") {
    for (const target of targets) {
      const targetKind = context.targetKindOverrides?.[target.partyIndex] || context.kind;
      const destination = targetKind === "leave" ? "discard" : "exile";
      const moved = moveDangerTargetToDestination(target, destination);
      if (moved) {
        logs.push(`${moved.name} を${targetKind === "leave" ? "離脱" : "除外"}`);
        const deckJoinLog = applyDeckAdventurerJoinAfterDanger(moved, target.partyIndex);
        if (deckJoinLog) logs.push(deckJoinLog);
      }
    }
    reevaluateLastQuestResult();
    if (targets.length) openPassiveWindow(context.kind === "leave" ? "leave" : "exile", context.danger.name);
    return logs;
  }

  if (context.kind === "nullifyAbility") {
    const stat = context.danger.automationStat || "能力";
    result.temporaryStatNullifies = result.temporaryStatNullifies || [];
    for (const target of targets) {
      result.temporaryStatNullifies.push({
        card: target.card,
        cardId: target.card.id,
        partyIndex: target.partyIndex,
        stat,
        source: context.danger.id,
      });
      logs.push(`${target.card.name} の${stat}を判定中0扱い`);
    }
    reevaluateLastQuestResult();
    if (targets.length) openPassiveWindow("nullify", context.danger.name);
    return logs;
  }

  if (context.kind === "mixed") {
    const effect = context.danger.effect || "";
    const modifiers = gameState.turnModifiers || createTurnModifiers();
    const exileDestination = modifiers.exileAsLeave ? "discard" : "exile";
    const leaveDestination = modifiers.leaveAsExile ? "exile" : "discard";
    if (effect.includes("2番目") && effect.includes("除外")) {
      const partyIndex = 1;
      const moved = moveDangerTargetToDestination(partyTargetByIndex(result, 1), exileDestination);
      if (moved) {
        logs.push(`${moved.name} を${exileDestination === "discard" ? "離脱" : "除外"}`);
        const deckJoinLog = applyDeckAdventurerJoinAfterDanger(moved, partyIndex);
        if (deckJoinLog) logs.push(deckJoinLog);
      }
    }
    refreshQuestPartyFromEntries(result);
    if (effect.includes("最後尾") && effect.includes("離脱")) {
      const partyIndex = result.party.length - 1;
      const moved = moveDangerTargetToDestination(partyTargetByIndex(result, partyIndex), leaveDestination);
      if (moved) {
        logs.push(`${moved.name} を${leaveDestination === "exile" ? "除外" : "離脱"}`);
        const deckJoinLog = applyDeckAdventurerJoinAfterDanger(moved, partyIndex);
        if (deckJoinLog) logs.push(deckJoinLog);
      }
    }
    reevaluateLastQuestResult();
    if (logs.length) openPassiveWindow("danger", context.danger.name);
    return logs;
  }

  if ((context.danger.automationAction || "").includes("自動成功")) {
    result.forcedQuestResult = "success";
    result.success = true;
    logs.push("クエストを成功に変更");
    return logs;
  }

  logs.push(`${context.danger.name} は自動適用対象外のためログ記録のみ`);
  return logs;
}

function moveQuestCardFromDiscardToDeckTop(quest) {
  const player = currentPlayer();
  const index = player.discard.lastIndexOf(quest);
  if (index < 0) return false;
  player.discard.splice(index, 1);
  player.deck.unshift(quest);
  return true;
}

function findPublicQuestIndex(quest, preferredIndex = null) {
  const byReference = gameState.publicQuests.indexOf(quest);
  if (byReference >= 0) return byReference;
  if (preferredIndex != null && gameState.publicQuests[preferredIndex]?.id === quest?.id) return preferredIndex;
  return gameState.publicQuests.findIndex((item) => item?.id === quest?.id);
}

function moveQuestFromPublicToQuestDeckBottom(quest) {
  const index = findPublicQuestIndex(quest);
  if (index < 0) return false;
  const [card] = gameState.publicQuests.splice(index, 1);
  if (!card) return false;
  gameState.questDeck.push(card);
  refillGameQuests();
  return true;
}

function movePendingHiddenFailureQuestToDeckBottom(result) {
  if (
    !result?.quest ||
    result.questSource !== "hidden" ||
    !result.pendingHiddenFailurePublication ||
    result.hiddenFailureQuestResolved
  ) {
    return false;
  }
  gameState.questDeck.push(result.quest);
  result.pendingHiddenFailurePublication = false;
  result.hiddenFailureQuestResolved = true;
  return true;
}

function applyFormationEffect(card, partyIndex) {
  const result = gameState.lastResult;
  const effect = card.formationEffect || "";
  const timing = gameState.passiveWindow?.timing;
  const logs = [];

  if (effect.includes("クエストは成功となる")) {
    result.forcedQuestResult = "success";
    result.success = true;
    logs.push("クエストを成功に変更");
  }
  if (effect.includes("クエストは失敗する")) {
    result.forcedQuestResult = "failure";
    result.success = false;
    logs.push("クエストを失敗に変更");
  }
  if (effect.includes("獲得したクエストを捨て札ではなく山札の一番上")) {
    logs.push(moveQuestCardFromDiscardToDeckTop(result.quest) ? "獲得クエストを山札の一番上へ移動" : "獲得クエストの移動対象なし");
  }
  if (
    effect.includes("クエストは公開せずに未公開クエスト山札の一番下") ||
    effect.includes("そのクエストを未公開クエスト山札の一番下")
  ) {
    const movedHidden = movePendingHiddenFailureQuestToDeckBottom(result);
    logs.push(
      movedHidden
        ? "未公開クエストを公開せずに未公開クエスト山札の一番下へ移動"
        : moveQuestFromPublicToQuestDeckBottom(result.quest)
          ? "クエストを公開クエストから未公開クエスト山札の一番下へ移動"
          : "未公開クエスト山札の一番下への移動対象なし",
    );
  }
  if (effect.includes("隊列の最後尾へ移動")) {
    const [cardItem] = result.party.splice(partyIndex, 1);
    const [entryItem] = result.partyEntries.splice(partyIndex, 1);
    result.party.push(cardItem);
    result.partyEntries.push(entryItem);
    logs.push("この冒険者を隊列の最後尾へ移動");
  }
  if (effect.includes("山札の一番上に戻")) {
    const moved = movePartyHandCard(partyIndex, "deckTop");
    logs.push(moved ? `${moved.name}を山札の一番上へ移動` : "山札の一番上への移動対象なし");
  }
  if (timing === "exile" && effect.includes("代わりに離脱")) {
    const moved = movePartyHandCard(partyIndex, "discard");
    logs.push(moved ? `${moved.name}を除外の代わりに離脱` : "離脱代替の移動対象なし");
  }
  if (effect.includes("代わりにこのカードを離脱")) {
    const moved = movePartyHandCard(partyIndex, "discard");
    logs.push(moved ? `${moved.name}を代わりに離脱` : "代わりに離脱する対象なし");
  }
  if (timing === "success" && effect.includes("次の手札を6枚")) {
    gameState.turnModifiers.nextHandSize = Math.max(Number(gameState.turnModifiers.nextHandSize || 0), 6);
    logs.push("次の手札を6枚に変更");
  }
  if (effect.includes("無効")) {
    logs.push("対象効果を無効化");
  }
  if (effect.includes("手札に冒険者がいれば")) {
    const candidates = currentPlayer().hand.filter((item) => item.cardType === "adventurer").map((item) => item.name);
    logs.push(`交代候補: ${candidates.length ? candidates.join("、") : "なし"}`);
  }
  if (effect.includes("危険カードを引く前に") || effect.includes("危険カード山札")) {
    logs.push(`危険カード山札の一番上: ${gameState.dangerDeck[0]?.name || "なし"}`);
  }

  return logs;
}

function useFormationEffect(partyIndex) {
  if (!requireOnlineTurn()) return;
  const result = gameState.lastResult;
  if (!result) return;
  const card = result.party[partyIndex];
  if (!canUseFormationEffect(card, partyIndex, result.party.length)) {
    addGameLog(`${currentPlayer().name}: ${card?.name || "隊列カード"} の隊列効果は現在の条件では使用できません`);
    renderGame();
    return;
  }
  if (formationEffectLimited(card)) gameState.usedFormationEffects.add(formationUseKey(partyIndex));
  const logs = applyFormationEffect(card, partyIndex);
  addGameLog(
    `${currentPlayer().name}: ${card.name} の隊列効果を使用 - ${card.formationKeyword || "隊列効果"} / ${
      card.formationEffect
    }${logs.length ? `（${logs.join("、")}）` : ""}`,
  );
  closePassiveWindow();
  gameState.questModalOpen = false;
  renderGame();
}

function renderQuestPartySelection(body, pending) {
  const title = $("#questModalTitle");
  if (title) title.textContent = "隊列選択";

  const player = currentPlayer();
  const { quest, source } = pending;
  const selectedEntries = selectedPartyEntries();
  const partyLimit = partyLeadershipLimit(selectedEntries);
  const leaderName = selectedEntries[0]?.card?.name || "未選択";
  const totals = partyTotals(selectedEntries.map((entry) => entry.card));
  const checkText = [
    `武力${totals.power}/${parseRequirement(quest.powerReq)}以上`,
    `知力${totals.intellect}/${parseRequirement(quest.intellectReq)}以上`,
    `技巧${totals.skill}/${parseRequirement(quest.skillReq)}以上`,
  ].join(" / ");
  const candidates = player.hand
    .map((card, handIndex) => ({ card, handIndex }))
    .filter(({ card }) => card?.cardType === "adventurer");

  const rows = candidates.length
    ? candidates
        .map(({ card, handIndex }) => {
          const used = gameState.usedOperations.has(handIndex);
          const checked = gameState.questPartySelection.includes(handIndex);
          const selectOrder = gameState.questPartySelection.indexOf(handIndex);
          const leadershipBlocked = !checked && !canAddQuestPartyMember(handIndex);
          const disabled = used || leadershipBlocked;
          const statusText = used
            ? "運営効果使用済みのため隊列不可"
            : leadershipBlocked
              ? "現在の統率上限では参加不可"
              : escapeHtml(card.formationEffect || "隊列効果なし");
          return `
            <label class="questPartySelectRow ${disabled ? "disabled" : ""}">
              <input type="checkbox" data-quest-party="${handIndex}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
              <span class="questPartySelectMain">
                <strong>${checked ? `${selectOrder + 1}. ` : ""}${escapeHtml(card.name)}${selectOrder === 0 ? " / 先頭" : ""}${card.leadership != null ? ` (${card.leadership})` : ""}</strong>
                <span>${escapeHtml(card.rank || "-")} / ${card.power ?? 0}/${card.intellect ?? 0}/${card.skill ?? 0} / ${escapeHtml(card.formationKeyword || "隊列効果なし")}</span>
                <small>${statusText}</small>
              </span>
            </label>
          `;
        })
        .join("")
    : `<p class="mutedText">隊列に参加できる冒険者が手札にありません</p>`;

  body.innerHTML = `
    <div class="questModalSummary">
      ${renderQuestShowcase(quest)}
      ${renderQuestPartyPortraits(selectedEntries)}
      <div class="detailHeaderLine">
        <span>${source === "hidden" ? "未公開クエスト確認済み" : "公開クエスト"}</span>
        <span>${escapeHtml(quest.questType || "クエスト")}</span>
        <span>VP ${quest.vp ?? "-"}</span>
        <span>危険 ${questDangerCount(quest)}</span>
      </div>
      <dl class="resultDetails">
        <dt>クエスト</dt><dd>${escapeHtml(quest.name)}</dd>
        <dt>要求値</dt><dd>${escapeHtml(quest.requirementText || "-")}</dd>
        ${quest.specialCondition && quest.specialCondition !== "なし" ? `<dt>特殊条件</dt><dd>${escapeHtml(quest.specialCondition)}</dd>` : ""}
      </dl>
      <div class="resultBanner neutral">
        <strong>隊列 ${selectedEntries.length}/${partyLimit || "-"} / 先頭 ${escapeHtml(leaderName)}</strong>
        <span>${escapeHtml(checkText || "要求値なし")} / 統率合計 ${totals.leadership}</span>
      </div>
      <div class="buttonRow">
        <button type="button" id="confirmQuestPartyButton" ${selectedEntries.length === 0 && source !== "hidden" ? "disabled" : ""}>隊列確定して挑戦</button>
        ${source === "hidden" ? "" : `<button type="button" id="cancelQuestPartyButton">キャンセル</button>`}
      </div>
    </div>
    <section class="modalSection">
      <h3>手札から隊列を選択</h3>
      <div class="questPartySelectList">${rows}</div>
    </section>
  `;

  body.querySelectorAll("input[data-quest-party]").forEach((input) => {
    input.addEventListener("change", () => {
      const handIndex = Number(input.dataset.questParty);
      if (input.checked && !canAddQuestPartyMember(handIndex)) {
        input.checked = false;
        addGameLog("統率上限を超えるため、この冒険者は隊列に参加できません");
        renderQuestModal();
        return;
      }
      if (input.checked) gameState.questPartySelection.push(handIndex);
      else gameState.questPartySelection = gameState.questPartySelection.filter((index) => index !== handIndex);
      renderQuestModal();
    });
  });
  $("#confirmQuestPartyButton")?.addEventListener("click", confirmQuestChallenge);
  $("#cancelQuestPartyButton")?.addEventListener("click", cancelQuestPartySelection);
}

function renderQuestModal() {
  const modal = $("#questModal");
  const body = $("#questModalBody");
  if (!modal || !body) return;
  const pending = gameState.pendingQuest;
  const result = gameState.lastResult;
  modal.classList.toggle("hidden", !gameState.questModalOpen || (!pending && !result));
  modal.classList.toggle("sharedQuestModal", onlineState.connected && !canOperateOnline() && gameState.questModalOpen);
  if (!gameState.questModalOpen || (!pending && !result)) {
    body.innerHTML = "";
    return;
  }
  if (pending) {
    renderQuestPartySelection(body, pending);
    return;
  }

  const title = $("#questModalTitle");
  if (title) title.textContent = "クエスト処理";

  const dangerLimit = questDangerCount(result.quest, result);
  const drawnDangers = result.dangers || [];
  const dangerComplete = drawnDangers.length >= dangerLimit;
  const waitingDangerResolution = Boolean(gameState.operationChoice || gameState.dangerInterruption);
  const onlineLocked = !canOperateOnline();
  const statusText = dangerComplete ? (result.success ? "成功" : "失敗") : "危険処理中";
  const doneButtonText = result.questFinalized && gameState.passiveWindow ? "隊列効果を使わず閉じる" : dangerComplete ? "結果確定" : "危険カード未処理";
  const checkText = result.checks.map(([label, actual, required]) => `${label} ${actual}/${required}`).join(" / ");
  const eligibleFormationCount = result.party.filter((card, index) => canUseFormationEffect(card, index, result.party.length)).length;
  const passiveNotice = gameState.passiveWindow
    ? `<div class="operationChoiceNote">使用可能な隊列効果: ${eligibleFormationCount}件</div>`
    : "";
  const partyRows = (result.partyEntries || result.party.map((card, index) => ({ card, handIndex: index })))
    .map(({ card, handIndex }, index) => {
      const canUseFormation = canUseFormationEffect(card, index, result.party.length);
      const positionLabel = index === 0 ? "先頭" : index === result.party.length - 1 ? "最後尾" : "隊列内";
      return `
        <div class="questPartyRow">
          <div>
            <strong>${index + 1}. ${escapeHtml(card.name)} / ${positionLabel}</strong>
            <span>${escapeHtml(card.rank || "-")} / 武${card.power} 知${card.intellect} 技${card.skill} / 統${card.leadership}</span>
            ${card.formationEffect ? `<p>${escapeHtml(card.formationKeyword || "隊列効果")}: ${escapeHtml(card.formationEffect)}</p>` : `<p>隊列効果なし</p>`}
          </div>
          <div class="questPartyActions">
            ${
              canUseFormation
                ? `<button type="button" data-action="quest-formation" data-party="${index}">隊列効果</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");

  body.innerHTML = `
    <div class="questModalSummary">
      ${renderQuestShowcase(result.quest)}
      ${renderQuestPartyPortraits(result.partyEntries || result.party.map((card, index) => ({ card, handIndex: index })), result)}
      <div class="resultBanner ${dangerComplete ? (result.success ? "success" : "failure") : "pending"}">
        <strong>${statusText}</strong>
        <span>${escapeHtml(checkText)}</span>
      </div>
      <dl class="resultDetails">
        <dt>クエスト</dt><dd>${escapeHtml(result.quest.name)} / ${escapeHtml(result.quest.questType)} / ${escapeHtml(result.quest.requirementText)}</dd>
        <dt>危険カード</dt><dd>${
          drawnDangers.length
            ? drawnDangers.map((item) => `${escapeHtml(item.name)} / ${escapeHtml(item.effect || "")}`).join("<br>")
            : "未処理"
        }</dd>
      </dl>
      <div class="buttonRow">
        <button type="button" id="modalDrawDangerButton" ${
          onlineLocked || drawnDangers.length >= dangerLimit || waitingDangerResolution ? "disabled" : ""
        }>危険カードを引く ${drawnDangers.length}/${dangerLimit}</button>
        <button type="button" id="modalDoneButton" ${onlineLocked || waitingDangerResolution ? "disabled" : ""}>${
          doneButtonText
        }</button>
      </div>
      ${waitingDangerResolution ? `<div class="operationChoiceNote">危険カードの処理確認中です。解決してから次へ進みます。</div>` : ""}
      ${passiveNotice}
    </div>
    ${
      drawnDangers.length
        ? `<section class="modalSection questDangerRevealSection">
            <h3>公開された危険カード</h3>
            <div class="questDangerRevealList">
              ${drawnDangers.map((danger, index) => renderQuestDangerRevealCard(danger, index, drawnDangers.length)).join("")}
            </div>
          </section>`
        : ""
    }
    <section class="modalSection">
      <h3>隊列処理</h3>
      <div class="questPartyList">${partyRows}</div>
    </section>
    <section class="modalSection">
      <h3>確認する効果</h3>
      ${
        result.effects.length
          ? `<ul class="modalEffectList">${result.effects.map((row) => `<li>${escapeHtml(row)}</li>`).join("")}</ul>`
          : `<p class="mutedText">確認対象の効果はありません</p>`
      }
    </section>
  `;

  $("#modalDrawDangerButton").addEventListener("click", drawDangerForQuestModal);
  $("#modalDoneButton").addEventListener("click", finalizeQuestResult);
  body.querySelectorAll("button[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.action === "quest-formation") useFormationEffect(Number(button.dataset.party));
    });
  });
}

function addGameLog(text) {
  gameState.log.unshift(`${timeText()} ${text}`);
  gameState.log = gameState.log.slice(0, 80);
  if (onlineState.connected && !onlineState.applyingRemoteState) onlineState.localDirty = true;
}

function canChooseTurnAction(action) {
  return !gameState.gameEnded && currentReservationPlayerIndex() == null && (!gameState.turnAction || gameState.turnAction === action);
}

function chooseTurnAction(action) {
  if (!requireOnlineTurn()) return false;
  if (canChooseTurnAction(action)) {
    if (!gameState.turnAction) gameState.turnAction = action;
    return true;
  }
  addGameLog(
    `${currentPlayer().name}: このターンは「${TURN_ACTION_LABELS[gameState.turnAction] || gameState.turnAction}」を選択済みのため、${
      TURN_ACTION_LABELS[action] || action
    }はできません`,
  );
  renderGame();
  return false;
}

function turnActionSummary() {
  const reservation = reservationPhaseLabel();
  if (reservation) return `予約 ${reservation}`;
  return gameState.turnAction ? `アクション ${TURN_ACTION_LABELS[gameState.turnAction] || gameState.turnAction}` : "アクション 未選択";
}

function questProgressHint() {
  const result = gameState.lastResult;
  if (!result) return "";
  const limit = questDangerCount(result.quest, result);
  const drawn = (result.dangers || []).length;
  if (gameState.operationChoice || gameState.dangerInterruption) return "危険カードの確認処理を解決してください。";
  if (drawn < limit) return `危険カードを引いてください（${drawn}/${limit}）。`;
  if (!result.questFinalized) return "危険カードを処理済みです。結果確定を押してください。";
  if (gameState.passiveWindow) return "使用できる隊列効果があれば選び、なければ閉じてください。";
  return "クエスト処理は完了しています。必要なら次の操作後、ターン終了してください。";
}

function nextActionGuidance(onlineLocked) {
  const active = currentPlayer();
  if (gameState.gameEnded) {
    return {
      tone: "done",
      title: "ゲーム終了",
      detail: "結果と精算を確認してください。",
      steps: ["結果確認", "次のゲーム開始"],
    };
  }
  const reservationPlayer = currentReservationPlayerIndex();
  if (reservationPlayer != null) {
    const isLocalReservationPlayer = reservationPlayer === localPlayerIndex();
    return {
      tone: isLocalReservationPlayer ? "reservation" : "waiting",
      title: `${reservationPlayerName(reservationPlayer)}の予約フェーズ`,
      detail: isLocalReservationPlayer
        ? "市場カードを1枚選んで予約トークンを置いてください。予約者はそのカードを購入するときだけ1金安くなります。"
        : "逆順で予約トークンを置いています。予約されたカードは誰でも購入できます。",
      steps: ["市場カード選択", "予約トークン配置", "P1手番開始"],
    };
  }
  if (onlineLocked) {
    return {
      tone: "waiting",
      title: `${active?.name || "手番プレイヤー"}の手番です`,
      detail: "現在は操作待ちです。相手の購入、クエスト、ターン終了を確認してください。",
      steps: ["観戦", "ログ確認"],
    };
  }
  if (gameState.pendingQuest) {
    return {
      tone: "quest",
      title: "隊列を編成してください",
      detail: "手札の冒険者を選び、隊列確定でクエストに挑戦します。",
      steps: ["冒険者選択", "隊列確定"],
    };
  }
  if (gameState.questModalOpen && gameState.lastResult) {
    return {
      tone: "quest",
      title: "クエスト処理中",
      detail: questProgressHint(),
      steps: ["危険処理", "結果確定", "隊列効果"],
    };
  }
  if (gameState.operationChoice || gameState.interferenceShieldChoice) {
    return {
      tone: "choice",
      title: "選択処理があります",
      detail: "表示中の確認モーダルを解決してから次の操作へ進んでください。",
      steps: ["対象選択", "確定"],
    };
  }
  if (gameState.turnAction === "buy") {
    return {
      tone: "buy",
      title: "購入アクション中",
      detail: gameState.marketRefreshUsed
        ? "市場からカードを購入できます。終わったらターン終了してください。"
        : "カード購入、または購入アクション内の市場1枚更新ができます。",
      steps: ["市場1枚更新", "カード購入", "ターン終了"],
    };
  }
  if (gameState.turnAction === "quest") {
    return {
      tone: "quest",
      title: "クエストアクション後",
      detail: "このターンのクエスト行動は選択済みです。クエスト挑戦後は運営効果を使用できないため、ターン終了してください。",
      steps: ["ターン終了"],
    };
  }
  return {
    tone: "ready",
    title: `${active?.name || "あなた"}の手番です`,
    detail: "購入かクエスト挑戦を選べます。手札の運営効果も必要なタイミングで使用できます。",
    steps: ["運営効果", "購入", "クエスト挑戦", "ターン終了"],
  };
}

function renderTurnGuidance(onlineLocked) {
  const guidance = nextActionGuidance(onlineLocked);
  return `
    <div class="turnGuidance ${escapeHtml(guidance.tone)}">
      <div>
        <strong>${escapeHtml(guidance.title)}</strong>
        <span>${escapeHtml(guidance.detail)}</span>
      </div>
      <div class="turnStepList">
        ${guidance.steps.map((step, index) => `<span>${index + 1}. ${escapeHtml(step)}</span>`).join("")}
      </div>
    </div>
  `;
}

function renderHandDockControls() {
  const handZone = $("#handArea")?.closest(".handZone");
  if (!handZone) return;
  handZone.classList.add("handDockReady");
  handZone.classList.toggle("handDockExpanded", localUiState.handDockExpanded);
  handZone.classList.toggle("handDockCollapsed", !localUiState.handDockExpanded);
  handZone.dataset.handDock = localUiState.handDockExpanded ? "expanded" : "collapsed";
  const isGameView = currentViewName() === "game";
  document.body.classList.toggle("handDockActive", isGameView);
  document.body.classList.toggle("handDockExpanded", isGameView && localUiState.handDockExpanded);
  document.body.classList.toggle("handDockCollapsed", isGameView && !localUiState.handDockExpanded);

  const header = handZone.querySelector(".zoneHeader");
  if (!header) return;
  let toggle = $("#handDockToggleButton");
  if (!toggle) {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "handDockToggleButton";
    toggle.className = "handDockToggleButton";
    toggle.addEventListener("click", () => {
      localUiState.handDockExpanded = !localUiState.handDockExpanded;
      renderGame();
    });
    header.append(toggle);
  }
  toggle.textContent = localUiState.handDockExpanded ? "手札を収納" : "手札を展開";
  toggle.setAttribute("aria-expanded", String(localUiState.handDockExpanded));
}

function showTurnPassNotice(player) {
  if (!player || gameState.gameEnded) return;
  const existing = document.querySelector(".turnPassNotice");
  existing?.remove();
  const notice = document.createElement("div");
  notice.className = "turnPassNotice";
  notice.innerHTML = `<span>次の手番</span><strong>${escapeHtml(player.name)}</strong>`;
  document.body.append(notice);
  window.setTimeout(() => notice.classList.add("shown"), 40);
  window.setTimeout(() => notice.classList.add("closing"), 1700);
  window.setTimeout(() => notice.remove(), 2200);
}

function processTurnPassNotice() {
  if (!gameState.started || !gameState.players?.length) return;
  const key = `${gameState.turn}:${gameState.active}`;
  if (!turnNoticeState.key) {
    turnNoticeState.key = key;
    return;
  }
  if (turnNoticeState.key === key) return;
  turnNoticeState.key = key;
  showTurnPassNotice(currentPlayer());
}

function starterCard(id, fallback) {
  return allCards.find((card) => card.id === id) || fallback;
}

function makeStarterDeck() {
  const starterAdv = starterCard("ADV-001", DATA.adventurers[0]);
  const guildMaster = starterCard("ADV-053", starterAdv);
  const starterOp = starterCard("OPR-001", DATA.operations[0]);
  return shuffle([
    starterAdv,
    starterAdv,
    starterAdv,
    starterAdv,
    guildMaster,
    starterOp,
    starterOp,
    starterOp,
    starterOp,
    starterOp,
  ]);
}

function drawCards(player, count) {
  for (let i = 0; i < count; i += 1) {
    if (player.deck.length === 0 && player.discard.length > 0) {
      player.deck = shuffle(player.discard);
      player.discard = [];
      addGameLog(`${player.name}: 捨て札を山札に戻してシャッフル`);
    }
    const card = draw(player.deck);
    if (card) player.hand.push(card);
  }
}

function drawPlayerDeckCard(player) {
  if (player.deck.length === 0 && player.discard.length > 0) {
    player.deck = shuffle(player.discard);
    player.discard = [];
    addGameLog(`${player.name}: 捨て札を山札に戻してシャッフル`);
  }
  return draw(player.deck);
}

function refreshAllMarketCards() {
  if (gameState.market.length > 0) gameState.marketDeck.push(...gameState.market);
  gameState.market = [];
  refillGameMarket();
}

function applyAllPlayersHandDiscardChoice(cardType, label, danger) {
  for (const player of gameState.players) {
    const playerIndex = gameState.players.indexOf(player);
    const candidates = player.hand
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => card.cardType === cardType);
    if (candidates.length === 0) {
      addGameLog(`${danger.name}: ${player.name} は${label}がないため手札公開で確認`);
      continue;
    }
    if (candidates.length === 1) {
      const [{ index, card }] = candidates;
      player.hand.splice(index, 1);
      player.discard.push(card);
      addGameLog(`${danger.name}: ${player.name} は${card.name}を捨て札へ`);
      continue;
    }
    gameState.dangerChoiceQueue.push({
      sourceIndex: null,
      sourceCard: danger,
      sourceName: danger.name,
      summary: danger.effect,
      title: `${danger.name}: ${player.name} の捨て札選択`,
      message: `${player.name} は${label}を1枚選んで捨て札に置きます。`,
      zone: "hand",
      destination: "discard",
      filterCardType: cardType,
      count: 1,
      postOnly: true,
      playerIndex,
    });
    addGameLog(`${danger.name}: ${player.name} は${label}1枚の選択が必要`);
  }
  if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
}

function applyAllPlayersDiscardOperationExile(danger) {
  for (const [playerIndex, player] of gameState.players.entries()) {
    const candidates = player.discard
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => card.cardType === "operation");
    if (candidates.length === 0) {
      const card = drawPlayerDeckCard(player);
      if (card) {
        player.exile.push(card);
        addGameLog(`${danger.name}: ${player.name} は捨て札に運営カードがないため、山札上「${card.name}」を除外`);
      } else {
        addGameLog(`${danger.name}: ${player.name} は捨て札の運営カードも山札もありません`);
      }
      continue;
    }
    if (candidates.length === 1) {
      const [{ index, card }] = candidates;
      player.discard.splice(index, 1);
      player.exile.push(card);
      addGameLog(`${danger.name}: ${player.name} は捨て札の運営カード「${card.name}」を除外`);
      continue;
    }
    gameState.dangerChoiceQueue.push({
      sourceIndex: null,
      sourceCard: danger,
      sourceName: danger.name,
      summary: danger.effect,
      title: `${danger.name}: ${player.name} の捨て札除外`,
      message: `${player.name} は捨て札の運営カード1枚を選んで除外します。`,
      zone: "discard",
      destination: "exile",
      filterCardType: "operation",
      count: 1,
      postOnly: true,
      playerIndex,
    });
    addGameLog(`${danger.name}: ${player.name} は捨て札の運営カード1枚の選択が必要`);
  }
  if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
}

function applyBadReputationOperation(sourceIndex, sourceCard, effect) {
  const player = currentPlayer();
  const logs = [];
  drawCards(player, 1);
  logs.push("自分1枚ドロー");

  for (const [index, other] of gameState.players.entries()) {
    if (index === gameState.active) continue;
    const candidates = other.hand
      .map((card, handIndex) => ({ card, handIndex }))
      .filter(({ card }) => card.cardType === "operation");
    if (candidates.length === 0) {
      logs.push(`${other.name}: 運営カードなし/手札公開で確認`);
      continue;
    }
    if (candidates.length === 1) {
      const [{ handIndex, card }] = candidates;
      other.hand.splice(handIndex, 1);
      other.discard.push(card);
      drawCards(other, 1);
      logs.push(`${other.name}: ${card.name}を捨て札/1枚ドロー`);
      continue;
    }
    gameState.dangerChoiceQueue.push({
      sourceIndex: null,
      sourceCard,
      sourceName: sourceCard.name,
      summary: effect,
      title: `${sourceCard.name}: ${other.name} の運営カード捨て札`,
      message: `${other.name} は運営カードを1枚選んで捨て札に置き、その後カードを1枚引きます。`,
      zone: "hand",
      destination: "discard",
      filterCardType: "operation",
      count: 1,
      drawCount: 1,
      postOnly: true,
      playerIndex: index,
    });
    logs.push(`${other.name}: 運営カード1枚の選択が必要`);
  }

  markOperationUsed(sourceIndex, sourceCard);
  addGameLog(`${player.name}: ${sourceCard.name} の運営効果を使用 - ${logs.join("、")}`);
  if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
  renderGame();
}

function applyExpeditionPlanOperation(sourceIndex, sourceCard) {
  const player = currentPlayer();
  const quest = gameState.questDeck.shift();
  if (!quest) {
    addGameLog(`${player.name}: ${sourceCard.name} は未公開クエスト山札がないため使用できません`);
    renderGame();
    return;
  }
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  gameState.turnModifiers = modifiers;
  modifiers.expeditionQuestCard = quest;
  modifiers.expeditionQuestId = quest.id;
  modifiers.expeditionQuestName = quest.name;
  markOperationUsed(sourceIndex, sourceCard);
  addGameLog(`${player.name}: ${sourceCard.name} の運営効果を使用 - 未公開クエスト「${quest.name}」を確認。このターン、このクエストの危険カード枚数-1`);
  renderGame();
}

function revealQuestDeckTopToPublic(sourceIndex, sourceCard, effect) {
  const player = currentPlayer();
  if (gameState.publicQuests.length >= 6) {
    addGameLog(`${player.name}: ${sourceCard.name} は公開クエストが6枚あるため使用できません`);
    renderGame();
    return;
  }
  const quest = drawQuestDeck("運営効果で未公開クエスト山札がなくなった");
  const logs = [];
  const gained = moneyFromCard(sourceCard);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  if (quest) {
    gameState.publicQuests.push(quest);
    logs.push(`未公開クエスト「${quest.name}」を公開`);
  } else {
    logs.push("未公開クエスト山札なし");
  }
  markOperationUsed(sourceIndex, sourceCard);
  addGameLog(`${player.name}: ${sourceCard.name} の運営効果を使用 - ${logs.join("、") || effect}`);
  renderGame();
}

function applyConditionalNullifyOrLeaveDanger(danger, source) {
  const result = gameState.lastResult;
  if (!result) return false;
  const target = resolveDangerTargets(danger, result)[0];
  if (!target?.card) {
    addGameLog(`${source}: ${danger.name} の対象がありません`);
    return true;
  }

  const party = result.party || [];
  const stat = danger.automationStat || "能力";
  let shouldLeave = false;
  if (danger.id === "DNG-033") shouldLeave = Number(target.card.power || 0) === 0;
  else if (danger.id === "DNG-034") shouldLeave = Number(target.card.intellect || 0) <= 2;
  else if (danger.id === "DNG-035") shouldLeave = Number(target.card.skill || 0) <= 2;
  else if (danger.id === "DNG-036") shouldLeave = party.length >= 4;
  else if (danger.id === "DNG-037") shouldLeave = Number(party[0]?.leadership || 0) <= 3;
  else return false;

  const resolvedDanger = {
    ...danger,
    automationAction: shouldLeave ? "離脱" : "能力0",
    automationCondition: "なし",
    effect: shouldLeave
      ? `${danger.effect || ""} / 条件を満たしたため離脱を先に処理`
      : `${danger.effect || ""} / 離脱条件を満たさないため${stat}を0扱い`,
  };
  addGameLog(`${source}: ${danger.name} - ${shouldLeave ? "離脱条件を先に解決" : `離脱条件なし、${stat}を0扱い`}`);
  return openDangerInterruptionIfNeeded(resolvedDanger, source);
}

function applyDullCommandDanger(danger, source) {
  const result = gameState.lastResult;
  if (!result) return false;
  const targets = resolveDangerTargets(danger, result);
  if (targets.length < 3) {
    addGameLog(`${source}: ${danger.name} は知力1以下が3人未満のため発動しません`);
    return true;
  }
  const context = dangerResolutionContext(danger, source, result);
  context.kind = "exile";
  context.needsTargetChoice = true;
  context.targets = targets;
  gameState.dangerInterruption = { context, interventions: [], stage: "targetChoice" };
  gameState.operationChoice = {
    kind: "dangerTargetChoice",
    title: "危険カード対象選択",
    summary: `${danger.name} / ${dangerActionLabel(context.kind)}`,
    context,
  };
  addGameLog(`${source}: ${danger.name} の対象を知力1以下の冒険者から1人選択します`);
  return true;
}

function applyHollowVictoryDanger(danger, source) {
  const result = gameState.lastResult;
  if (!result?.success) {
    addGameLog(`${source}: ${danger.name} はクエスト失敗時のため発動しません`);
    return true;
  }

  const targets = resolveDangerTargets(danger, result);
  if (!targets.length) {
    addGameLog(`${source}: ${danger.name} の対象がありません`);
    return true;
  }

  let context = dangerResolutionContext(danger, source, result);
  context.kind = "exile";
  context.targets = targets;
  context = applyDangerKindConversions(context);
  if (context.converted) addGameLog(`${source}: ${danger.name} - ${context.converted}`);

  if (celesPartyLeaveExileShield(context.result) && dangerContextIncludesLeaveExile(context)) {
    const appliedLogs = applyDangerResolutionContext(context);
    addGameLog(`${source}: ${danger.name} - ${appliedLogs.join("、") || "離脱・除外なし"}`);
    return true;
  }

  if (targets.length === 1) {
    const interventions = collectDangerInterventions(context);
    const firstStage = DANGER_INTERRUPTION_ORDER.find((stage) => stageInterventions(interventions, stage).length > 0);
    if (firstStage) {
      gameState.dangerInterruption = { context, interventions, stage: firstStage };
      gameState.operationChoice = {
        kind: "dangerInterruption",
        title: "危険カード割り込み確認",
        summary: `${danger.name} / ${targets[0].card.name} / ${dangerActionLabel(context.kind)}`,
        context,
        interventions,
        stage: firstStage,
      };
      addGameLog(`${source}: ${danger.name} の対象固定 - ${targets[0].card.name} / 割り込み確認へ`);
      renderGame();
      return true;
    }

    const appliedLogs = applyDangerResolutionContext(context);
    addGameLog(
      `${source}: ${danger.name} の対象固定 - ${targets[0].card.name} / ${dangerActionLabel(context.kind)}${
        appliedLogs.length ? `（${appliedLogs.join("、")}）` : ""
      }`,
    );
    return true;
  }

  context.needsTargetChoice = true;
  gameState.dangerInterruption = { context, interventions: [], stage: "targetChoice" };
  gameState.operationChoice = {
    kind: "dangerTargetChoice",
    title: "危険カード対象選択",
    summary: `${danger.name} / ${dangerActionLabel(context.kind)}`,
    context,
  };
  addGameLog(`${source}: ${danger.name} の対象を能力合計最低の冒険者から1人選択します`);
  return true;
}

function applyDangerAutomation(danger, source = "危険カード") {
  if (!danger) return;
  const action = danger.automationAction || "";
  const logs = [];
  const modifiers = gameState.turnModifiers || createTurnModifiers();

  if (modifiers.preventNextDanger) {
    modifiers.preventNextDanger = false;
    addGameLog(`${source}: ${danger.name} は運営効果により無効化`);
    return;
  }

  if (modifiers.preventNextCalamityUntilNextTurn && danger.dangerType === "災厄") {
    modifiers.preventNextCalamityUntilNextTurn = false;
    addGameLog(`${source}: ${danger.name} は災厄無効効果により無効化`);
    return;
  }

  if (modifiers.rerollNextDanger) {
    modifiers.rerollNextDanger = false;
    gameState.dangerDiscard.push(danger);
    const replacement = draw(gameState.dangerDeck);
    if (replacement) {
      addGameLog(`${source}: ${danger.name} を引き直し、${replacement.name} を公開`);
      applyDangerAutomation(replacement, source);
    } else {
      addGameLog(`${source}: ${danger.name} を引き直そうとしたが危険山札がありません`);
    }
    return;
  }

  if (modifiers.preventNextDangerLeave && action === "離脱") {
    modifiers.preventNextDangerLeave = false;
    addGameLog(`${source}: ${danger.name} の離脱効果を運営効果で無効化`);
    return;
  }

  if (modifiers.preventDangerLeaveAll && action === "離脱") {
    addGameLog(`${source}: ${danger.name} の離脱効果をこのターンの運営効果で無効化`);
    return;
  }

  if (modifiers.ignoreDangerNullify && action === "能力0") {
    addGameLog(`${source}: ${danger.name} の能力無効化を運営効果で無効化`);
    return;
  }

  if (action === "防御") {
    if (danger.effect?.includes("除外効果をすべて離脱")) {
      modifiers.exileAsLeave = true;
      addGameLog(`${source}: ${danger.name} の自動処理 - このクエスト中、除外効果を離脱へ変更`);
      return;
    }
    addGameLog(`${source}: ${danger.name} の防御効果を記録 - 後続の危険処理で参照`);
    return;
  }

  if (["DNG-033", "DNG-034", "DNG-035", "DNG-036", "DNG-037"].includes(danger.id)) {
    if (applyConditionalNullifyOrLeaveDanger(danger, source)) return;
  }

  if (danger.id === "DNG-046") {
    if (applyDullCommandDanger(danger, source)) return;
  }

  if (danger.id === "DNG-052") {
    if (applyHollowVictoryDanger(danger, source)) return;
  }

  if (openDangerInterruptionIfNeeded(danger, source)) return;

  if (danger.id === "DNG-013" || action === "隊列入替") {
    gameState.operationChoice = {
      kind: "dangerFormationSwap",
      sourceCard: danger,
      sourceName: danger.name,
      title: `${danger.name}: 隊列入替`,
      summary: danger.effect,
      message: "隊列の先頭と最後尾を入れ替えます。",
    };
    addGameLog(`${source}: ${danger.name} の隊列入替を確認します`);
    return;
  }

  if (danger.id === "DNG-023" || action === "捨て札除外") {
    applyAllPlayersDiscardOperationExile(danger);
    return;
  }

  if (danger.id === "DNG-030" || action === "危険山札確認") {
    gameState.operationChoice = {
      kind: "dangerDeckTopTwoOrder",
      sourceCard: danger,
      sourceName: danger.name,
      title: `${danger.name}: 危険山札確認`,
      summary: danger.effect,
      message: "危険カード山札の上から2枚を確認し、好きな順で戻します。",
    };
    addGameLog(`${source}: ${danger.name} の危険山札確認を行います`);
    return;
  }

  if (danger.id === "DNG-007" || action === "市場更新") {
    refreshAllMarketCards();
    addGameLog(`${source}: ${danger.name} の自動処理 - 市場を全て引き直し`);
    return;
  }

  if (danger.id === "DNG-020" || action === "山札除外") {
    for (const player of gameState.players) {
      const card = drawPlayerDeckCard(player);
      if (card) {
        player.exile.push(card);
        logs.push(`${player.name}: ${card.name}を除外`);
      } else {
        logs.push(`${player.name}: 山札なし`);
      }
    }
    addGameLog(`${source}: ${danger.name} の自動処理 - ${logs.join("、")}`);
    return;
  }

  if (danger.id === "DNG-031" || action === "山札公開分岐") {
    for (const player of gameState.players) {
      const card = drawPlayerDeckCard(player);
      if (!card) {
        logs.push(`${player.name}: 山札なし`);
      } else if (card.cardType === "adventurer") {
        player.exile.push(card);
        logs.push(`${player.name}: ${card.name}を公開して除外`);
      } else {
        player.discard.push(card);
        logs.push(`${player.name}: ${card.name}を公開して捨て札`);
      }
    }
    addGameLog(`${source}: ${danger.name} の自動処理 - ${logs.join("、")}`);
    return;
  }

  if (danger.id === "DNG-047" || action === "他プレイヤードロー") {
    for (const [index, player] of gameState.players.entries()) {
      if (index === gameState.active) continue;
      drawCards(player, 1);
      logs.push(`${player.name}が1枚ドロー`);
    }
    addGameLog(`${source}: ${danger.name} の自動処理 - ${logs.join("、") || "対象なし"}`);
    return;
  }

  if (danger.id === "DNG-006") {
    applyAllPlayersHandDiscardChoice("adventurer", "冒険者カード", danger);
    return;
  }

  if (danger.id === "DNG-019") {
    applyAllPlayersHandDiscardChoice("operation", "運営カード", danger);
  }
}

function refillGameQuests() {
  while (gameState.publicQuests.length < 3 && gameState.questDeck.length > 0) {
    gameState.publicQuests.push(drawQuestDeck("公開クエスト補充で未公開クエスト山札がなくなった"));
  }
}

function refillGameMarket() {
  while (gameState.market.length < 8 && gameState.marketDeck.length > 0) {
    gameState.market.push(draw(gameState.marketDeck));
  }
}

function createReservationPhase(playerCount) {
  const count = Math.min(4, Math.max(2, Number(playerCount) || 2));
  const order = Array.from({ length: count - 1 }, (_, index) => count - 1 - index);
  return {
    active: order.length > 0,
    order,
    current: 0,
  };
}

function currentReservationPlayerIndex() {
  const phase = gameState.reservationPhase;
  if (!phase?.active || !Array.isArray(phase.order)) return null;
  const playerIndex = Number(phase.order[Number(phase.current || 0)]);
  return Number.isInteger(playerIndex) ? playerIndex : null;
}

function marketReservationFor(index) {
  return (gameState.marketReservations || []).find((reservation) => Number(reservation.marketIndex) === Number(index)) || null;
}

function playerReservation(playerIndex) {
  return (gameState.marketReservations || []).find((reservation) => Number(reservation.playerIndex) === Number(playerIndex)) || null;
}

function reservationPlayerName(playerIndex) {
  return gameState.players?.[playerIndex]?.name || `P${Number(playerIndex) + 1}`;
}

function marketPurchaseCost(index, playerIndex = gameState.active) {
  const card = gameState.market?.[index];
  const base = Number(card?.cost || 0);
  const reservation = marketReservationFor(index);
  return reservation && Number(reservation.playerIndex) === Number(playerIndex) ? Math.max(0, base - 1) : base;
}

function clearMarketReservationAt(index) {
  gameState.marketReservations = (gameState.marketReservations || []).filter(
    (reservation) => Number(reservation.marketIndex) !== Number(index),
  );
}

function clearReservationsForPlayer(playerIndex) {
  gameState.marketReservations = (gameState.marketReservations || []).filter(
    (reservation) => Number(reservation.playerIndex) !== Number(playerIndex),
  );
}

function removeMarketReservationAt(index) {
  gameState.marketReservations = (gameState.marketReservations || [])
    .filter((reservation) => Number(reservation.marketIndex) !== Number(index))
    .map((reservation) =>
      Number(reservation.marketIndex) > Number(index)
        ? { ...reservation, marketIndex: Number(reservation.marketIndex) - 1 }
        : reservation,
    );
}

function removeMarketCardAt(index) {
  const card = gameState.market.splice(index, 1)[0];
  removeMarketReservationAt(index);
  return card || null;
}

function reservationPhaseLabel() {
  const reservationPlayer = currentReservationPlayerIndex();
  if (reservationPlayer == null) return "";
  return `${reservationPlayerName(reservationPlayer)}が予約トークンを置く番です`;
}

function placeMarketReservation(index) {
  const reservationPlayer = currentReservationPlayerIndex();
  if (reservationPlayer == null) return;
  if (!requireOnlineTurn()) return;
  if (onlineState.connected) {
    void runOnlineCommand("placeReservation", { marketIndex: index });
    return;
  }
  if (!gameState.market[index]) {
    addGameLog("予約: 市場カードがありません");
    renderGame();
    return;
  }
  if (marketReservationFor(index)) {
    addGameLog("予約: その市場カードにはすでに予約トークンがあります");
    renderGame();
    return;
  }
  if (playerReservation(reservationPlayer)) {
    addGameLog(`${reservationPlayerName(reservationPlayer)}: 予約トークンはすでに置いています`);
    renderGame();
    return;
  }
  gameState.marketReservations = [
    ...(gameState.marketReservations || []),
    { marketIndex: index, playerIndex: reservationPlayer },
  ];
  addGameLog(`${reservationPlayerName(reservationPlayer)}: ${gameState.market[index].name} に予約トークン`);
  const phase = gameState.reservationPhase;
  phase.current = Number(phase.current || 0) + 1;
  if (phase.current >= phase.order.length) {
    phase.active = false;
    addGameLog("予約フェーズ終了。P1から通常手番を開始します");
  }
  renderGame();
}

function selectedPlayerCount() {
  const value = Number($("#playerCountSelect")?.value || 4);
  return Math.min(4, Math.max(2, value || 4));
}

function newGame(playerCount = selectedPlayerCount()) {
  const count = Math.min(4, Math.max(2, Number(playerCount) || 4));
  const guildDeck = shuffle(DATA.guilds);
  gameState.started = true;
  gameState.playerCount = count;
  gameState.active = 0;
  gameState.turn = 1;
  const shuffledQuests = shuffle(DATA.quests);
  gameState.publicQuests = shuffledQuests.slice(0, 3);
  gameState.questDeck = shuffledQuests.slice(3, 3 + count * 5);
  gameState.marketDeck = shuffle(marketSource);
  gameState.market = [];
  gameState.marketReservations = [];
  gameState.reservationPhase = createReservationPhase(count);
  gameState.dangerDeck = shuffle(DATA.dangers);
  gameState.dangerDiscard = [];
  gameState.currentDanger = null;
  gameState.selectedHand = new Set();
  gameState.questPartySelection = [];
  gameState.usedOperations = new Set();
  gameState.usedPassives = new Set();
  gameState.usedFormationEffects = new Set();
  gameState.formationEffectState = { constant: [], singleUse: [] };
  gameState.log = [];
  gameState.lastResult = null;
  gameState.pendingQuest = null;
  gameState.questModalOpen = false;
  gameState.marketAssistOpen = false;
  gameState.handAssistOpen = false;
  gameState.operationChoice = null;
  gameState.interferenceShieldChoice = null;
  gameState.dangerInterruption = null;
  gameState.dangerChoiceQueue = [];
  gameState.passiveWindow = null;
  gameState.turnModifiers = createTurnModifiers();
  gameState.turnAction = null;
  gameState.marketRefreshUsed = false;
  gameState.endgame = null;
  gameState.gameEnded = false;
  gameState.lastSelectedCardId = null;
  gameState.finalScoreShown = false;
  gameState.presentationEvents = [];
  shownPresentationEvents.clear();
  turnNoticeState.key = `${gameState.turn}:${gameState.active}`;
  gameState.players = Array.from({ length: count }, (_, index) => ({
    name: `P${index + 1}`,
    deck: makeStarterDeck(),
    hand: [],
    discard: [],
    exile: [],
    money: 0,
    guild: guildDeck[index] || null,
    guildRevealed: false,
    firstTurnEnded: false,
  }));
  for (const player of gameState.players) drawCards(player, 5);
  refillGameQuests();
  refillGameMarket();
  queueGameStartPresentation();
  addGameLog(`${count}人ゲーム開始`);
  if (count > 1) addGameLog(`予約フェーズ開始: ${reservationPhaseLabel()}`);
  renderGame();
}

function currentPlayer() {
  return gameState.players[gameState.active];
}

function currentViewName() {
  return document.querySelector(".tabButton.active")?.dataset.view || "viewer";
}

function applyViewChrome(viewName = currentViewName()) {
  const isGameView = viewName === "game";
  document.body.classList.toggle("gameViewActive", isGameView);
  document.body.classList.toggle("boardFocusMode", isGameView && gameState.boardFocusMode);
  if (!isGameView) {
    document.body.classList.remove("handDockActive", "handDockExpanded", "handDockCollapsed");
  }
  const button = $("#boardFocusToggleButton");
  if (button) {
    button.textContent = gameState.boardFocusMode ? "最大化解除" : "盤面最大化";
    button.setAttribute("aria-pressed", String(Boolean(gameState.boardFocusMode)));
  }
}

function setBoardFocusMode(enabled) {
  gameState.boardFocusMode = Boolean(enabled);
  applyViewChrome();
}

function moneyFromCard(card) {
  const text = [card.moneyEffect, card.effect, card.operationEffect].filter(Boolean).join(" ");
  const match = text.match(/(\d+)\s*金/);
  return match ? Number(match[1]) : 0;
}

function drawCountFromText(text) {
  const value = String(text || "");
  const match =
    value.match(/カードを(\d+)枚引く/) ||
    value.match(/山札からカードを(\d+)枚引く/) ||
    value.match(/山札から(\d+)枚?引く/);
  return match ? Number(match[1]) : 0;
}

function blocksAutoDraw(text) {
  const value = String(text || "");
  return [
    "捨て札にして",
    "捨て札に置く",
    "除外した場合",
    "山札の一番上から1枚を見て",
  ].some((pattern) => value.includes(pattern));
}

function postDrawManualNotes(text) {
  const value = String(text || "");
  const notes = [];
  if (value.includes("その後") || value.includes("そのターン") || value.includes("このターン")) {
    notes.push("ドロー後の継続/追加効果を確認");
  }
  if (value.includes("市場山札") || value.includes("市場カード")) {
    notes.push("市場確認/入れ替えは手動処理");
  }
  if (value.includes("任意の枚数") || value.includes("除外")) {
    notes.push("除外処理は手札/捨て札を見て手動処理");
  }
  if (value.includes("他プレイヤー") || value.includes("すべての他のプレイヤー")) {
    notes.push("他プレイヤーへの効果は手動処理");
  }
  if (value.includes("捨て札から")) {
    notes.push("捨て札参照は手動処理");
  }
  return notes;
}

function addTurnModifierLog(logs, label) {
  if (!logs.includes(label)) logs.push(label);
}

function applyTurnModifiersFromEffect(effect, logs = []) {
  const text = String(effect || "");
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  gameState.turnModifiers = modifiers;

  const leadershipMatch = text.match(/統率(?:を)?\+(\d+)/);
  if (leadershipMatch) {
    modifiers.leadershipBonus += Number(leadershipMatch[1]);
    addTurnModifierLog(logs, `統率+${leadershipMatch[1]}`);
  }

  if (text.includes("危険カードを引く枚数を1枚減らす") && !text.includes("そのクエストに挑戦")) {
    modifiers.dangerCountDelta -= 1;
    addTurnModifierLog(logs, "危険カード枚数-1");
  }
  const battleExploreReduce = text.includes("戦闘もしくは探索クエスト") && text.includes("危険カードを引く枚数を1枚減らす");
  if (battleExploreReduce) {
    modifiers.battleExploreDangerCountDelta -= 1;
    addTurnModifierLog(logs, "戦闘/探索の危険カード枚数-1");
  }

  if (text.includes("次に引く危険カードの離脱効果を無効")) {
    modifiers.preventNextDangerLeave = true;
    addTurnModifierLog(logs, "次の危険カード離脱無効");
  }
  if (text.includes("このターン") && text.includes("危険カードによる離脱効果を無効")) {
    modifiers.preventDangerLeaveAll = true;
    addTurnModifierLog(logs, "このターン危険カード離脱無効");
  }
  if (text.includes("危険カードによる能力無効化を受けない") || text.includes("能力無効化を受けない")) {
    modifiers.ignoreDangerNullify = true;
    addTurnModifierLog(logs, "能力無効化耐性");
  }
  if (
    text.includes("次に引く危険カード1枚を引き直してよい") ||
    (text.includes("次に引く危険カード") && (text.includes("引き直せる") || text.includes("引き直してよい")))
  ) {
    modifiers.rerollNextDanger = true;
    addTurnModifierLog(logs, "次の危険カード引き直し可");
  }
  if (text.includes("次に引く危険カード1枚を無効")) {
    modifiers.preventNextDanger = true;
    addTurnModifierLog(logs, "次の危険カード無効");
  }
  if (text.includes("クエスト挑戦回数を1回追加") || text.includes("クエストに追加で1回挑戦")) {
    modifiers.extraQuest += 1;
    addTurnModifierLog(logs, "追加クエスト挑戦+1");
  }
  if (text.includes("自分はクエスト挑戦ができない") || text.includes("購入もクエスト挑戦もできない")) {
    modifiers.cannotQuest = true;
    addTurnModifierLog(logs, "クエスト挑戦不可");
  }
  if (text.includes("次の手札を6枚") || text.includes("次回手札を6枚")) {
    modifiers.nextHandSize = Math.max(Number(modifiers.nextHandSize || 0), 6);
    addTurnModifierLog(logs, "次手札6枚");
  }
  if (text.includes("市場調査を行ってから") && text.includes("購入")) {
    modifiers.marketInspectThenBuy = true;
    addTurnModifierLog(logs, "市場調査後購入可");
  }
  if (text.includes("購入したカード1枚を捨て札ではなく山札の一番上")) {
    modifiers.buyToDeckTop = true;
    addTurnModifierLog(logs, "購入カード山札上置き可");
  }
  if (text.includes("除外効果を離脱に変更")) {
    modifiers.exileAsLeave = true;
    addTurnModifierLog(logs, "除外を離脱に変更可");
  }

  return logs;
}

function baseOperationConfig(index, card, effect) {
  return {
    sourceIndex: index,
    sourceCard: card,
    sourceName: card.name,
    summary: effect,
  };
}

function automationActionText(card) {
  return (
    card?.operationAutomationAction ||
    card?.adventurerOperationAutomationAction ||
    card?.questOperationAutomationAction ||
    ""
  );
}

function automationValueText(card) {
  return (
    card?.operationAutomationValue ||
    card?.adventurerOperationAutomationValue ||
    card?.questOperationAutomationValue ||
    ""
  );
}

function numberFromText(text, fallback = 0) {
  const match = String(text || "").match(/\d+/);
  return match ? Number(match[0]) : fallback;
}

function addAutomationActionFlags(card, effect, logs = []) {
  const action = automationActionText(card);
  const value = automationValueText(card);
  const text = `${action} ${value} ${effect || ""}`;
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  gameState.turnModifiers = modifiers;

  if (action.includes("統率補正")) {
    const amount = numberFromText(value || effect, action.includes("ギルド総動員") || String(effect).includes("+2") ? 2 : 1);
    modifiers.leadershipBonus += amount;
    addTurnModifierLog(logs, `統率+${amount}`);
  }
  if (action.includes("追加クエスト") || action.includes("クエスト挑戦回数")) {
    modifiers.extraQuest += 1;
    addTurnModifierLog(logs, "追加クエスト挑戦+1");
  }
  if (action.includes("能力無効耐性") || text.includes("能力無効化を受けない")) {
    modifiers.ignoreDangerNullify = true;
    addTurnModifierLog(logs, "能力無効化耐性");
  }
  if (action.includes("危険離脱無効")) {
    modifiers.preventNextDangerLeave = true;
    addTurnModifierLog(logs, "次の危険カード離脱無効");
  }
  if (action.includes("危険無効")) {
    modifiers.preventNextDanger = true;
    addTurnModifierLog(logs, "次の危険カード無効");
  }
  if (
    action.includes("危険引き直し") ||
    text.includes("危険カードを効果処理をする前に引き直せる") ||
    text.includes("次に引く危険カード1枚を引き直してよい") ||
    (text.includes("次に引く危険カード") && (text.includes("引き直せる") || text.includes("引き直してよい")))
  ) {
    modifiers.rerollNextDanger = true;
    addTurnModifierLog(logs, "次の危険カード引き直し可");
  }
  if (action.includes("除外を離脱")) {
    modifiers.exileAsLeave = true;
    addTurnModifierLog(logs, "除外を離脱に変更");
  }
  if (action.includes("市場調査後購入許可")) {
    modifiers.marketInspectThenBuy = true;
    addTurnModifierLog(logs, "市場調査後購入可");
  }
  if (action.includes("購入カード山札上置き")) {
    modifiers.buyToDeckTop = true;
    addTurnModifierLog(logs, "購入カード山札上置き");
  }
  if (action.includes("災厄無効")) {
    modifiers.preventNextCalamityUntilNextTurn = true;
    addTurnModifierLog(logs, "次の災厄無効");
  }
  if (action.includes("参加者全除外")) {
    modifiers.afterQuestExileParticipants = true;
    addTurnModifierLog(logs, "次のクエスト参加者全除外");
  }
  if (action.includes("条件付き危険枚数減少")) {
    modifiers.battleExploreDangerCountDelta -= 1;
    addTurnModifierLog(logs, "戦闘/探索の危険枚数-1");
  }
  if (action.includes("行動禁止")) {
    modifiers.cannotQuest = true;
    addTurnModifierLog(logs, "購入/クエスト挑戦不可");
  }
  if (action.includes("他プレイヤー手札公開")) {
    modifiers.revealOpponentHands = true;
    addTurnModifierLog(logs, "他プレイヤー手札公開");
  }
  if (action.includes("次手札補正")) {
    modifiers.nextHandSize = Math.max(Number(modifiers.nextHandSize || 0), numberFromText(value, 6));
    addTurnModifierLog(logs, `次手札${modifiers.nextHandSize}枚`);
  }
  return logs;
}

function deckTopPickChoiceConfig(index, card, effect, options = {}) {
  const action = automationActionText(card);
  const text = `${action} ${effect || ""}`;
  if (!(action.includes("山札確認+カード取得") || action.includes("山札確認") || text.includes("山札を上から3枚確認"))) return null;
  if (text.includes("危険山札") || text.includes("市場山札") || text.includes("クエスト山札")) return null;
  const peekCount = text.includes("3枚") ? 3 : 1;
  return {
    ...baseOperationConfig(index, card, effect),
    title: "山札上からカードを選択",
    message: `山札の上から${peekCount}枚を確認し、条件に合う1枚を手札に加えます。残りは捨て札に置きます。`,
    zone: "deckTop",
    destination: "hand",
    filterCardType: action.includes("冒険者") || text.includes("冒険者カード") ? "adventurer" : null,
    count: 1,
    peekCount,
    moveUnselectedPeekToDiscard: true,
    gainMoney: moneyFromCard(card),
    abortOnNoCandidates: true,
    postOnly: Boolean(options.postOnly),
  };
}

function dangerDeckTopPlacementConfig(index, card, effect) {
  const action = automationActionText(card);
  const text = `${action} ${effect || ""}`;
  if (!text.includes("危険山札確認")) return null;
  return {
    ...baseOperationConfig(index, card, effect),
    kind: "dangerDeckTopPlacement",
    title: "危険山札確認",
    gainMoney: moneyFromCard(card),
  };
}

function deckTopPlacementConfig(index, card, effect, options = {}) {
  const text = String(effect || "");
  const base = {
    ...baseOperationConfig(index, card, effect),
    kind: "deckTopPlacement",
    postOnly: Boolean(options.postOnly),
  };
  if (text.includes("山札の一番上から1枚を見て") && text.includes("山札の一番上か下に戻す")) {
    return {
      ...base,
      title: `${card.name}: 山札上確認`,
      message: "山札の一番上を確認し、上か下に戻します。その後カードを1枚引きます。",
      deckType: "player",
      deckLabel: "プレイヤー山札",
      allowBottom: true,
      drawCount: text.includes("カードを1枚引く") ? 1 : 0,
    };
  }
  if (text.includes("未公開クエスト山札の一番上から1枚を自分だけ確認して戻す")) {
    return {
      ...base,
      title: `${card.name}: 未公開クエスト確認`,
      message: "未公開クエスト山札の一番上を確認し、上に戻します。",
      deckType: "quest",
      deckLabel: "未公開クエスト山札",
      allowBottom: false,
      keepLabel: "確認して戻す",
    };
  }
  return null;
}

function optionalHandExileForMoneyConfig(index, card, effect, options = {}) {
  const action = automationActionText(card);
  if (!action.includes("手札除外+金獲得")) return null;
  return {
    ...baseOperationConfig(index, card, effect),
    title: "除外する手札を選択",
    message: "手札から1枚を除外した場合、1金を得ます。",
    zone: "hand",
    destination: "exile",
    count: 1,
    optional: true,
    gainMoneyPerMoved: 1,
    markUsedOnSkip: true,
    postOnly: Boolean(options.postOnly),
  };
}

function handAdventurerToAnyDiscardConfig(quest, effect) {
  const action = automationActionText(quest);
  if (!action.includes("手札冒険者移動")) return null;
  return {
    sourceIndex: null,
    sourceCard: quest,
    sourceName: quest.name,
    summary: effect,
    kind: "handAdventurerToAnyDiscard",
    title: "冒険者の捨て札先を選択",
    message: "手札の冒険者1枚を選び、自分または他プレイヤーの捨て札に置きます。",
    postOnly: true,
  };
}

function marketAcquireChoiceConfig(index, card, effect, options = {}) {
  const text = String(effect || "");
  if (card?.id === "OPR-005" || card?.name === "一時雇用契約") {
    return {
      sourceIndex: index,
      sourceCard: card,
      sourceName: card.name,
      summary: text,
      title: "市場から冒険者を雇用",
      message: "市場にある3コスト以下の冒険者カードを1枚選び、自分の捨て札に置きます。その後、このカードを除外します。",
      zone: "market",
      destination: "discard",
      count: 1,
      maxCost: 3,
      filterCardType: "adventurer",
      exileSourceOnFinish: true,
      abortOnNoCandidates: true,
      optional: false,
      postOnly: Boolean(options.postOnly),
    };
  }
  if (!text.includes("市場から") || !(text.includes("捨て札") || text.includes("獲得"))) return null;
  const costMatch =
    text.match(/市場からコスト(\d+)以下/) ||
    text.match(/市場から(\d+)コスト以下/) ||
    text.match(/市場からコスト(\d+)以下の/) ||
    text.match(/市場から(\d+)以下/);
  const maxCost = costMatch ? Number(costMatch[1]) : null;
  const filterCardType = text.includes("運営カード") ? "operation" : null;
  const targetText = [`市場`, maxCost != null ? `${maxCost}コスト以下` : null, filterCardType ? "運営カード" : "カード"]
    .filter(Boolean)
    .join(" / ");
  return {
    sourceIndex: index,
    sourceCard: card,
    sourceName: card.name,
    summary: text,
    title: "市場から獲得",
    message: `${targetText}を1枚選び、自分の捨て札に置きます。`,
    zone: "market",
    destination: "discard",
    count: 1,
    maxCost,
    filterCardType,
    optional: options.optional ?? text.includes("よい"),
    postOnly: Boolean(options.postOnly),
  };
}

function publicQuestReturnChoiceConfig(index, card, effect, options = {}) {
  const text = String(effect || "");
  if (!text.includes("公開クエスト") || !text.includes("未公開クエスト山札の一番下")) return null;
  return {
    sourceIndex: index,
    sourceCard: card,
    sourceName: card.name,
    summary: text,
    title: "公開クエストを戻す",
    message: "公開クエスト1枚を選び、未公開クエスト山札の一番下に置きます。",
    zone: "publicQuest",
    destination: "questDeckBottom",
    count: 1,
    optional: options.optional ?? text.includes("よい"),
    postOnly: Boolean(options.postOnly),
  };
}

function preDrawChoiceConfig(index, card, effect) {
  const base = baseOperationConfig(index, card, effect);
  if (card?.id === "OPR-010" || card?.name === "緊急伝令") {
    return {
      ...base,
      title: "山札上2枚から除外",
      message: "山札の一番上から2枚を確認し、任意の枚数を除外します。除外しなかったカードは山札の上に残ります。",
      zone: "deckTop",
      destination: "exile",
      min: 0,
      max: 2,
      peekCount: 2,
      optional: true,
      gainMoneyPerMoved: 1,
      markUsedOnSkip: true,
    };
  }
  if (
    effect.includes("カードを1枚捨て札にして山札からカードを2枚引く") ||
    (effect.includes("カードを1枚捨て札にする") && effect.includes("カードを2枚引く"))
  ) {
    return {
      ...base,
      title: "捨て札にするカードを選択",
      message: "カードを1枚捨て札にしてから、山札から2枚引きます。",
      zone: "hand",
      destination: "discard",
      count: 1,
      drawCount: 2,
    };
  }
  if (effect.includes("手札を2枚捨て札にしてカードを2枚引く")) {
    return {
      ...base,
      title: "捨て札にするカードを選択",
      message: "手札を2枚捨て札にしてから、カードを2枚引きます。",
      zone: "hand",
      destination: "discard",
      count: 2,
      drawCount: 2,
      gainMoney: moneyFromCard(card),
    };
  }
  if (effect.includes("手札を1枚除外してもよい") && effect.includes("除外した場合は山札から1枚引く")) {
    return {
      ...base,
      title: "除外するカードを選択",
      message: "手札を1枚除外した場合、山札から1枚引きます。",
      zone: "hand",
      destination: "exile",
      count: 1,
      drawCount: 1,
      optional: true,
      markUsedOnSkip: true,
    };
  }
  if (effect.includes("手札から運営カード1枚を除外してもよい") && effect.includes("除外した場合、カードを2枚引く")) {
    return {
      ...base,
      title: "除外する運営カードを選択",
      message: "手札から運営カード1枚を除外した場合、カードを2枚引きます。",
      zone: "hand",
      destination: "exile",
      filterCardType: "operation",
      count: 1,
      drawCount: 2,
      optional: true,
      markUsedOnSkip: true,
    };
  }
  return null;
}

function postDrawChoiceConfig(index, card, effect) {
  const base = baseOperationConfig(index, card, effect);
  if (effect.includes("市場山札") && (effect.includes("市場カード") || effect.includes("市場札")) && effect.includes("入れ替えてもよい")) {
    return {
      ...base,
      kind: "marketSwap",
      title: "市場カード入れ替え",
      summary: effect,
    };
  }
  if (effect.includes("任意の枚数手札からカードを除外")) {
    return {
      ...base,
      title: "除外する手札を選択",
      message: "ドロー後、任意の枚数の手札を除外できます。",
      zone: "hand",
      destination: "exile",
      min: 0,
      max: currentPlayer().hand.length,
      optional: true,
      postOnly: true,
    };
  }
  if (effect.includes("捨て札から冒険者を1枚除外")) {
    return {
      ...base,
      title: "捨て札から除外する冒険者を選択",
      message: "ドロー後、捨て札から冒険者1枚を除外します。",
      zone: "discard",
      destination: "exile",
      filterCardType: "adventurer",
      count: 1,
      optional: true,
      postOnly: true,
    };
  }
  if (effect.includes("他プレイヤー") || effect.includes("すべての他のプレイヤー")) {
    if (card?.id === "OPR-043" || card?.name === "悪評の流布") return null;
    return {
      ...base,
      kind: "message",
      title: "他プレイヤー処理",
      message: "ドローは処理済みです。他プレイヤーへの手札干渉は、必要に応じて「相手手札干渉」から処理してください。",
    };
  }
  return null;
}

function questRewardChoiceConfig(quest, effect) {
  const text = String(effect || "");
  if (text.includes("手札の冒険者1枚を捨て札に置く")) {
    return {
      sourceIndex: null,
      sourceCard: quest,
      sourceName: quest.name,
      summary: text,
      title: "クエスト報酬: 冒険者を捨て札",
      message: "手札の冒険者1枚を選び、捨て札に置きます。他プレイヤーの捨て札に置く場合はログ確認後に手動で移動してください。",
      zone: "hand",
      destination: "discard",
      filterCardType: "adventurer",
      count: 1,
      optional: false,
      postOnly: true,
    };
  }
  if (text.includes("手札を1枚除外してもよい")) {
    return {
      sourceIndex: null,
      sourceCard: quest,
      sourceName: quest.name,
      summary: text,
      title: "クエスト報酬: 手札を除外",
      message: "任意で手札1枚を除外できます。",
      zone: "hand",
      destination: "exile",
      count: 1,
      optional: true,
      postOnly: true,
    };
  }
  return null;
}

function applyQuestRewardEffect(quest) {
  const effect = quest?.rewardEffect || quest?.operationEffect || "";
  if (!effect) return false;

  if (quest?.id === "QST-034" || automationActionText(quest).includes("他プレイヤー金策捨て札")) {
    const player = currentPlayer();
    const logs = [];
    enqueueOpponentHandDiscardChoices(quest, isMoneyCategoryCard, "金策カード", logs);
    addAutomationActionFlags(quest, effect, logs);
    addGameLog(`${player.name}: ${quest.name} の報酬処理 - ${logs.join("、") || "処理なし"}`);
    if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
      gameState.operationChoice = gameState.dangerChoiceQueue.shift();
    }
    renderGame();
    return true;
  }

  const preChoice = preDrawChoiceConfig(null, quest, effect);
  if (preChoice) {
    preChoice.postOnly = true;
    openOperationChoice(preChoice);
    return true;
  }

  const rewardChoice = questRewardChoiceConfig(quest, effect);
  if (rewardChoice) {
    openOperationChoice(rewardChoice);
    return true;
  }

  const handAdventurerMove = handAdventurerToAnyDiscardConfig(quest, effect);
  if (handAdventurerMove) {
    openOperationChoice(handAdventurerMove);
    return true;
  }

  const deckTopPick = deckTopPickChoiceConfig(null, quest, effect, { postOnly: true });
  if (deckTopPick) {
    openOperationChoice(deckTopPick);
    return true;
  }

  const deckTopPlacement = deckTopPlacementConfig(null, quest, effect, { postOnly: true });
  if (deckTopPlacement) {
    openOperationChoice(deckTopPlacement);
    return true;
  }

  const optionalHandExile = optionalHandExileForMoneyConfig(null, quest, effect, { postOnly: true });
  if (optionalHandExile) {
    openOperationChoice(optionalHandExile);
    return true;
  }

  const marketAcquire = marketAcquireChoiceConfig(null, quest, effect, { postOnly: true });
  if (marketAcquire) {
    openOperationChoice(marketAcquire);
    return true;
  }

  const publicQuestReturn = publicQuestReturnChoiceConfig(null, quest, effect, { postOnly: true });
  if (publicQuestReturn) {
    openOperationChoice(publicQuestReturn);
    return true;
  }

  const postChoice = postDrawChoiceConfig(null, quest, effect);
  if (postChoice) {
    postChoice.postOnly = true;
    openOperationChoice(postChoice);
    return true;
  }

  const player = currentPlayer();
  const logs = [];
  const gained = moneyFromCard(quest);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  const draws = drawCountFromText(effect);
  if (draws > 0 && !blocksAutoDraw(effect)) {
    drawCards(player, draws);
    logs.push(`${draws}枚ドロー`);
  }
  if (effect.includes("すべての他のプレイヤーもカードを1枚引く")) {
    for (const [index, other] of gameState.players.entries()) {
      if (index === gameState.active) continue;
      drawCards(other, 1);
    }
    logs.push("他プレイヤー全員1枚ドロー");
  }
  if (automationActionText(quest) && automationActionText(quest) !== "なし") addAutomationActionFlags(quest, effect, logs);
  else applyTurnModifiersFromEffect(effect, logs);
  addGameLog(`${player.name}: ${quest.name} の報酬処理 - ${logs.join("、") || effect}`);
  return false;
}

function applySpyReportOperation(index, card, effect) {
  const player = currentPlayer();
  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  startInterferenceSequence({
    kind: "spyReport",
    sourceIndex: index,
    sourceCard: card,
    sourceName: card.name,
    summary: effect,
    logs,
    targetQueue: otherPlayers().map((entry) => entry.index),
    markOperationUsed: true,
  });
}

function isMoneyCategoryCard(card) {
  const text = [card?.category, card?.moneyCategory].filter(Boolean).join(" ");
  return text.includes("金策");
}

function applyLobbyingOperation(index, card, effect) {
  openOperationChoice({
    ...baseOperationConfig(index, card, effect),
    kind: "opponentRandomDiscard",
    title: `${card.name}: 対象プレイヤーを選択`,
    message: "他プレイヤー1人を選び、そのプレイヤーの手札をランダムに1枚捨て札に置きます。",
  });
}

function enqueueOpponentHandDiscardChoices(card, predicate, label, logs) {
  for (const [playerIndex, other] of gameState.players.entries()) {
    if (playerIndex === gameState.active) continue;
    const candidates = other.hand
      .map((handCard, handIndex) => ({ card: handCard, index: handIndex }))
      .filter(({ card: handCard }) => predicate(handCard));
    if (candidates.length === 0) {
      logs.push(`${other.name}: ${label}なし`);
      continue;
    }
    const shouldOfferShield = isInterferenceOperationCard(card) && availableInterferenceShields(playerIndex).length > 0;
    if (candidates.length === 1 && !shouldOfferShield) {
      const [{ index: handIndex, card: movedCard }] = candidates;
      other.hand.splice(handIndex, 1);
      other.discard.push(movedCard);
      logs.push(`${other.name}: ${movedCard.name}を捨て札`);
      continue;
    }
    gameState.dangerChoiceQueue.push({
      sourceIndex: null,
      sourceCard: card,
      sourceName: card.name,
      summary: card.effect,
      title: `${card.name}: ${other.name} の捨て札選択`,
      message: `${other.name} は${label}を1枚選んで捨て札に置きます。`,
      zone: "hand",
      destination: "discard",
      count: 1,
      postOnly: true,
      playerIndex,
      filterCardType: label === "冒険者カード" ? "adventurer" : null,
      filterMoneyCategory: label === "金策カード",
    });
    logs.push(`${other.name}: ${label}1枚の選択待ち`);
  }
}

function applyPrebuyPromiseOperation(index, card, effect) {
  const player = currentPlayer();
  const logs = [];
  enqueueOpponentHandDiscardChoices(card, isMoneyCategoryCard, "金策カード", logs);
  addAutomationActionFlags(card, effect, logs);
  markOperationUsed(index, card);
  addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
  renderGame();
}

function applyPassagePermitOperation(index, card, effect) {
  const player = currentPlayer();
  const logs = applyTurnModifiersFromEffect(effect, []);
  enqueueOpponentHandDiscardChoices(card, (handCard) => handCard?.cardType === "adventurer", "冒険者カード", logs);
  addAutomationActionFlags(card, effect, logs);
  markOperationUsed(index, card);
  addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.join("、") || "処理なし"}`);
  if (!gameState.operationChoice && gameState.dangerChoiceQueue.length > 0) {
    gameState.operationChoice = gameState.dangerChoiceQueue.shift();
  }
  renderGame();
}

function applyTipOffOperation(index, card, effect) {
  openOperationChoice({
    ...baseOperationConfig(index, card, effect),
    kind: "opponentHandDiscardChoice",
    title: `${card.name}: 対象プレイヤーの手札を選択`,
    message: "他プレイヤー1人を選び、そのプレイヤーの手札から捨て札に置くカードを1枚選びます。処理後、1金を得ます。",
    gainMoney: 1,
  });
}

function applyGuildCouncilOperation(index, card, effect) {
  openOperationChoice({
    ...baseOperationConfig(index, card, effect),
    title: "自分の手札を捨て札",
    message: "自分の手札1枚を捨て札に置きます。その後、他プレイヤーの手札をランダムに1枚捨て、冒険者なら除外します。",
    zone: "hand",
    destination: "discard",
    count: 1,
    excludeSource: true,
    afterChoiceAction: "opponentRandomDiscardExileAdventurer",
  });
}

function applyLegendMapOperation(index, card, effect) {
  const player = currentPlayer();
  const logs = [];
  for (let handIndex = player.hand.length - 1; handIndex >= 0; handIndex -= 1) {
    if (handIndex === index) continue;
    const [moved] = player.hand.splice(handIndex, 1);
    if (moved) {
      player.exile.push(moved);
      logs.push(`${moved.name}を除外`);
    }
  }
  const quest = drawQuestDeck("伝説の地図で未公開クエスト山札がなくなった");
  if (quest) {
    player.discard.push(quest);
    logs.push(`未公開クエスト山札の一番上「${quest.name}」を捨て札へ`);
  } else {
    logs.push("未公開クエスト山札なし");
  }
  addAutomationActionFlags(card, effect, logs);
  markOperationUsed(index, card);
  addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.join("、") || "他の手札なし"}`);
  renderGame();
}

function applyGuildFundBookOperation(index, card, effect, exileSource = false) {
  if (!requireOnlineTurn()) return;
  if (gameState.gameEnded) return;
  const player = currentPlayer();
  const liveCard = player.hand[index];
  if (!liveCard || liveCard.id !== "OPR-001" || liveCard !== card) return;
  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  addAutomationActionFlags(card, effect, logs);
  const moved = finishSourceCardToZone({ sourceIndex: index, sourceCard: card }, exileSource);
  if (moved) logs.push(`${moved.name}を${exileSource ? "除外" : "捨て札"}`);
  addGameLog(`${player.name}: ${card.name} の${exileSource ? "除外運用" : "運営効果を使用"} - ${logs.join("、") || effect}`);
  renderGame();
}

function applySourceExileMoneyOperation(index, card, effect, optional = false) {
  const player = currentPlayer();
  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  addAutomationActionFlags(card, effect, logs);

  if (optional) {
    gameState.operationChoice = {
      ...baseOperationConfig(index, card, effect),
      kind: "sourceExileChoice",
      title: `${card.name}: 除外確認`,
      message: `${card.name} を除外してもよいです。除外しない場合は通常通り捨て札に置きます。`,
      logs,
    };
    addGameLog(`${player.name}: ${card.name} の運営効果 - ${logs.join("、") || effect} / 除外確認へ`);
    renderGame();
    return;
  }

  const moved = finishSourceCardToZone({ sourceIndex: index, sourceCard: card }, true);
  if (moved) logs.push(`${moved.name}を除外`);
  addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.join("、") || effect}`);
  renderGame();
}

function applyMoneyThenMarketRefreshOperation(index, card, effect) {
  const player = currentPlayer();
  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }
  addAutomationActionFlags(card, effect, logs);
  gameState.operationChoice = {
    ...baseOperationConfig(index, card, effect),
    kind: "marketRefreshOne",
    title: `${card.name}: 市場リフレッシュ`,
    message: "任意で市場カード1枚を選び、市場山札から補充し直します。",
    logs,
  };
  addGameLog(`${player.name}: ${card.name} の運営効果 - ${logs.join("、") || effect} / 市場リフレッシュ確認へ`);
  renderGame();
}

function useHandOperation(index) {
  if (!requireOnlineTurn()) return;
  if (gameState.gameEnded) return;
  const player = currentPlayer();
  const card = player.hand[index];
  if (!card || !canUseHandOperation(card) || gameState.usedOperations.has(index)) return;

  const effect = handOperationText(card);
  if (card.id === "OPR-043" || card.name === "悪評の流布") {
    applyBadReputationOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-036" || card.name === "遠征計画書") {
    applyExpeditionPlanOperation(index, card);
    return;
  }
  if (card.id === "OPR-023" || effect.includes("未公開クエスト山札から1枚公開クエスト")) {
    revealQuestDeckTopToPublic(index, card, effect);
    return;
  }
  if (card.id === "OPR-032" || automationActionText(card).includes("他プレイヤー山札公開分岐")) {
    applySpyReportOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-038" || automationActionText(card).includes("相手手札ランダム捨て札")) {
    applyLobbyingOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-039" || automationActionText(card).includes("他プレイヤー金策捨て札")) {
    applyPrebuyPromiseOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-040" || automationActionText(card).includes("他プレイヤー冒険者捨て札")) {
    applyPassagePermitOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-041" || automationActionText(card).includes("相手手札捨て札+金獲得")) {
    applyTipOffOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-046" || automationActionText(card).includes("相手ランダム捨て札分岐")) {
    applyGuildCouncilOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-018" || automationActionText(card).includes("未公開クエスト取得+行動禁止")) {
    applyLegendMapOperation(index, card, effect);
    return;
  }
  if (card.id === "OPR-001") {
    applyGuildFundBookOperation(index, card, effect, false);
    return;
  }
  if (card.id === "OPR-008") {
    applySourceExileMoneyOperation(index, card, effect, false);
    return;
  }
  if (card.id === "ADV-045" || effect.includes("市場カード1枚をリフレッシュ")) {
    applyMoneyThenMarketRefreshOperation(index, card, effect);
    return;
  }

  const deckTopPick = deckTopPickChoiceConfig(index, card, effect);
  if (deckTopPick) {
    openOperationChoice(deckTopPick);
    return;
  }

  const dangerDeckTop = dangerDeckTopPlacementConfig(index, card, effect);
  if (dangerDeckTop) {
    openOperationChoice(dangerDeckTop);
    return;
  }

  const deckTopPlacement = deckTopPlacementConfig(index, card, effect);
  if (deckTopPlacement) {
    openOperationChoice(deckTopPlacement);
    return;
  }

  const optionalHandExile = optionalHandExileForMoneyConfig(index, card, effect);
  if (optionalHandExile) {
    openOperationChoice(optionalHandExile);
    return;
  }

  const preChoice = preDrawChoiceConfig(index, card, effect);
  if (preChoice) {
    openOperationChoice(preChoice);
    return;
  }

  const marketAcquire = marketAcquireChoiceConfig(index, card, effect);
  if (marketAcquire) {
    const gained = moneyFromCard(card);
    const draws = drawCountFromText(effect);
    if (gained > 0) marketAcquire.gainMoney = gained;
    if (draws > 0 && !blocksAutoDraw(effect)) marketAcquire.drawCount = draws;
    openOperationChoice(marketAcquire);
    return;
  }

  const publicQuestReturn = publicQuestReturnChoiceConfig(index, card, effect);
  if (publicQuestReturn) {
    const gained = moneyFromCard(card);
    const draws = drawCountFromText(effect);
    if (gained > 0) publicQuestReturn.gainMoney = gained;
    if (draws > 0 && !blocksAutoDraw(effect)) publicQuestReturn.drawCount = draws;
    openOperationChoice(publicQuestReturn);
    return;
  }

  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }

  const draws = drawCountFromText(effect);
  if (draws > 0) {
    if (blocksAutoDraw(effect)) {
      logs.push(`${draws}枚ドロー候補あり（先に条件/選択を処理）`);
    } else {
      drawCards(player, draws);
      logs.push(`${draws}枚ドロー`);
      logs.push(...postDrawManualNotes(effect));
    }
  }

  if (effect.includes("未公開クエスト山札の一番上から1枚を公開クエスト")) {
    const quest = drawQuestDeck("運営効果で未公開クエスト山札がなくなった");
    if (quest) {
      gameState.publicQuests.push(quest);
      logs.push(`未公開クエスト「${quest.name}」を公開`);
    }
  } else if (effect.includes("公開クエストが6枚になるまで公開")) {
    let opened = 0;
    while (gameState.publicQuests.length < 6 && gameState.questDeck.length > 0) {
      gameState.publicQuests.push(drawQuestDeck("運営効果で未公開クエスト山札がなくなった"));
      opened += 1;
    }
    logs.push(`公開クエストを${opened}枚追加`);
  }

  if (effect.includes("未公開クエスト山札の一番上から1枚を自分だけ確認")) {
    logs.push(`未公開クエスト山札の一番上: ${gameState.questDeck[0]?.name || "なし"}`);
  }

  if (effect.includes("市場山札から1枚を見て")) {
    logs.push(`市場山札の一番上: ${gameState.marketDeck[0]?.name || "なし"}`);
  }

  if (effect.includes("市場のカードを1枚リフレッシュ") || effect.includes("市場カード1枚をリフレッシュ")) {
    logs.push("市場リフレッシュは市場カードにチェックを入れて実行");
  }

  if (effect.includes("手札から任意の枚数を除外")) {
    logs.push("任意除外は効果選択モーダルで処理");
  }

  if (effect.includes("能力無効化") || effect.includes("危険カード") || effect.includes("次の手札")) {
    logs.push("継続/防御効果はログを見て手動適用");
  }
  if (automationActionText(card) && automationActionText(card) !== "なし") addAutomationActionFlags(card, effect, logs);
  else applyTurnModifiersFromEffect(effect, logs);

  const postChoice = postDrawChoiceConfig(index, card, effect);
  if (postChoice) {
    markOperationUsed(index, card);
    addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.length ? logs.join("、") : effect}`);
    openOperationChoice(postChoice);
    renderGame();
    return;
  }

  markOperationUsed(index, card);
  addGameLog(`${player.name}: ${card.name} の運営効果を使用 - ${logs.length ? logs.join("、") : effect}`);
  renderGame();
}

function useHandPassive(index) {
  if (!requireOnlineTurn()) return;
  if (gameState.gameEnded) return;
  const player = currentPlayer();
  const card = player.hand[index];
  const effect = passiveEffectText(card);
  if (!card || !effect || gameState.usedPassives.has(index)) return;
  if (!canPresentHandPassive(card)) {
    addGameLog(`${player.name}: ${card.name} は現在は提示できません`);
    renderGame();
    return;
  }

  const logs =
    isInterferenceShield(card) && gameState.passiveWindow?.timing === "interference"
      ? applyInterferenceShieldEffect()
      : applyPresentedPassiveEffect(player, card, effect);

  gameState.usedPassives.add(index);
  addGameLog(`${player.name}: ${card.name} を提示 - ${logs.length ? logs.join("、") : effect}`);
  closePassiveWindow();
  renderGame();
}

function applyPresentedPassiveEffect(player, card, effect) {
  const logs = [];
  const gained = moneyFromCard(card);
  if (gained > 0) {
    player.money += gained;
    logs.push(`${gained}金`);
  }

  const draws = drawCountFromText(effect);
  if (draws > 0 && !blocksAutoDraw(effect)) {
    drawCards(player, draws);
    logs.push(`${draws}枚ドロー`);
  }

  if (effect.includes("妨害効果を無効") || effect.includes("妨害効果を受けない")) logs.push("妨害効果を無効化");
  if (effect.includes("危険カードによる離脱効果を無効")) logs.push("このターン、危険カードによる離脱効果を無効化");
  if (effect.includes("山札を上から3枚確認")) logs.push("山札3枚確認/1枚手札はデッキ確認から手動処理");
  applyTurnModifiersFromEffect(effect, logs);
  return logs;
}

function applyInterferenceShieldEffect() {
  return ["妨害効果を無効化"];
}

function autoMoney() {
  if (!requireOnlineTurn()) return;
  if (onlineState.connected) {
    void runOnlineCommand("autoMoney");
    return;
  }
  if (gameState.gameEnded) {
    addGameLog("ゲーム終了後は金生成できません");
    renderGame();
    return;
  }
  const player = currentPlayer();
  let gained = 0;
  for (const card of player.hand) {
    if (card.cardType === "operation") gained += moneyFromCard(card);
  }
  player.money += gained;
  addGameLog(`${player.name}: 運営カードから${gained}金を生成`);
  renderGame();
}

function selectedParty() {
  return selectedPartyEntries().map((entry) => entry.card);
}

function selectedPartyEntries() {
  const player = currentPlayer();
  return gameState.questPartySelection
    .map((handIndex) => ({ handIndex, card: player.hand[handIndex] }))
    .filter((entry) => entry.card && entry.card.cardType === "adventurer")
    .slice(0, 7);
}

function partyLeadershipLimit(entries) {
  if (!entries.length) return 0;
  return Math.min(7, Number(entries[0].card.leadership || 0) + Number(gameState.turnModifiers?.leadershipBonus || 0));
}

function canAddQuestPartyMember(handIndex) {
  const player = currentPlayer();
  const card = player.hand[handIndex];
  if (!card || card.cardType !== "adventurer") return false;
  if (gameState.usedOperations.has(handIndex)) return false;
  if (gameState.questPartySelection.includes(handIndex)) return true;
  const nextEntries = [...gameState.questPartySelection, handIndex]
    .map((index) => ({ handIndex: index, card: player.hand[index] }))
    .filter((entry) => entry.card && entry.card.cardType === "adventurer");
  return nextEntries.length <= partyLeadershipLimit(nextEntries);
}

function challengeQuest(quest, source, index = null) {
  if (!requireOnlineTurn()) return;
  if (gameState.gameEnded) {
    addGameLog("ゲーム終了後はクエストに挑戦できません");
    renderGame();
    return;
  }
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  if (modifiers.cannotQuest) {
    addGameLog(`${currentPlayer().name}: このターンはクエストに挑戦できません`);
    renderGame();
    return;
  }
  if (modifiers.questsAttempted >= 1 + Number(modifiers.extraQuest || 0)) {
    addGameLog(`${currentPlayer().name}: このターンのクエスト挑戦回数を使い切っています`);
    renderGame();
    return;
  }
  if (!chooseTurnAction("quest")) return;
  gameState.pendingQuest = { quest, source, index };
  gameState.questPartySelection = [];
  gameState.usedFormationEffects = new Set();
  gameState.formationEffectState = { constant: [], singleUse: [] };
  gameState.dangerInterruption = null;
  gameState.lastResult = null;
  gameState.questModalOpen = true;
  addGameLog(`${currentPlayer().name}: ${quest.name} の隊列選択を開始`);
  renderGame();
}

function confirmQuestChallenge() {
  if (!requireOnlineTurn()) return;
  const player = currentPlayer();
  const pending = gameState.pendingQuest;
  if (!pending) return;
  const { quest, source, index } = pending;
  const partyEntries = selectedPartyEntries();
  const party = partyEntries.map((entry) => entry.card);
  if (party.length === 0 && source !== "hidden") {
    addGameLog(`${player.name}: 隊列に参加する冒険者を選択してください`);
    renderGame();
    return;
  }
  queueQuestChallengePresentation(quest, source, player.name);
  const initialDangers = gameState.currentDanger ? [gameState.currentDanger] : [];
  const result = evaluateQuestWithParty(quest, party, initialDangers);
  result.partyEntries = partyEntries;
  result.playerIndex = gameState.active;
  result.questSource = source;
  result.questPublicIndex = index;
  result.questFinalized = false;
  gameState.lastResult = result;
  syncFormationEffectState(result);
  applyHiddenQuestDangerReductionFormation(result);
  gameState.pendingQuest = null;
  gameState.questPartySelection = [];
  gameState.usedFormationEffects = new Set();
  gameState.turnModifiers.questsAttempted += 1;
  gameState.questModalOpen = true;
  addGameLog(`${player.name}: ${quest.name} に挑戦開始。危険カードを ${initialDangers.length}/${questDangerCount(quest, result)} 枚処理中`);
  if (gameState.currentDanger) {
    gameState.dangerDiscard.push(gameState.currentDanger);
    gameState.currentDanger = null;
  }
  if ((result.dangers || []).length >= questDangerCount(quest, result)) {
    finalizeQuestResult();
    return;
  }
  renderGame();
}

function finalizeQuestResult() {
  if (!requireOnlineTurn()) return false;
  const current = gameState.lastResult;
  if (!current) return false;
  if (current.questFinalized) {
    if (gameState.passiveWindow) {
      closePassiveWindow();
      gameState.questModalOpen = false;
      renderGame();
      return true;
    }
    return false;
  }
  const dangerLimit = questDangerCount(current.quest, current);
  const drawnCount = (current.dangers || []).length;
  if (drawnCount < dangerLimit) {
    addGameLog(`危険カードを引き切ってから結果を確定してください (${drawnCount}/${dangerLimit})`);
    renderGame();
    return false;
  }

  applyDangerAutomationQueue(current.dangers || [], "クエスト危険カード", "公開時", current);
  if (gameState.operationChoice || gameState.dangerInterruption) {
    renderGame();
    return false;
  }

  let result = reevaluateLastQuestResult() || current;
  if (result.questFinalized) return false;
  result.questFinalized = true;
  const player = gameState.players[result.playerIndex ?? gameState.active] || currentPlayer();
  const quest = result.quest;
  const source = result.questSource;
  const index = result.questPublicIndex;

  if (result.success) {
    applyDangerAutomationQueue(result.dangers || [], "クエスト成功時危険カード", "成功時", result);
    result = gameState.lastResult || result;
    result.success = true;
    if (gameState.operationChoice || gameState.dangerInterruption) {
      result.questFinalized = false;
      renderGame();
      return false;
    }
    const removedPublicQuest = source === "public" ? findPublicQuestIndex(quest, index) : -1;
    if (removedPublicQuest >= 0) {
      gameState.publicQuests.splice(removedPublicQuest, 1);
      refillGameQuests();
    }
    player.discard.push(quest);
    queueCardPresentation(quest, "クエスト獲得", player.name);
    addGameLog(`${player.name}: ${quest.name} 成功、クエストカードを捨て札に獲得`);
    triggerResultEffect(true);
    openPassiveWindow("success", quest.name);
  } else {
    applyDangerAutomationQueue(result.dangers || [], "クエスト失敗時危険カード", "失敗時", result);
    result = gameState.lastResult || result;
    result.success = false;
    if (gameState.operationChoice || gameState.dangerInterruption) {
      result.questFinalized = false;
      renderGame();
      return false;
    }
    addGameLog(`${player.name}: ${quest.name} 失敗`);
    triggerResultEffect(false);
    openPassiveWindow("failure", quest.name);
    if (source === "hidden" && !gameState.publicQuests.includes(quest)) {
      result.pendingHiddenFailurePublication = true;
      result.hiddenFailureQuestResolved = false;
      const hasFormationChoice = result.party.some((card, partyIndex) => canUseFormationEffect(card, partyIndex, result.party.length));
      if (hasFormationChoice) {
        addGameLog(`${player.name}: 失敗した未公開クエスト「${quest.name}」の公開を隊列効果確認まで保留`);
      } else {
        closePassiveWindow();
      }
    }
  }

  const afterQuestLogs = applyAfterQuestParticipantExile(result);
  if (afterQuestLogs.length) addGameLog(`${player.name}: クエスト後処理 - ${afterQuestLogs.join("、")}`);
  gameState.questModalOpen = Boolean(
    gameState.passiveWindow && result.party.some((card, partyIndex) => canUseFormationEffect(card, partyIndex, result.party.length)),
  );
  renderGame();
  return true;
}

function cancelQuestPartySelection() {
  if (!requireOnlineTurn()) return;
  const pending = gameState.pendingQuest;
  if (pending?.source === "hidden" && pending.quest) {
    addGameLog("未公開クエストはキャンセルできません。隊列を確定して挑戦してください");
    renderGame();
    return;
  }
  gameState.pendingQuest = null;
  gameState.questPartySelection = [];
  gameState.questModalOpen = false;
  if (gameState.turnAction === "quest" && !gameState.turnModifiers?.questsAttempted) gameState.turnAction = null;
  renderGame();
}

function challengeHiddenQuest() {
  if (!requireOnlineTurn()) return;
  if (!canChooseTurnAction("quest")) {
    chooseTurnAction("quest");
    return;
  }
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  if (modifiers.cannotQuest) {
    addGameLog(`${currentPlayer().name}: このターンはクエストに挑戦できません`);
    renderGame();
    return;
  }
  if (modifiers.questsAttempted >= 1 + Number(modifiers.extraQuest || 0)) {
    addGameLog(`${currentPlayer().name}: このターンのクエスト挑戦回数を使い切っています`);
    renderGame();
    return;
  }
  if (gameState.publicQuests.length >= 6) {
    addGameLog("公開クエストが6枚あるため、未公開クエストには挑戦不可");
    renderGame();
    return;
  }
  const expeditionQuest = modifiers.expeditionQuestCard;
  const quest = expeditionQuest || drawQuestDeck("未公開クエスト挑戦で未公開クエスト山札がなくなった");
  if (!quest) {
    addGameLog("未公開クエスト山札がありません");
    renderGame();
    return;
  }
  if (expeditionQuest) {
    modifiers.expeditionQuestCard = null;
    checkQuestDeckEndTrigger("遠征計画書で確認した未公開クエストに挑戦");
  }
  challengeQuest(quest, "hidden");
}

function revealGuild(playerIndex = gameState.active) {
  if (!requireOnlineTurn()) return;
  const player = gameState.players[playerIndex];
  if (!player?.guild) return;
  player.guildRevealed = true;
  addGameLog(`${player.name}: ギルドカード「${player.guild.name}」を公開`);
  showGuildFlip(player.guild);
  if (player.guild.id === "GLD-010") {
    addGameLog("災禍宗教の効果により、以後すべてのクエストで引く危険カード枚数+1");
  }
  renderGame();
}

function buyMarket(index) {
  if (!requireOnlineTurn()) return;
  if (onlineState.connected) {
    void runOnlineCommand("buyMarket", { index });
    return;
  }
  if (gameState.gameEnded) {
    addGameLog("ゲーム終了後は購入できません");
    renderGame();
    return;
  }
  const player = currentPlayer();
  const card = gameState.market[index];
  if (!card) return;
  const cost = marketPurchaseCost(index, gameState.active);
  if (player.money < cost) {
    addGameLog(`${player.name}: ${card.name} は金が足りません`);
    renderGame();
    return;
  }
  if (!chooseTurnAction("buy")) return;
  player.money -= cost;
  const toDeckTop = Boolean(gameState.turnModifiers?.buyToDeckTop);
  if (toDeckTop) player.deck.unshift(card);
  else player.discard.push(card);
  removeMarketCardAt(index);
  refillGameMarket();
  queueCardPresentation(card, "購入", player.name);
  addGameLog(`${player.name}: ${card.name} を購入して${toDeckTop ? "山札の一番上" : "捨て札"}へ`);
  renderGame();
}

function openMarketCardAction(index) {
  const card = gameState.market[index];
  if (!card) return;
  gameState.operationChoice = {
    kind: "marketCardAction",
    index,
    title: "市場カード",
    summary: `${card.name} / コスト ${Number(card.cost || 0)}`,
  };
  renderOperationChoiceModal();
}

function refreshGameMarket() {
  if (!requireOnlineTurn()) return;
  const checked = [...document.querySelectorAll("#gameMarket input:checked")]
    .map((input) => Number(input.dataset.index))
    .sort((a, b) => b - a)
    .slice(0, 1);
  if (checked.length === 0) {
    addGameLog("市場1枚更新: カード未選択");
    renderGame();
    return;
  }
  if (gameState.marketRefreshUsed) {
    addGameLog("市場1枚更新: このターンは使用済みです");
    renderGame();
    return;
  }
  if (onlineState.connected) {
    void runOnlineCommand("refreshMarket", { indexes: checked });
    return;
  }
  if (!chooseTurnAction("buy")) return;
  const names = [];
  for (const index of checked) {
    const card = removeMarketCardAt(index);
    if (card) {
      names.push(card.name);
      gameState.marketDeck.push(card);
    }
  }
  refillGameMarket();
  gameState.marketRefreshUsed = true;
  addGameLog(`市場1枚更新: ${names.join("、")}`);
  renderGame();
}

function endTurn() {
  if (!requireOnlineTurn()) return;
  if (onlineState.connected) {
    void runOnlineCommand("endTurn");
    return;
  }
  if (gameState.gameEnded) {
    addGameLog("ゲームは終了しています。結果を確認してください");
    renderGame();
    return;
  }
  publishPendingHiddenFailureQuest();
  const player = currentPlayer();
  clearReservationsForPlayer(gameState.active);
  player.firstTurnEnded = true;
  player.discard.push(...player.hand);
  player.hand = [];
  const drawCount = Math.max(5, Number(gameState.turnModifiers?.nextHandSize || 0));
  player.money = 0;
  drawCards(player, drawCount);
  gameState.selectedHand = new Set();
  gameState.questPartySelection = [];
  gameState.pendingQuest = null;
  gameState.questModalOpen = false;
  gameState.usedOperations = new Set();
  gameState.usedPassives = new Set();
  gameState.usedFormationEffects = new Set();
  gameState.formationEffectState = { constant: [], singleUse: [] };
  gameState.dangerInterruption = null;
  gameState.passiveWindow = null;
  if (gameState.turnModifiers?.expeditionQuestCard) gameState.questDeck.unshift(gameState.turnModifiers.expeditionQuestCard);
  gameState.turnModifiers = createTurnModifiers();
  gameState.turnAction = null;
  gameState.marketRefreshUsed = false;
  if (gameState.endgame) {
    if (gameState.endgame.skipCurrentEnd) {
      gameState.endgame.skipCurrentEnd = false;
    } else {
      gameState.endgame.remainingTurns -= 1;
      if (gameState.endgame.remainingTurns <= 0) {
        gameState.gameEnded = true;
        addGameLog("ゲーム終了。結果を確認してください");
        renderGame();
        return;
      }
      addGameLog(`終了まで残り${gameState.endgame.remainingTurns}ターン`);
    }
  }
  gameState.active = (gameState.active + 1) % gameState.players.length;
  if (gameState.active === 0) gameState.turn += 1;
  addGameLog(`${player.name}: ターン終了。${currentPlayer().name}へ手番を渡しました`);
  renderGame();
}

function moveHandCard(index, destination) {
  if (!requireOnlineTurn()) return;
  const player = currentPlayer();
  const card = player.hand.splice(index, 1)[0];
  if (!card) return;
  player[destination].push(card);
  gameState.selectedHand = new Set();
  gameState.questPartySelection = [];
  gameState.pendingQuest = null;
  gameState.usedOperations = new Set();
  addGameLog(`${player.name}: ${card.name} を${destination === "discard" ? "捨て札" : "除外"}へ`);
  renderGame();
}

function modifierSummary() {
  const modifiers = gameState.turnModifiers || createTurnModifiers();
  const items = [];
  if (modifiers.leadershipBonus) items.push(`統率+${modifiers.leadershipBonus}`);
  if (modifiers.extraQuest) items.push(`追加挑戦+${modifiers.extraQuest}`);
  if (modifiers.dangerCountDelta) items.push(`危険${modifiers.dangerCountDelta}`);
  if (modifiers.battleExploreDangerCountDelta) items.push(`戦/探危険${modifiers.battleExploreDangerCountDelta}`);
  if (modifiers.expeditionQuestId) items.push(`遠征:${modifiers.expeditionQuestName || modifiers.expeditionQuestId}危険-1`);
  if (modifiers.ignoreDangerNullify) items.push("能力0無効");
  if (modifiers.preventNextDangerLeave) items.push("次離脱無効");
  if (modifiers.preventNextDanger) items.push("次危険無効");
  if (modifiers.rerollNextDanger) items.push("次危険引直");
  if (modifiers.nextHandSize) items.push(`次手札${modifiers.nextHandSize}`);
  if (modifiers.cannotQuest) items.push("挑戦不可");
  return items.length ? `効果 ${items.join(" / ")}` : "";
}

function compactCardLine(card, index) {
  const rank = card.rank ? ` / ${card.rank}` : "";
  const cost = card.cost != null ? ` / ${card.cost}金` : "";
  const type = TYPE_LABELS[card.cardType] || card.cardType || "-";
  return `<li><span>${index + 1}</span><strong>${escapeHtml(card.name)}</strong><small>${escapeHtml(card.id || "-")} / ${escapeHtml(type)}${escapeHtml(rank)}${escapeHtml(cost)}</small></li>`;
}

function renderCardStack(title, cards) {
  const rows = cards.length
    ? `<ol class="debugCardList">${cards.map((card, index) => compactCardLine(card, index)).join("")}</ol>`
    : `<div class="emptyState tiny">なし</div>`;
  return `
    <section class="debugStack">
      <h3>${escapeHtml(title)} <span>${cards.length}</span></h3>
      ${rows}
    </section>
  `;
}

function movableDeckCardLine(card, index) {
  const rank = card.rank ? ` / ${card.rank}` : "";
  const cost = card.cost != null ? ` / ${card.cost}金` : "";
  const type = TYPE_LABELS[card.cardType] || card.cardType || "-";
  return `
    <li>
      <span>${index + 1}</span>
      <strong>${escapeHtml(card.name)}</strong>
      <small>${escapeHtml(card.id || "-")} / ${escapeHtml(type)}${escapeHtml(rank)}${escapeHtml(cost)}</small>
      <div class="deckMoveActions">
        <button type="button" data-action="deck-to-hand" data-index="${index}">手札へ</button>
        <button type="button" data-action="deck-to-discard" data-index="${index}">捨て札へ</button>
        <button type="button" data-action="deck-to-exile" data-index="${index}">除外へ</button>
      </div>
    </li>
  `;
}

function renderMovableDeckStack(player) {
  const cards = player.deck;
  const rows = cards.length
    ? `<ol class="debugCardList">${cards.map((card, index) => movableDeckCardLine(card, index)).join("")}</ol>`
    : `<div class="emptyState tiny">なし</div>`;
  return `
    <section class="debugStack">
      <h3>山札 <span>${cards.length}</span></h3>
      <div class="debugHint">上から順に表示。山札確認系の効果はここから移動できます。</div>
      ${rows}
    </section>
  `;
}

function moveDeckCardTo(deckIndex, destination) {
  if (!requireOnlineTurn()) return;
  const player = currentPlayer();
  const card = player.deck.splice(deckIndex, 1)[0];
  if (!card) return;
  player[destination].push(card);
  const label = destination === "hand" ? "手札" : destination === "discard" ? "捨て札" : "除外";
  addGameLog(`${player.name}: 山札確認で「${card.name}」を${label}へ`);
  renderGame();
}

function renderDeckInspect(player) {
  const zone = $("#deckInspectZone");
  const area = $("#deckInspectArea");
  if (!zone || !area) return;
  zone.classList.toggle("hidden", !gameState.inspectDeck);
  if (!gameState.inspectDeck) {
    area.innerHTML = "";
    return;
  }
  area.innerHTML = `
    <div class="debugNote">テストプレイ専用表示です。山札は上から順に表示しています。</div>
    <div class="debugGrid">
      ${renderMovableDeckStack(player)}
      ${renderCardStack("手札", player.hand)}
      ${renderCardStack("捨て札", player.discard)}
      ${renderCardStack("除外", player.exile)}
      ${renderCardStack("ギルド", player.guild ? [player.guild] : [])}
    </div>
  `;

  area.querySelectorAll("button[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.index);
      const action = button.dataset.action;
      if (action === "deck-to-hand") moveDeckCardTo(index, "hand");
      if (action === "deck-to-discard") moveDeckCardTo(index, "discard");
      if (action === "deck-to-exile") moveDeckCardTo(index, "exile");
    });
  });
}

function otherPlayers() {
  return gameState.players
    .map((player, index) => ({ player, index }))
    .filter((entry) => entry.index !== gameState.active);
}

function openInterferenceShieldChoice(playerIndex, action) {
  const player = gameState.players[playerIndex];
  const shields = availableInterferenceShields(playerIndex);
  if (!player || shields.length === 0) return false;
  gameState.interferenceShieldChoice = {
    playerIndex,
    action,
    sourcePlayerIndex: gameState.active,
    title: `${player.name} への妨害効果`,
    summary: `${player.name} は手札の妨害無効カードを提示できます。`,
  };
  renderGame();
  return true;
}

function closeInterferenceShieldChoice() {
  gameState.interferenceShieldChoice = null;
}

function executeInterferenceAction(action, bypassShield = true) {
  if (!action) return;
  if (action.kind === "moveOpponentHandCard") {
    moveOpponentHandCard(action.playerIndex, action.handIndex, action.destination, bypassShield);
  } else if (action.kind === "discardRandomOpponentCard") {
    discardRandomOpponentCard(action.playerIndex, bypassShield);
  } else if (action.kind === "discardOpponentType") {
    discardOpponentType(action.playerIndex, action.cardType, bypassShield);
  } else if (action.kind === "discardOpponentMoneyCard") {
    discardOpponentMoneyCard(action.playerIndex, bypassShield);
  } else if (action.kind === "operationChoiceSelection") {
    resolveShieldedOperationChoice(true);
  } else if (action.kind === "opponentRandomDiscardOperation") {
    if (gameState.operationChoice) gameState.operationChoice.interferenceShieldBypassed = true;
    confirmOpponentRandomDiscardOperation();
  } else if (action.kind === "opponentHandDiscardOperation") {
    if (gameState.operationChoice) gameState.operationChoice.interferenceShieldBypassed = true;
    confirmOpponentHandDiscardChoice();
  } else if (action.kind === "interferenceSequence") {
    resolveInterferenceSequenceTarget(true);
  }
}

function acceptInterferenceShield(handIndex) {
  const config = gameState.interferenceShieldChoice;
  if (!config) return;
  const action = config.action;
  const player = gameState.players[config.playerIndex];
  const card = player?.hand[handIndex];
  const effect = passiveEffectText(card);
  if (!player || !card || !isInterferenceShield(card) || !effect) return;
  const logs = applyInterferenceShieldEffect();
  addGameLog(`${player.name}: ${card.name} を提示し、妨害効果を無効化 - ${logs.join("、") || effect}`);
  closeInterferenceShieldChoice();
  if (action?.kind === "operationChoiceSelection") {
    resolveShieldedOperationChoice(false, card.name);
    return;
  }
  if (action?.kind === "opponentRandomDiscardOperation" || action?.kind === "opponentHandDiscardOperation") {
    const operationConfig = gameState.operationChoice;
    if (operationConfig) {
      finishOpponentInterferenceOperation(operationConfig, [`${player.name}: ${card.name}で妨害効果を無効化`]);
      return;
    }
  }
  if (action?.kind === "interferenceSequence") {
    resolveInterferenceSequenceTarget(false, card.name);
    return;
  }
  renderGame();
}

function declineInterferenceShield() {
  const config = gameState.interferenceShieldChoice;
  if (!config) return;
  const action = config.action;
  const player = gameState.players[config.playerIndex];
  closeInterferenceShieldChoice();
  addGameLog(`${player?.name || "対象"}: 妨害無効を使わずに効果を受ける`);
  executeInterferenceAction(action, true);
}

function renderInterferenceShieldModal() {
  const modal = $("#interferenceShieldModal");
  const body = $("#interferenceShieldBody");
  if (!modal || !body) return;
  const config = gameState.interferenceShieldChoice;
  modal.classList.toggle("hidden", !config);
  if (!config) {
    body.innerHTML = "";
    return;
  }
  const shields = availableInterferenceShields(config.playerIndex);
  $("#interferenceShieldTitle").textContent = config.title || "妨害無効";
  $("#interferenceShieldSummary").textContent = config.summary || "";
  body.innerHTML = `
    <div class="operationChoiceList">
      ${
        shields
          .map(
            ({ card, handIndex }) => `
              <article class="interferenceShieldCard">
                <strong>${escapeHtml(card.name)}</strong>
                <small>${escapeHtml(card.id || "-")} / ${escapeHtml(card.effect || card.moneyEffect || "")}</small>
                <button type="button" data-interference-shield="${handIndex}">提示して無効化</button>
              </article>
            `,
          )
          .join("") || `<div class="emptyState small">提示できる妨害無効カードがありません</div>`
      }
    </div>
    <div class="buttonRow">
      <button type="button" id="interferenceShieldDeclineButton">妨害を受ける</button>
    </div>
  `;
  body.querySelectorAll("button[data-interference-shield]").forEach((button) => {
    button.addEventListener("click", () => acceptInterferenceShield(Number(button.dataset.interferenceShield)));
  });
  $("#interferenceShieldDeclineButton")?.addEventListener("click", declineInterferenceShield);
}

function moveOpponentHandCard(playerIndex, handIndex, destination, bypassShield = false) {
  if (!bypassShield && openInterferenceShieldChoice(playerIndex, { kind: "moveOpponentHandCard", playerIndex, handIndex, destination })) return;
  const player = gameState.players[playerIndex];
  const card = player?.hand.splice(handIndex, 1)[0];
  if (!player || !card) return;
  player[destination].push(card);
  addGameLog(`${currentPlayer().name}: ${player.name}の手札「${card.name}」を${destination === "discard" ? "捨て札" : "除外"}へ`);
  renderGame();
}

function discardRandomOpponentCard(playerIndex, bypassShield = false) {
  if (!bypassShield && openInterferenceShieldChoice(playerIndex, { kind: "discardRandomOpponentCard", playerIndex })) return;
  const player = gameState.players[playerIndex];
  if (!player || player.hand.length === 0) {
    addGameLog(`${player?.name || "対象"}: 手札なし`);
    renderGame();
    return;
  }
  const handIndex = Math.floor(Math.random() * player.hand.length);
  moveOpponentHandCard(playerIndex, handIndex, "discard", true);
}

function discardOpponentType(playerIndex, cardType, bypassShield = false) {
  if (!bypassShield && openInterferenceShieldChoice(playerIndex, { kind: "discardOpponentType", playerIndex, cardType })) return;
  const player = gameState.players[playerIndex];
  const handIndex = player?.hand.findIndex((card) => card.cardType === cardType) ?? -1;
  if (!player || handIndex < 0) {
    addGameLog(`${player?.name || "対象"}: ${TYPE_LABELS[cardType] || cardType}がないため手札公開で確認`);
    renderGame();
    return;
  }
  moveOpponentHandCard(playerIndex, handIndex, "discard", true);
}

function discardOpponentMoneyCard(playerIndex, bypassShield = false) {
  if (!bypassShield && openInterferenceShieldChoice(playerIndex, { kind: "discardOpponentMoneyCard", playerIndex })) return;
  const player = gameState.players[playerIndex];
  const handIndex =
    player?.hand.findIndex((card) => isMoneyCategoryCard(card)) ?? -1;
  if (!player || handIndex < 0) {
    addGameLog(`${player?.name || "対象"}: 金策カードがないため手札公開で確認`);
    renderGame();
    return;
  }
  moveOpponentHandCard(playerIndex, handIndex, "discard", true);
}

function renderHandInterference() {
  const zone = $("#handInterferenceZone");
  const area = $("#handInterferenceArea");
  if (!zone || !area) return;
  zone.classList.toggle("hidden", !gameState.handInterference);
  if (!gameState.handInterference) {
    area.innerHTML = "";
    return;
  }

  area.innerHTML = `
    <div class="debugNote">テストプレイ専用表示です。相手の手札干渉カードを処理するときだけ使います。</div>
    <div class="interferenceGrid">
      ${otherPlayers()
        .map(({ player, index }) => {
          const cards = player.hand.length
            ? `<ol class="debugCardList">${player.hand.map((card, handIndex) => `
                <li>
                  <span>${handIndex + 1}</span>
                  <strong>${escapeHtml(card.name)}</strong>
                  <small>${escapeHtml(card.id || "-")} / ${escapeHtml(TYPE_LABELS[card.cardType] || card.cardType || "-")} / ${escapeHtml(card.rank || "-")}</small>
                  <div class="interferenceActions">
                    <button type="button" data-action="opponent-discard" data-player="${index}" data-hand="${handIndex}">捨て札</button>
                    <button type="button" data-action="opponent-exile" data-player="${index}" data-hand="${handIndex}">除外</button>
                  </div>
                </li>
              `).join("")}</ol>`
            : `<div class="emptyState tiny">手札なし</div>`;
          return `
            <section class="debugStack">
              <h3>${escapeHtml(player.name)} 手札 <span>${player.hand.length}</span></h3>
              <div class="buttonRow interferenceQuick">
                <button type="button" data-action="random-discard" data-player="${index}">ランダム捨て札</button>
                <button type="button" data-action="discard-adventurer" data-player="${index}">冒険者1枚</button>
                <button type="button" data-action="discard-operation" data-player="${index}">運営1枚</button>
                <button type="button" data-action="discard-money" data-player="${index}">金策1枚</button>
              </div>
              ${cards}
            </section>
          `;
        })
        .join("")}
    </div>
  `;

  area.querySelectorAll("button[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const playerIndex = Number(button.dataset.player);
      const handIndex = Number(button.dataset.hand);
      const action = button.dataset.action;
      if (action === "opponent-discard") moveOpponentHandCard(playerIndex, handIndex, "discard");
      if (action === "opponent-exile") moveOpponentHandCard(playerIndex, handIndex, "exile");
      if (action === "random-discard") discardRandomOpponentCard(playerIndex);
      if (action === "discard-adventurer") discardOpponentType(playerIndex, "adventurer");
      if (action === "discard-operation") discardOpponentType(playerIndex, "operation");
      if (action === "discard-money") discardOpponentMoneyCard(playerIndex);
    });
  });
}

function ensureGameHelperNodes() {
  let activeDock = $("#activePlayerDock");
  if (!activeDock) {
    activeDock = document.createElement("div");
    activeDock.id = "activePlayerDock";
    activeDock.className = "activePlayerDock";
    $("#handArea").before(activeDock);
  }
  let turnGuide = $("#turnGuidanceDock");
  if (!turnGuide) {
    turnGuide = document.createElement("div");
    turnGuide.id = "turnGuidanceDock";
    turnGuide.className = "turnGuidanceDock";
    $("#handArea").after(turnGuide);
  }
  return { activeDock, turnGuide };
}

function renderGameStandby() {
  document.body.dataset.playerCount = "0";
  const { activeDock, turnGuide } = ensureGameHelperNodes();
  const count = selectedPlayerCount();
  $("#gameCounters").innerHTML = [
    `人数 ${count}`,
    "ゲーム開始前",
    "ゲーム開始を押すと配布します",
  ]
    .map((text) => `<span class="statPill">${escapeHtml(text)}</span>`)
    .join("");
  const detailCounters = $("#gameDetailCounters");
  if (detailCounters) detailCounters.innerHTML = "";
  activeDock.innerHTML = `<div class="emptyState gameStandbyState"><strong>準備中</strong><span>人数を選んでゲーム開始を押してください。</span></div>`;
  turnGuide.innerHTML = `<div class="turnGuidance waiting"><strong>プレイ準備</strong><span>開始前は山札・市場・手札をまだ作りません。</span></div>`;
  $("#playersArea").innerHTML = "";
  $("#handArea").innerHTML = "";
  $("#gamePublicQuests").innerHTML = "";
  $("#gameMarket").innerHTML = "";
  $("#gameResult").innerHTML = "";
  $("#gameLog").innerHTML = "";
  ["endTurnButton", "autoMoneyButton", "refreshGameMarketButton"].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.disabled = true;
  });
  renderQuestModal();
  renderMarketAssistModal();
  renderHandAssistModal();
  renderOperationChoiceModal();
  renderInterferenceShieldModal();
}

function renderGame() {
  if (!gameState.started) {
    renderGameStandby();
    return;
  }
  const activePlayer = currentPlayer();
  const player = localPlayer();
  const localIndex = localPlayerIndex();
  const onlineLocked = !canOperateOnline();
  const reservationPlayer = currentReservationPlayerIndex();
  const reservationActive = reservationPlayer != null;
  document.body.dataset.playerCount = String(gameState.players.length);
  const endgameText = gameState.gameEnded
    ? "ゲーム終了"
    : gameState.endgame
      ? `終了まで残り${gameState.endgame.remainingTurns}ターン`
      : "";
  const winnerScore = gameState.gameEnded ? Math.max(...gameState.players.map((p, index) => playerScore(p, index).total)) : null;
  $("#gameCounters").innerHTML = [
    `ターン ${gameState.turn}`,
    reservationActive ? `予約番 ${reservationPlayerName(reservationPlayer)}` : `手番 ${activePlayer.name}`,
    reservationActive ? `開始手番 ${activePlayer.name}` : "",
    turnActionSummary(),
  ]
    .filter(Boolean)
    .map((text) => `<span class="statPill">${escapeHtml(text)}</span>`)
    .join("");
  const detailCounters = $("#gameDetailCounters");
  if (detailCounters) {
    detailCounters.innerHTML = [
      onlineState.connected ? `表示 ${player.name}` : "",
      `未公開クエスト ${gameState.questDeck.length}${gameState.questDeck.length <= 3 ? "⚠" : ""}`,
      `公開クエスト ${gameState.publicQuests.length}`,
      `市場山札 ${gameState.marketDeck.length}`,
      `危険山札 ${gameState.dangerDeck.length}`,
      modifierSummary(),
      endgameText,
    ]
      .filter(Boolean)
      .map((text) => `<span class="statPill ${/⚠/.test(text) ? "deckWarning" : ""}">${escapeHtml(text)}</span>`)
      .join("");
  }

  const playerPanelHtml = (p, index, extraClass = "") => {
    const score = playerScore(p, index);
    const isActivePlayer = reservationActive ? index === reservationPlayer : index === gameState.active;
    const isLocalPlayer = index === localIndex;
    const isWinner = gameState.gameEnded && score.total === winnerScore;
    const canSeeGuild = isActivePlayer || isLocalPlayer || p.guildRevealed;
    const shieldCount = availableInterferenceShields(index).length;
    const guildButton =
      p.guild && canSeeGuild
        ? `<button type="button" class="guildDetailButton" data-guild-index="${index}">${escapeHtml(p.guild.name)}</button>`
        : p.guild
          ? "非公開"
          : "-";
    const revealButton =
      isActivePlayer && isLocalPlayer && p.guild?.id === "GLD-010" && !p.guildRevealed
        ? `<button type="button" class="guildRevealButton" data-guild-index="${index}">公開</button>`
        : "";
    const scoreText = canSeeGuild ? `${score.total}VP` : "非公開";
    const breakdownText = canSeeGuild ? `クエスト${score.questVp} / ギルド${score.guildVp}` : "非公開";
    return `
      <div class="playerPanel ${isActivePlayer ? "activePlayer" : ""} ${isWinner ? "winnerPlayer" : gameState.gameEnded ? "loserPlayer" : ""} ${extraClass}">
        <strong>${escapeHtml(p.name)}</strong>
        <span>精算見込 ${scoreText}</span>
        <span>クエスト ${score.questCount}</span>
        <span>金 ${p.money}</span>
        <span>山札 ${p.deck.length}</span>
        <span>手札 ${p.hand.length}</span>
        <span>捨て札 ${p.discard.length}</span>
        <span>除外 ${p.exile.length}</span>
        <span>妨害無効 ${shieldCount}</span>
        <small class="guildLine">
          ギルド:
          ${guildButton}
          ${revealButton}
        </small>
        <small>精算内訳: ${breakdownText}</small>
      </div>
    `;
  };
  const { activeDock, turnGuide } = ensureGameHelperNodes();
  turnGuide.innerHTML = renderTurnGuidance(onlineLocked);
  activeDock.innerHTML = playerPanelHtml(player, localIndex, "selfPlayerPanel");
  renderHandDockControls();
  $("#playersArea").innerHTML = gameState.players
    .map((p, index) => (index === localIndex ? "" : playerPanelHtml(p, index, "opponentPlayerPanel")))
    .join("");
  document.querySelectorAll(".guildDetailButton").forEach((button) => {
    button.addEventListener("click", () => {
      const player = gameState.players[Number(button.dataset.guildIndex)];
      if (player?.guild) openCardDetail(player.guild);
    });
  });
  document.querySelectorAll(".guildRevealButton").forEach((button) => {
    button.addEventListener("click", () => revealGuild(Number(button.dataset.guildIndex)));
  });

  $("#handArea").innerHTML = "";
  for (const [index, card] of player.hand.entries()) {
    const slot = document.createElement("div");
    slot.className = "playSlot";
    const label = document.createElement("label");
    label.className = "selectableCard";
    const cardNode = createCardNode(card, { compact: true, boardCompact: true, boardMetaMode: "hand", boardArt: "hand", handCard: true });
    cardNode.addEventListener("click", () => openCardDetail(card));
    cardNode.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCardDetail(card);
      }
    });
    if (card.cardType === "adventurer") {
      const leadership = document.createElement("span");
      leadership.className = "handLeadershipMark";
      leadership.textContent = leadershipMark(card.leadership ?? 0);
      leadership.title = `統率 ${card.leadership ?? 0}`;
      cardNode.querySelector("h2")?.append(leadership);
    }
    label.append(cardNode);
    const actions = document.createElement("div");
    actions.className = "buttonRow";
    if (canPresentHandPassive(card)) {
      const passive = document.createElement("button");
      passive.type = "button";
      passive.textContent = gameState.usedPassives.has(index) ? "提示済み" : "提示";
      passive.disabled = onlineLocked || reservationActive || gameState.usedPassives.has(index) || gameState.gameEnded;
      passive.addEventListener("click", () => useHandPassive(index));
      actions.append(passive);
    }
    if (canUseHandOperation(card)) {
      const operation = document.createElement("button");
      operation.type = "button";
      operation.textContent = gameState.usedOperations.has(index) ? "使用済み" : "運営効果";
      operation.disabled = onlineLocked || reservationActive || gameState.usedOperations.has(index) || gameState.gameEnded;
      operation.addEventListener("click", () => useHandOperation(index));
      actions.append(operation);
    }
    if (card.id === "OPR-001") {
      const exile = document.createElement("button");
      exile.type = "button";
      exile.className = "guildFundExileButton";
      exile.textContent = "除外";
      exile.disabled = onlineLocked || reservationActive || gameState.gameEnded;
      exile.addEventListener("click", () => applyGuildFundBookOperation(index, card, handOperationText(card), true));
      actions.append(exile);
    }
    slot.append(label, actions);
    $("#handArea").append(slot);
  }

  $("#gamePublicQuests").innerHTML = "";
  const hiddenSlot = document.createElement("div");
  hiddenSlot.className = "playSlot hiddenQuestSlot";
  hiddenSlot.innerHTML = `
    <article class="cardItem compactCard boardCard questBoardCard hiddenQuestCard ${gameState.questDeck.length <= 3 ? "deckWarningCard" : ""}">
      <div class="cardTop">
        <span class="typeBadge">未公開</span>
        <span class="rankBadge" style="background:#475569">山札</span>
      </div>
      <h2>未公開クエスト</h2>
      <dl class="meta">
        <dt>残り</dt><dd>${gameState.questDeck.length}${gameState.questDeck.length <= 3 ? " ⚠" : ""}</dd>
        <dt>公開</dt><dd>${gameState.publicQuests.length}</dd>
      </dl>
      <button type="button" class="hiddenQuestChallengeButton" ${
        onlineLocked || reservationActive || gameState.gameEnded || !canChooseTurnAction("quest") ? "disabled" : ""
      }>挑戦</button>
    </article>
  `;
  hiddenSlot.querySelector(".hiddenQuestChallengeButton")?.addEventListener("click", challengeHiddenQuest);
  $("#gamePublicQuests").append(hiddenSlot);
  for (const [index, quest] of gameState.publicQuests.entries()) {
    const slot = document.createElement("div");
    slot.className = "playSlot";
    const questNode = createCardNode(quest, { compact: true, boardCompact: true, boardMetaMode: "questBoard", boardArt: "quest", questCard: true });
    questNode.addEventListener("click", () => openCardDetail(quest, { publicQuestIndex: index }));
    questNode.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCardDetail(quest, { publicQuestIndex: index });
      }
    });
    slot.append(questNode);
    $("#gamePublicQuests").append(slot);
  }

  $("#gameMarket").innerHTML = "";
  for (const [index, card] of gameState.market.entries()) {
    const slot = document.createElement("div");
    slot.className = "playSlot marketPlaySlot";
    const cardNode = createCardNode(card, { compact: true, boardCompact: true, boardArt: "market", marketCard: true, marketIndex: index });
    cardNode.addEventListener("click", () => openCardDetail(card, { marketIndex: index }));
    cardNode.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCardDetail(card, { marketIndex: index });
      }
    });
    slot.append(cardNode);
    const reservation = marketReservationFor(index);
    if (reservation) {
      const badge = document.createElement("span");
      badge.className = "marketReservationBadge";
      badge.title = `${reservationPlayerName(reservation.playerIndex)}が予約中。本人だけ購入時に1金割引。`;
      badge.innerHTML = `
        <span class="reservationWeightSeal">予約</span>
        <strong>${escapeHtml(reservationPlayerName(reservation.playerIndex))}</strong>
        <small>-1金</small>
      `;
      slot.append(badge);
    }
    if (reservationActive) {
      const reserveButton = document.createElement("button");
      reserveButton.type = "button";
      reserveButton.className = "reserveMarketButton";
      reserveButton.textContent = reservation ? "予約済み" : "予約";
      reserveButton.disabled = onlineLocked || Boolean(reservation) || Boolean(playerReservation(reservationPlayer));
      reserveButton.addEventListener("click", () => placeMarketReservation(index));
      slot.append(reserveButton);
    }
    $("#gameMarket").append(slot);
  }

  $("#gameResult").innerHTML =
    (gameState.currentDanger
      ? `<section class="dangerNotice questDangerRevealSection">
          <h3>公開中の危険カード</h3>
          <div class="questDangerRevealList">
            ${renderQuestDangerRevealCard(gameState.currentDanger, 0, 1)}
          </div>
        </section>`
      : "") + renderEvaluation(gameState.lastResult);

  $("#gameLog").innerHTML = gameState.log
    .map((item, index) => {
      const important = /成功|失敗|ゲーム終了|勝者|終了トリガー/.test(item);
      const gold = /金|VP|精算/.test(item);
      return `<li class="${index === 0 ? "latestLog" : ""} ${important ? "importantLog" : ""} ${gold ? "goldLog" : ""}">${escapeHtml(item)}</li>`;
    })
    .join("");
  ["endTurnButton", "autoMoneyButton"].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.disabled = onlineLocked || reservationActive || gameState.gameEnded;
  });
  const refreshButton = document.getElementById("refreshGameMarketButton");
  if (refreshButton) {
    refreshButton.disabled = onlineLocked || reservationActive || gameState.gameEnded || gameState.marketRefreshUsed || !canChooseTurnAction("buy");
  }
  renderDeckInspect(player);
  renderHandInterference();
  renderQuestModal();
  renderMarketAssistModal();
  renderHandAssistModal();
  renderOperationChoiceModal();
  renderInterferenceShieldModal();
  processPresentationEvents();
  processTurnPassNotice();
  if (gameState.gameEnded) void showFinalScore();
  scheduleOnlineStatePush();
}

function optionLabel(card) {
  const left = [card.id, card.name].filter(Boolean).join(" ");
  const dangerAutomation =
    card.cardType === "danger"
      ? [card.dangerType, card.automationMode, card.automationAction, card.automationTarget].filter(Boolean).join(" / ")
      : null;
  const right = [card.rank, card.questType || dangerAutomation || card.dangerType, card.cost != null ? `${card.cost}金` : null]
    .filter(Boolean)
    .join(" / ");
  return right ? `${left} (${right})` : left;
}

function fillEffectSelects() {
  const dangerAutomationSelect = $("#dangerAutomationFilter");
  if (dangerAutomationSelect) {
    for (const mode of DANGER_AUTOMATION_OPTIONS.resolutionModes || []) {
      dangerAutomationSelect.append(new Option(`危険処理: ${mode}`, mode));
    }
  }
  for (const quest of DATA.quests) {
    $("#effectQuestSelect").append(new Option(optionLabel(quest), quest.id));
  }
  $("#effectDangerSelect").append(new Option("なし", ""));
  for (const danger of DATA.dangers) {
    $("#effectDangerSelect").append(new Option(optionLabel(danger), danger.id));
  }
  for (const adventurer of DATA.adventurers) {
    $("#adventurerSelect").append(
      new Option(
        `${optionLabel(adventurer)} 武${adventurer.power} 知${adventurer.intellect} 技${adventurer.skill} 統${adventurer.leadership}`,
        adventurer.id,
      ),
    );
  }
}

function selectedEffectQuest() {
  return DATA.quests.find((card) => card.id === $("#effectQuestSelect").value) || DATA.quests[0];
}

function selectedEffectDanger() {
  return DATA.dangers.find((card) => card.id === $("#effectDangerSelect").value) || null;
}

function renderEffectParty() {
  const area = $("#partyList");
  area.innerHTML = "";
  if (effectState.party.length === 0) {
    area.innerHTML = `<div class="emptyState small">冒険者を追加してください</div>`;
    return;
  }
  for (const [index, card] of effectState.party.entries()) {
    const row = document.createElement("div");
    row.className = "partyRow";
    row.innerHTML = `<div><strong>${index + 1}. ${escapeHtml(card.name)}</strong><span>${card.rank || "-"} / 武${card.power} 知${card.intellect} 技${card.skill} / 統${card.leadership}</span></div>`;
    const actions = document.createElement("div");
    actions.className = "miniActions";
    for (const [label, offset] of [
      ["↑", -1],
      ["↓", 1],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = index + offset < 0 || index + offset >= effectState.party.length;
      button.addEventListener("click", () => {
        const target = index + offset;
        [effectState.party[index], effectState.party[target]] = [effectState.party[target], effectState.party[index]];
        renderEffectTest();
      });
      actions.append(button);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "削除";
    remove.addEventListener("click", () => {
      effectState.party.splice(index, 1);
      renderEffectTest();
    });
    actions.append(remove);
    row.append(actions);
    area.append(row);
  }
}

function renderEffectTest() {
  renderEffectParty();
  const result = evaluateQuestWithParty(selectedEffectQuest(), effectState.party, selectedEffectDanger());
  effectState.latestSummary = `${result.quest.name}: ${result.success ? "成功" : "失敗"} / ${result.checks
    .map(([label, actual, required]) => `${label}${actual}/${required}`)
    .join(" ")}`;
  $("#effectResult").innerHTML = renderEvaluation(result);
  $("#effectLog").innerHTML = effectState.log.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function setupEvents() {
  $("#searchInput").addEventListener("input", (event) => {
    viewerState.query = event.target.value;
    renderCards();
  });
  $("#typeFilter").addEventListener("change", (event) => {
    viewerState.type = event.target.value;
    if (viewerState.type !== "danger" && viewerState.dangerAutomation !== "all") {
      viewerState.dangerAutomation = "all";
      $("#dangerAutomationFilter").value = "all";
    }
    renderCards();
  });
  $("#rankFilter").addEventListener("change", (event) => {
    viewerState.rank = event.target.value;
    renderCards();
  });
  $("#dangerAutomationFilter").addEventListener("change", (event) => {
    viewerState.dangerAutomation = event.target.value;
    if (viewerState.dangerAutomation !== "all") viewerState.type = "danger";
    $("#typeFilter").value = viewerState.type;
    renderCards();
  });

  for (const button of document.querySelectorAll(".tabButton")) {
    button.addEventListener("click", () => {
      for (const item of document.querySelectorAll(".tabButton")) item.classList.toggle("active", item === button);
      for (const view of document.querySelectorAll(".view")) view.classList.toggle("active", view.id === `${button.dataset.view}View`);
      if (button.dataset.view !== "game") gameState.boardFocusMode = false;
      applyViewChrome(button.dataset.view);
      const labels = {
        viewer: "カード一覧を確認できます",
        game: "2〜4人プレイの半自動進行を確認できます",
        effect: "パーティ能力、クエスト要求値、危険カード、効果文をまとめて確認できます",
      };
      summary.textContent = labels[button.dataset.view] || labels.viewer;
      if (button.dataset.view === "game") renderGame();
      if (button.dataset.view === "effect") renderEffectTest();
    });
  }

  $("#newGameButton").addEventListener("click", () => newGame());
  $("#onlineCreateButton")?.addEventListener("click", () => {
    createOnlineRoom().catch((error) => updateOnlineStatus(`作成失敗: ${error.message}`));
  });
  $("#onlineJoinButton")?.addEventListener("click", () => {
    connectOnlineRoom($("#onlineRoomInput")?.value, $("#onlineSeatSelect")?.value || "spectator").catch((error) =>
      updateOnlineStatus(`参加失敗: ${error.message}`),
    );
  });
  $("#onlineLeaveButton")?.addEventListener("click", closeOnlineRoom);
  $("#onlineLaunchButton")?.addEventListener("click", showOnlineServerLaunchGuide);
  $("#onlineRoomInput")?.addEventListener("input", (event) => {
    event.target.value = event.target.value.toUpperCase();
  });
  $("#boardFocusToggleButton").addEventListener("click", () => {
    setBoardFocusMode(!gameState.boardFocusMode);
  });
  $("#endTurnButton").addEventListener("click", endTurn);
  $("#autoMoneyButton")?.addEventListener("click", autoMoney);
  $("#inspectDeckButton")?.addEventListener("click", () => {
    if (!requireOnlineTurn()) return;
    gameState.inspectDeck = !gameState.inspectDeck;
    addGameLog(`${currentPlayer().name}: デッキ確認${gameState.inspectDeck ? "表示" : "非表示"}`);
    renderGame();
  });
  $("#interfereHandButton")?.addEventListener("click", () => {
    if (!requireOnlineTurn()) return;
    gameState.handInterference = !gameState.handInterference;
    addGameLog(`${currentPlayer().name}: 相手手札干渉${gameState.handInterference ? "表示" : "非表示"}`);
    if (gameState.handInterference) openPassiveWindow("interference", "相手手札干渉");
    renderGame();
  });
  $("#clearSelectionButton")?.addEventListener("click", () => {
    if (!requireOnlineTurn()) return;
    gameState.selectedHand = new Set();
    renderGame();
  });
  $("#refreshGameMarketButton").addEventListener("click", refreshGameMarket);
  $("#openMarketAssistButton").addEventListener("click", openMarketAssist);
  $("#openHandAssistButton")?.addEventListener("click", openHandAssist);
  $("#clearGameLogButton").addEventListener("click", () => {
    if (!requireOnlineTurn()) return;
    gameState.log = [];
    renderGame();
  });
  $("#closeQuestModalButton").addEventListener("click", () => {
    if (!requireOnlineTurn()) return;
    if (gameState.pendingQuest) {
      cancelQuestPartySelection();
      return;
    }
    if (gameState.passiveWindow) closePassiveWindow();
    gameState.questModalOpen = false;
    renderGame();
  });
  $("#closeCardDetailButton").addEventListener("click", closeCardDetail);
  $("#cardDetailModal").addEventListener("click", (event) => {
    if (event.target.id === "cardDetailModal") closeCardDetail();
  });
  $("#closeMarketAssistButton").addEventListener("click", closeMarketAssist);
  $("#marketAssistModal").addEventListener("click", (event) => {
    if (event.target.id === "marketAssistModal") closeMarketAssist();
  });
  $("#closeHandAssistButton").addEventListener("click", closeHandAssist);
  $("#handAssistModal").addEventListener("click", (event) => {
    if (event.target.id === "handAssistModal") closeHandAssist();
  });
  $("#closeOperationChoiceButton").addEventListener("click", closeOperationChoice);
  $("#operationChoiceModal").addEventListener("click", (event) => {
    if (event.target.id === "operationChoiceModal") closeOperationChoice();
  });
  $("#closeInterferenceShieldButton").addEventListener("click", () => {
    closeInterferenceShieldChoice();
    renderGame();
  });
  $("#interferenceShieldModal").addEventListener("click", (event) => {
    if (event.target.id === "interferenceShieldModal") {
      closeInterferenceShieldChoice();
      renderGame();
    }
  });
  window.addEventListener("beforeunload", () => {
    if (!onlineState.connected || !onlineState.roomId) return;
    const payload = JSON.stringify({ clientId: onlineState.clientId });
    const blob = new Blob([payload], { type: "application/json" });
    navigator.sendBeacon?.(onlineApiUrl(`/api/rooms/${encodeURIComponent(onlineState.roomId)}/leave`), blob);
  });

  $("#addAdventurerButton").addEventListener("click", () => {
    if (effectState.party.length >= 7) return;
    const card = DATA.adventurers.find((item) => item.id === $("#adventurerSelect").value);
    if (card) effectState.party.push(card);
    renderEffectTest();
  });
  $("#randomPartyButton").addEventListener("click", () => {
    effectState.party = shuffle(DATA.adventurers).slice(0, 7);
    renderEffectTest();
  });
  $("#clearPartyButton").addEventListener("click", () => {
    effectState.party = [];
    renderEffectTest();
  });
  $("#evaluateButton").addEventListener("click", renderEffectTest);
  $("#recordEffectLogButton").addEventListener("click", () => {
    const note = $("#effectNote").value.trim();
    effectState.log.unshift(`${timeText()} ${effectState.latestSummary}${note ? ` / メモ: ${note}` : ""}`);
    effectState.log = effectState.log.slice(0, 60);
    $("#effectNote").value = "";
    renderEffectTest();
  });
  $("#clearEffectLogButton").addEventListener("click", () => {
    effectState.log = [];
    renderEffectTest();
  });
  $("#effectQuestSelect").addEventListener("change", renderEffectTest);
  $("#effectDangerSelect").addEventListener("change", renderEffectTest);
}

fillEffectSelects();
setupEvents();
renderCards();
renderGame();
renderEffectTest();
applyViewChrome();


