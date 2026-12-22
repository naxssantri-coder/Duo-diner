import crypto from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type { Socket } from 'socket.io';
import {
  canCombineItems,
  combineItems,
  DINING_SEATS,
  FOOD_META,
  GAME_CONSTANTS,
  getItemDisplayLabel,
  INGREDIENT_META,
  missingPlateParts,
  ROOM_CODE_REGEX,
  STATION_SPECS,
} from './src/shared/protocol.ts';
import type {
  ActionAck,
  ActiveOrder,
  ClientToServerEvents,
  CustomerSnapshot,
  CustomerState,
  FoodItemId,
  GameEffectEvent,
  HeldItem,
  PlayerSnapshot,
  RoomAck,
  RoomPhase,
  RoomSnapshot,
  ServerToClientEvents,
  SessionSummary,
  StationSnapshot,
  StationSpec,
} from './src/shared/protocol.ts';
import {
  createDefaultProgress,
  createDefaultUpgrades,
  getChopRequired,
  getDecorTipBonus,
  getMaxSeats,
  getPatienceMultiplier,
  getRecipeIdForItem,
  getStoveCookDuration,
  getStoveCookOutput,
  getUpgradeCost,
  isCookableOnStove,
  isFinishedDish,
  RECIPE_LIST,
  RECIPES,
  UPGRADE_DEFS,
} from './src/shared/recipes.ts';
import type {
  PersistentProgress,
  RecipeId,
  UpgradeId,
} from './src/shared/recipes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Unambiguous room code alphabet (excludes 0/O/1/I)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DISCONNECT_GRACE_MS = 120_000;
const LOBBY_IDLE_TTL_MS = 20 * 60_000;
const MAX_ROOMS = 250;
const INTERACT_COOLDOWN_MS = 110;
const MOVE_RATE_MIN_MS = 32;

// --- ATOMIC SERVER-SIDE PROGRESSION STORE ---
const LEGACY_DATA_DIR = path.resolve(__dirname, 'data');
const LEGACY_PROGRESS_FILE = path.resolve(LEGACY_DATA_DIR, 'progress.json');
const CONFIGURED_DATA_DIR = process.env.DATA_DIR?.trim();
const DATA_DIR = CONFIGURED_DATA_DIR ? path.resolve(CONFIGURED_DATA_DIR) : LEGACY_DATA_DIR;
const PROGRESS_FILE = path.resolve(DATA_DIR, 'progress.json');
const SAFE_DATA_BOUNDARY = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;
let storageMode: 'volume' | 'local' = CONFIGURED_DATA_DIR ? 'volume' : 'local';
let storageWritable = false;

function ensureDataDir(): boolean {
  try {
    if (!PROGRESS_FILE.startsWith(SAFE_DATA_BOUNDARY)) {
      console.error('Refusing to use progress path outside DATA_DIR boundary.');
      return false;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.accessSync(DATA_DIR, fs.constants.W_OK);
    storageWritable = true;
    return true;
  } catch (err) {
    storageWritable = false;
    console.warn(`DATA_DIR "${DATA_DIR}" is not writable yet:`, err);
    return false;
  }
}

function parseProgressData(raw: string): PersistentProgress {
  const parsed = JSON.parse(raw) as Partial<PersistentProgress>;
  const defaults = createDefaultUpgrades();
  const upgrades = { ...defaults };
  for (const def of UPGRADE_DEFS) {
    const v = parsed.upgrades?.[def.id];
    if (typeof v === 'number' && Number.isFinite(v)) {
      upgrades[def.id] = Math.max(0, Math.min(def.costs.length, Math.floor(v)));
    }
  }
  return {
    walletCoins:
      typeof parsed.walletCoins === 'number' && Number.isFinite(parsed.walletCoins)
        ? Math.max(0, Math.floor(parsed.walletCoins))
        : 0,
    upgrades,
    lifetimeServed:
      typeof parsed.lifetimeServed === 'number' && Number.isFinite(parsed.lifetimeServed)
        ? Math.max(0, Math.floor(parsed.lifetimeServed))
        : 0,
    lifetimeFailed:
      typeof parsed.lifetimeFailed === 'number' && Number.isFinite(parsed.lifetimeFailed)
        ? Math.max(0, Math.floor(parsed.lifetimeFailed))
        : 0,
    bestScore:
      typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
        ? Math.max(0, Math.floor(parsed.bestScore))
        : 0,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
  };
}

function writeFileAtomic(targetPath: string, content: string): void {
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function loadProgress(): PersistentProgress {
  if (!PROGRESS_FILE.startsWith(SAFE_DATA_BOUNDARY)) {
    return createDefaultProgress();
  }
  ensureDataDir();

  // 1. Existing target progress.json takes strict priority — never overwrite it.
  if (fs.existsSync(PROGRESS_FILE)) {
    try {
      const raw = fs.readFileSync(PROGRESS_FILE, 'utf8');
      return parseProgressData(raw);
    } catch (err) {
      // Preserve unreadable file for manual recovery instead of silently overwriting it.
      const backupPath = `${PROGRESS_FILE}.corrupt-${Date.now()}.bak`;
      try {
        fs.copyFileSync(PROGRESS_FILE, backupPath);
        console.error(
          `Failed to parse ${PROGRESS_FILE}; backed up to ${backupPath}.`,
          err
        );
      } catch (bakErr) {
        console.error(`Failed to parse or back up ${PROGRESS_FILE}:`, bakErr);
      }
      return createDefaultProgress();
    }
  }

  // 2. Safe one-way migration from legacy ./data/progress.json when DATA_DIR points elsewhere.
  if (PROGRESS_FILE !== LEGACY_PROGRESS_FILE && fs.existsSync(LEGACY_PROGRESS_FILE)) {
    try {
      const legacyRaw = fs.readFileSync(LEGACY_PROGRESS_FILE, 'utf8');
      const migrated = parseProgressData(legacyRaw);
      if (ensureDataDir() && !fs.existsSync(PROGRESS_FILE)) {
        writeFileAtomic(PROGRESS_FILE, JSON.stringify(migrated, null, 2));
        console.log(`Migrated legacy progress from ${LEGACY_PROGRESS_FILE} to ${PROGRESS_FILE}`);
      } else {
        console.warn(`Loaded legacy progress from ${LEGACY_PROGRESS_FILE} (DATA_DIR not writable yet).`);
      }
      return migrated;
    } catch (err) {
      console.error(`Could not migrate legacy progress from ${LEGACY_PROGRESS_FILE}:`, err);
    }
  }

  return createDefaultProgress();
}

let sharedProgress: PersistentProgress = loadProgress();

function saveProgressAtomic(): void {
  try {
    if (!ensureDataDir()) return;
    sharedProgress.updatedAt = Date.now();
    writeFileAtomic(PROGRESS_FILE, JSON.stringify(sharedProgress, null, 2));
  } catch (err) {
    console.error(`Failed to persist restaurant progress to ${PROGRESS_FILE}:`, err);
  }
}

function isValidUpgradeId(raw: unknown): raw is UpgradeId {
  return typeof raw === 'string' && UPGRADE_DEFS.some((u) => u.id === raw);
}

function purchaseUpgrade(upgradeId: UpgradeId): {
  ok: boolean;
  error?: string;
  toast?: string;
} {
  const def = UPGRADE_DEFS.find((u) => u.id === upgradeId);
  if (!def) return { ok: false, error: 'Upgrade not found.' };
  const currentLv = sharedProgress.upgrades[upgradeId] ?? 0;
  const cost = getUpgradeCost(upgradeId, currentLv);
  if (cost === null) {
    return { ok: false, error: `${def.name} is already max level!` };
  }
  if (sharedProgress.walletCoins < cost) {
    return { ok: false, error: `Need ${cost} coins (have ${sharedProgress.walletCoins}).` };
  }
  sharedProgress.walletCoins -= cost;
  sharedProgress.upgrades[upgradeId] = currentLv + 1;
  saveProgressAtomic();
  return {
    ok: true,
    toast: `Upgraded ${def.name} to Lv ${currentLv + 1}!`,
  };
}

// --- ROOM & PLAYER TYPES ---
interface ServerPlayer {
  id: string;
  sessionToken: string;
  socketId: string | null;
  slot: 0 | 1;
  name: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  x: number;
  z: number;
  yaw: number;
  speedNorm: number;
  holding: HeldItem | null;
  disconnectedAt: number | null;
  lastMoveAt: number;
  lastInteractAt: number;
}

interface ServerStation extends StationSpec {
  placedItem: HeldItem | null;
  cookTime: number;
  burnTime: number;
  chopSteps: number;
}

interface ServerCustomer {
  id: number;
  seatIndex: number;
  state: CustomerState;
  stateTimer: number;
  appearanceSeed: number;
  recipeId: RecipeId;
  orderId: number | null;
  x: number;
  z: number;
  yaw: number;
  happy: boolean;
  patience: number;
  maxPatience: number;
}

interface ServerRoom {
  code: string;
  phase: RoomPhase;
  players: ServerPlayer[];
  stations: ServerStation[];
  customers: ServerCustomer[];
  orders: ActiveOrder[];
  nextOrderId: number;
  nextCustomerId: number;
  nextCustomerSpawnTimer: number;
  shiftTimeRemaining: number;
  shiftDuration: number;
  sessionCoins: number;
  score: number;
  servedCount: number;
  failedCount: number;
  satisfactionSamples: number[];
  lastResults: SessionSummary | null;
  sinkRunning: boolean;
  sinkTimer: number;
  createdAt: number;
  lastActivityAt: number;
  lastSnapshotBroadcastAt: number;
  dirty: boolean;
}

interface SocketMeta {
  roomCode: string | null;
  playerId: string | null;
}

const rooms = new Map<string, ServerRoom>();
const socketMeta = new WeakMap<Socket, SocketMeta>();

function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14);
  return cleaned.length > 0 ? cleaned : fallback;
}

function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = crypto.randomBytes(GAME_CONSTANTS.ROOM_CODE_LEN);
    let code = '';
    for (let i = 0; i < GAME_CONSTANTS.ROOM_CODE_LEN; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!rooms.has(code)) return code;
  }
  throw new Error('Could not allocate unique room code');
}

function tokensEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createInitialStations(): ServerStation[] {
  return STATION_SPECS.map((spec) => ({
    ...spec,
    placedItem: null,
    cookTime: 0,
    burnTime: 0,
    chopSteps: 0,
  }));
}

function cloneItem(item: HeldItem | null): HeldItem | null {
  if (!item) return null;
  return item.plate ? { id: item.id, plate: { ...item.plate } } : { id: item.id };
}

function computeSatisfaction(room: ServerRoom): number {
  if (room.satisfactionSamples.length === 0) return 100;
  const avg =
    room.satisfactionSamples.reduce((acc, v) => acc + v, 0) /
    room.satisfactionSamples.length;
  return Math.max(0, Math.min(100, Math.round(avg)));
}

function pickRecipeForShift(room: ServerRoom): RecipeId {
  // Always rotate cleanly across Classic Burger, Pizza, and Strawberry Pancake
  const idx = (room.nextCustomerId - 1) % RECIPE_LIST.length;
  return RECIPE_LIST[idx].id;
}

function spawnCustomer(room: ServerRoom): boolean {
  const maxSeats = getMaxSeats(sharedProgress.upgrades);
  const occupied = new Set(room.customers.map((c) => c.seatIndex));
  let chosenSeat = -1;
  for (let i = 0; i < maxSeats; i++) {
    if (!occupied.has(i)) {
      chosenSeat = i;
      break;
    }
  }
  if (chosenSeat === -1) return false;

  const seat = DINING_SEATS[chosenSeat];
  const recipeId = pickRecipeForShift(room);
  const recipe = RECIPES[recipeId];
  const maxPatience = Math.round(
    recipe.basePatienceSec * getPatienceMultiplier(sharedProgress.upgrades)
  );
  const cid = room.nextCustomerId++;

  room.customers.push({
    id: cid,
    seatIndex: chosenSeat,
    state: 'ARRIVING',
    stateTimer: 0,
    appearanceSeed: cid,
    recipeId,
    orderId: null,
    x: seat.entryX,
    z: seat.entryZ,
    yaw: Math.atan2(seat.seatX - seat.entryX, seat.seatZ - seat.entryZ),
    happy: true,
    patience: maxPatience,
    maxPatience,
  });
  return true;
}

function resetRoomForShift(room: ServerRoom): void {
  room.phase = 'playing';
  room.stations = createInitialStations();
  room.customers = [];
  room.orders = [];
  room.nextOrderId = 1;
  room.nextCustomerId = 1;
  room.shiftDuration = GAME_CONSTANTS.SHIFT_DURATION_SEC;
  room.shiftTimeRemaining = GAME_CONSTANTS.SHIFT_DURATION_SEC;
  room.sessionCoins = 0;
  room.score = 0;
  room.servedCount = 0;
  room.failedCount = 0;
  room.satisfactionSamples = [];
  room.lastResults = null;
  room.sinkRunning = false;
  room.sinkTimer = 0;
  room.players.forEach((p) => {
    const sp = GAME_CONSTANTS.PLAYER_SPAWNS[p.slot];
    p.x = sp.x;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.speedNorm = 0;
    p.holding = null;
  });
  // Spawn first two guests right away so the diner comes alive immediately!
  spawnCustomer(room);
  room.nextCustomerSpawnTimer = 5.5;
  room.lastActivityAt = Date.now();
}

function toRoomSnapshot(room: ServerRoom): RoomSnapshot {
  const players: PlayerSnapshot[] = room.players.map((p) => ({
    id: p.id,
    slot: p.slot,
    name: p.name,
    ready: p.ready,
    connected: p.connected,
    isHost: p.isHost,
    x: Number(p.x.toFixed(3)),
    z: Number(p.z.toFixed(3)),
    yaw: Number(p.yaw.toFixed(3)),
    speedNorm: Number(p.speedNorm.toFixed(2)),
    holding: cloneItem(p.holding),
  }));

  const stations: StationSnapshot[] = room.stations.map((s) => ({
    id: s.id,
    placedItem: cloneItem(s.placedItem),
    cookTime: Number(s.cookTime.toFixed(2)),
    burnTime: Number(s.burnTime.toFixed(2)),
    chopSteps: s.chopSteps,
  }));

  const customers: CustomerSnapshot[] = room.customers.map((c) => ({
    id: c.id,
    seatIndex: c.seatIndex,
    state: c.state,
    appearanceSeed: c.appearanceSeed,
    recipeId: c.recipeId,
    orderId: c.orderId,
    x: Number(c.x.toFixed(3)),
    z: Number(c.z.toFixed(3)),
    yaw: Number(c.yaw.toFixed(3)),
    happy: c.happy,
    patience: Number(c.patience.toFixed(1)),
    maxPatience: c.maxPatience,
  }));

  return {
    code: room.code,
    phase: room.phase,
    players,
    stations,
    customers,
    orders: room.orders.map((o) => ({
      ...o,
      timeRemaining: Number(o.timeRemaining.toFixed(1)),
    })),
    coins: sharedProgress.walletCoins,
    sessionCoins: room.sessionCoins,
    score: room.score,
    servedCount: room.servedCount,
    failedCount: room.failedCount,
    satisfaction: computeSatisfaction(room),
    shiftTimeRemaining: Number(Math.max(0, room.shiftTimeRemaining).toFixed(1)),
    shiftDuration: room.shiftDuration,
    upgrades: { ...sharedProgress.upgrades },
    bestScore: sharedProgress.bestScore,
    lastResults: room.lastResults,
    sinkRunning: room.sinkRunning,
    sinkTimer: Number(room.sinkTimer.toFixed(2)),
    serverTime: Date.now(),
  };
}

function clampCoord(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getAuthenticatedSession(socket: Socket): {
  room: ServerRoom;
  player: ServerPlayer;
} | null {
  const meta = socketMeta.get(socket);
  if (!meta?.roomCode || !meta.playerId) return null;
  const room = rooms.get(meta.roomCode);
  if (!room) return null;
  const player = room.players.find((p) => p.id === meta.playerId);
  if (!player || player.socketId !== socket.id) return null;
  return { room, player };
}

function allowedOriginsList(): string[] {
  const origins: string[] = [];
  const pushOrigin = (raw: string | undefined) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    try {
      const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
      origins.push(new URL(candidate).origin);
    } catch {
      // ignore malformed env
    }
  };
  pushOrigin(process.env.APP_URL);
  pushOrigin(process.env.RAILWAY_PUBLIC_DOMAIN);
  if (process.env.ALLOWED_ORIGINS) {
    for (const entry of process.env.ALLOWED_ORIGINS.split(',')) {
      pushOrigin(entry);
    }
  }
  return origins;
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const configured = allowedOriginsList();
  if (configured.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname;
    // Allow local dev and Capacitor Android/iOS WebView origins (https://localhost, capacitor://localhost)
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host.endsWith('.run.app')) return true;
  } catch {
    return false;
  }
  return !IS_PROD;
}

async function main() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    let connectedPlayers = 0;
    rooms.forEach((r) => {
      connectedPlayers += r.players.filter((p) => p.connected).length;
    });
    res.json({
      ok: true,
      status: 'healthy',
      mode: IS_PROD ? 'production' : 'development',
      uptimeSec: Math.floor(process.uptime()),
      activeRooms: rooms.size,
      connectedPlayers,
      storage: {
        mode: storageMode,
        writable: storageWritable,
        hasProgressFile: fs.existsSync(PROGRESS_FILE),
      },
    });
  });

  // Safe shared restaurant progress endpoints (used by Solo & Menu Upgrade Shop)
  app.get('/api/progress', (_req, res) => {
    res.json({ ok: true, progress: sharedProgress });
  });

  app.post('/api/progress/upgrade', (req, res) => {
    const upgradeId = req.body?.upgradeId;
    if (!isValidUpgradeId(upgradeId)) {
      res.status(400).json({ ok: false, error: 'Invalid upgrade.' });
      return;
    }
    const result = purchaseUpgrade(upgradeId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    // Sync updated wallet/upgrades into any live rooms
    rooms.forEach((room) => {
      io.to(room.code).emit('room:state', toRoomSnapshot(room));
    });
    res.json({ ok: true, toast: result.toast, progress: sharedProgress });
  });

  // Record a solo shift result into persistent wallet & best score (bounded & validated)
  app.post('/api/progress/solo-result', (req, res) => {
    const served = Number(req.body?.servedCount);
    const failed = Number(req.body?.failedCount);
    const earned = Number(req.body?.sessionCoins);
    const score = Number(req.body?.sessionScore);
    if (
      !Number.isFinite(served) ||
      !Number.isFinite(failed) ||
      !Number.isFinite(earned) ||
      !Number.isFinite(score)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid shift summary.' });
      return;
    }
    const safeServed = Math.max(0, Math.min(80, Math.floor(served)));
    const safeFailed = Math.max(0, Math.min(80, Math.floor(failed)));
    const maxReasonableCoins = safeServed * 35;
    const safeCoins = Math.max(0, Math.min(maxReasonableCoins, Math.floor(earned)));
    const safeScore = Math.max(0, Math.min(safeServed * 450, Math.floor(score)));

    sharedProgress.walletCoins += safeCoins;
    sharedProgress.lifetimeServed += safeServed;
    sharedProgress.lifetimeFailed += safeFailed;
    if (safeScore > sharedProgress.bestScore) {
      sharedProgress.bestScore = safeScore;
    }
    saveProgressAtomic();
    res.json({ ok: true, progress: sharedProgress });
  });

  const httpServer = createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (isOriginAllowed(origin)) {
          cb(null, true);
        } else {
          cb(new Error('Origin not allowed'));
        }
      },
      methods: ['GET', 'POST'],
    },
    pingInterval: 10_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 16 * 1024,
  });

  function broadcastRoomState(room: ServerRoom): void {
    room.lastSnapshotBroadcastAt = Date.now();
    room.dirty = false;
    io.to(room.code).emit('room:state', toRoomSnapshot(room));
  }

  function emitEffect(room: ServerRoom, event: GameEffectEvent): void {
    io.to(room.code).emit('game:effect', event);
  }

  function endShift(room: ServerRoom): void {
    if (room.phase !== 'playing') return;
    room.phase = 'results';
    room.shiftTimeRemaining = 0;

    if (room.score > sharedProgress.bestScore) {
      sharedProgress.bestScore = room.score;
    }
    sharedProgress.lifetimeServed += room.servedCount;
    sharedProgress.lifetimeFailed += room.failedCount;
    saveProgressAtomic();

    const summary: SessionSummary = {
      servedCount: room.servedCount,
      failedCount: room.failedCount,
      sessionCoins: room.sessionCoins,
      sessionScore: room.score,
      satisfaction: computeSatisfaction(room),
      walletCoins: sharedProgress.walletCoins,
      bestScore: sharedProgress.bestScore,
      durationSec: room.shiftDuration,
    };
    room.lastResults = summary;

    emitEffect(room, {
      type: 'shift_end',
      toast: `Shift complete! Served ${summary.servedCount} · Earned ${summary.sessionCoins} coins!`,
    });
    broadcastRoomState(room);
  }

  function detachPlayerFromSocket(socket: Socket, explicitLeave: boolean): void {
    const meta = socketMeta.get(socket);
    if (!meta?.roomCode || !meta.playerId) return;

    const room = rooms.get(meta.roomCode);
    const { playerId } = meta;
    socketMeta.set(socket, { roomCode: null, playerId: null });
    if (!room) return;

    socket.leave(room.code);
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const player = room.players[idx];

    if (explicitLeave) {
      room.players.splice(idx, 1);
      if (room.players.length === 0) {
        rooms.delete(room.code);
        return;
      }
      if (player.isHost) {
        room.players[0].isHost = true;
      }
      if (room.phase === 'lobby') {
        room.players.forEach((p) => {
          p.ready = false;
        });
      }
      room.lastActivityAt = Date.now();
      io.to(room.code).emit('room:notice', {
        message: `${player.name} left the kitchen.`,
      });
      broadcastRoomState(room);
      return;
    }

    if (player.socketId === socket.id) {
      player.connected = false;
      player.socketId = null;
      player.speedNorm = 0;
      player.disconnectedAt = Date.now();
      room.lastActivityAt = Date.now();
      io.to(room.code).emit('room:notice', {
        message: `${player.name} disconnected. Waiting to reconnect...`,
      });
      broadcastRoomState(room);
    }
  }

  function handleStationInteract(
    room: ServerRoom,
    player: ServerPlayer,
    stationId: string,
    clientX?: number,
    clientZ?: number
  ): ActionAck {
    if (room.phase !== 'playing') {
      return { ok: false, error: 'Shift is not currently active.' };
    }
    const now = Date.now();
    if (now - player.lastInteractAt < INTERACT_COOLDOWN_MS) {
      return { ok: false };
    }

    const st = room.stations.find((s) => s.id === stationId);
    if (!st) {
      return { ok: false, error: 'Station not found.' };
    }

    if (
      typeof clientX === 'number' &&
      typeof clientZ === 'number' &&
      Number.isFinite(clientX) &&
      Number.isFinite(clientZ)
    ) {
      const dxC = clientX - player.x;
      const dzC = clientZ - player.z;
      if (Math.hypot(dxC, dzC) <= 1.4) {
        player.x = clampCoord(
          clientX,
          GAME_CONSTANTS.KITCHEN_BOUNDS.minX,
          GAME_CONSTANTS.KITCHEN_BOUNDS.maxX
        );
        player.z = clampCoord(
          clientZ,
          GAME_CONSTANTS.KITCHEN_BOUNDS.minZ,
          GAME_CONSTANTS.KITCHEN_BOUNDS.maxZ
        );
      }
    }

    const dist = Math.hypot(st.interactX - player.x, st.interactZ - player.z);
    if (dist > st.radius + 1.15) {
      return { ok: false, error: 'Move closer to interact.' };
    }

    player.lastInteractAt = now;
    player.yaw = Math.atan2(st.worldX - player.x, st.worldZ - player.z);
    room.lastActivityAt = now;

    const held = player.holding;
    const chopRequired = getChopRequired(sharedProgress.upgrades);
    let toast = '';

    const setStationItem = (item: HeldItem | null) => {
      const keepChop = Boolean(item && st.placedItem && st.placedItem.id === item.id);
      st.placedItem = cloneItem(item);
      if (!keepChop) {
        st.cookTime = 0;
        st.burnTime = 0;
        st.chopSteps = 0;
      }
    };

    const tryServeDish = (dishId: FoodItemId, consumeHeld: boolean): ActionAck => {
      const recipeId = getRecipeIdForItem(dishId);
      if (!recipeId) {
        return { ok: false, error: 'That dish is not finished yet!' };
      }
      // Match the most urgent active order for this exact recipe!
      let matchIdx = -1;
      let lowestTime = Infinity;
      for (let i = 0; i < room.orders.length; i++) {
        const o = room.orders[i];
        if (o.recipeId === recipeId && o.timeRemaining < lowestTime) {
          lowestTime = o.timeRemaining;
          matchIdx = i;
        }
      }

      if (matchIdx === -1) {
        const recipeName = RECIPES[recipeId].name;
        toast = `No customer ordered ${recipeName} right now!`;
        emitEffect(room, { type: 'hint', playerId: player.id, stationId: st.id, toast });
        return { ok: false, error: toast };
      }

      // Atomic removal prevents duplicate reward claims
      const order = room.orders.splice(matchIdx, 1)[0];
      if (consumeHeld) {
        player.holding = null;
      } else {
        setStationItem(null);
      }

      // Transition matching customer to EATING state!
      const customer = room.customers.find((c) => c.id === order.customerId);
      if (customer && customer.state === 'ORDERING') {
        customer.state = 'EATING';
        customer.stateTimer = GAME_CONSTANTS.CUSTOMER_EAT_SEC;
        customer.happy = true;
        customer.orderId = null;
      }

      const ratio = Math.max(0, Math.min(1, order.timeRemaining / Math.max(1, order.maxTime)));
      const recipe = RECIPES[order.recipeId];
      const speedTip = ratio > 0.65 ? 6 : ratio > 0.35 ? 3 : 0;
      const decorTip = getDecorTipBonus(sharedProgress.upgrades);
      const totalCoins = recipe.baseCoins + speedTip + decorTip;
      const timeBonusScore = Math.round(ratio * 80);
      const totalScore = recipe.baseScore + timeBonusScore;

      room.servedCount += 1;
      room.sessionCoins += totalCoins;
      room.score += totalScore;
      sharedProgress.walletCoins += totalCoins;
      room.satisfactionSamples.push(Math.round(55 + ratio * 45));
      saveProgressAtomic();

      toast = `${player.name} served ${recipe.name}! +${totalCoins}c (+${totalScore} pts)`;
      emitEffect(room, { type: 'serve', playerId: player.id, stationId: st.id, toast });
      broadcastRoomState(room);
      return { ok: true, toast };
    };

    const handleCombine = (result: HeldItem) => {
      if (result.id === 'classic_burger') {
        toast = 'Classic Burger ready! Serve it at the pass!';
        emitEffect(room, { type: 'cook_ready', playerId: player.id, stationId: st.id, toast });
      } else if (result.id === 'raw_pizza') {
        toast = 'Raw Pizza ready! Bake it on the stove!';
        emitEffect(room, { type: 'assemble', playerId: player.id, stationId: st.id, toast });
      } else if (result.id === 'raw_pancake') {
        toast = 'Pancake Batter ready! Cook it on the stove!';
        emitEffect(room, { type: 'assemble', playerId: player.id, stationId: st.id, toast });
      } else {
        toast = `Stacked! ${getItemDisplayLabel(result)}`;
        emitEffect(room, { type: 'assemble', playerId: player.id, stationId: st.id, toast });
      }
    };

    const handleCounterInteract = (surface: 'counter' | 'pass') => {
      if (held && !st.placedItem) {
        setStationItem(held);
        player.holding = null;
        toast =
          st.hasBoard && (held.id === 'tomato' || held.id === 'lettuce')
            ? `Tap to chop ${FOOD_META[held.id].label} (${chopRequired}x)`
            : `Placed ${getItemDisplayLabel(held)} on ${surface}`;
        emitEffect(room, { type: 'place', playerId: player.id, stationId: st.id });
        return;
      }
      if (!held && st.placedItem) {
        player.holding = cloneItem(st.placedItem);
        setStationItem(null);
        toast = `Picked up ${getItemDisplayLabel(player.holding)}`;
        emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
        return;
      }
      if (held && st.placedItem && canCombineItems(held, st.placedItem)) {
        const combined = combineItems(held, st.placedItem);
        setStationItem(combined);
        player.holding = null;
        handleCombine(combined);
        return;
      }
      if (held && st.placedItem) {
        const onCounter = cloneItem(st.placedItem);
        setStationItem(held);
        player.holding = onCounter;
        toast = `Swapped for ${getItemDisplayLabel(onCounter)}`;
        emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
      }
    };

    switch (st.kind) {
      case 'crate': {
        if (!st.ingredient) break;
        if (!held) {
          player.holding = { id: st.ingredient };
          toast = `Picked up ${INGREDIENT_META[st.ingredient].label}`;
          emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
        } else if (held.id === st.ingredient) {
          player.holding = null;
          toast = `Returned ${INGREDIENT_META[st.ingredient].label}`;
          emitEffect(room, { type: 'place', playerId: player.id, stationId: st.id });
        } else if (!isFinishedDish(held.id) && held.id !== 'burger_plate') {
          const prevLabel = FOOD_META[held.id].label;
          player.holding = { id: st.ingredient };
          toast = `Swapped ${prevLabel} for ${INGREDIENT_META[st.ingredient].label}`;
          emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
        } else {
          toast = 'Place your dish on a counter first';
          emitEffect(room, { type: 'hint', playerId: player.id, stationId: st.id });
        }
        break;
      }

      case 'trash': {
        if (held) {
          toast = `Tossed ${getItemDisplayLabel(held)}`;
          player.holding = null;
          emitEffect(room, { type: 'trash', playerId: player.id, stationId: st.id });
        } else {
          toast = 'Bin is empty';
          emitEffect(room, { type: 'trash', playerId: player.id, stationId: st.id });
        }
        break;
      }

      case 'stove': {
        if (held && !st.placedItem) {
          if (isCookableOnStove(held.id)) {
            setStationItem({ id: held.id });
            player.holding = null;
            toast = `Cooking ${FOOD_META[held.id].label}! Watch the bar.`;
            emitEffect(room, { type: 'place', playerId: player.id, stationId: st.id });
          } else {
            toast = 'Cook Patty, Raw Pizza, or Pancake Batter here';
            emitEffect(room, { type: 'hint', playerId: player.id, stationId: st.id });
          }
        } else if (!held && st.placedItem) {
          const picked = cloneItem(st.placedItem)!;
          setStationItem(null);
          player.holding = picked;
          emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
          if (picked.id === 'burnt_patty' || picked.id === 'burnt_food') {
            toast = 'Oh no, burnt! Toss it in the bin.';
          } else if (picked.id === 'cooked_patty') {
            toast = 'Perfect Grilled Patty!';
          } else if (isFinishedDish(picked.id)) {
            toast = `${FOOD_META[picked.id].label} ready! Serve at the pass!`;
          } else {
            toast = `Picked up ${FOOD_META[picked.id].label}`;
          }
        } else if (held && st.placedItem) {
          if (
            held.id === 'burger_plate' &&
            st.placedItem.id === 'cooked_patty' &&
            canCombineItems(held, st.placedItem)
          ) {
            const combined = combineItems(held, st.placedItem);
            setStationItem(null);
            player.holding = combined;
            handleCombine(combined);
          } else {
            toast = 'Stove pan is busy';
            emitEffect(room, { type: 'hint', playerId: player.id, stationId: st.id });
          }
        } else {
          toast = 'Bring a Patty, Raw Pizza, or Pancake Batter';
          emitEffect(room, { type: 'place', playerId: player.id, stationId: st.id });
        }
        break;
      }

      case 'sink': {
        if (held) {
          if (!st.placedItem) {
            setStationItem(held);
            player.holding = null;
            room.sinkRunning = true;
            room.sinkTimer = 2.6;
            toast = `Rinsing ${getItemDisplayLabel(st.placedItem)}`;
            emitEffect(room, { type: 'water', playerId: player.id, stationId: st.id });
          } else {
            const onSink = cloneItem(st.placedItem);
            setStationItem(held);
            player.holding = onSink;
            toast = `Swapped for ${getItemDisplayLabel(onSink)}`;
            emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
          }
        } else if (st.placedItem) {
          const picked = cloneItem(st.placedItem)!;
          setStationItem(null);
          player.holding = picked;
          toast = `Picked up ${getItemDisplayLabel(picked)}`;
          emitEffect(room, { type: 'pickup', playerId: player.id, stationId: st.id });
        } else {
          room.sinkRunning = !room.sinkRunning;
          room.sinkTimer = room.sinkRunning ? 3.5 : 0;
          toast = room.sinkRunning ? 'Faucet on' : 'Faucet off';
          emitEffect(room, { type: 'water', playerId: player.id, stationId: st.id });
        }
        break;
      }

      case 'serve': {
        if (held && isFinishedDish(held.id)) {
          return tryServeDish(held.id, true);
        }
        if (!held && st.placedItem && isFinishedDish(st.placedItem.id)) {
          return tryServeDish(st.placedItem.id, false);
        }
        if (st.hasBell) {
          if (held && held.id === 'burger_plate' && held.plate) {
            const miss = missingPlateParts(held.plate);
            toast = `Almost! Still needs: ${miss.join(', ')}`;
            emitEffect(room, { type: 'hint', playerId: player.id, stationId: st.id });
          } else {
            toast =
              room.orders.length > 0
                ? 'Bring a requested meal here to serve!'
                : 'Order up! Ding!';
            emitEffect(room, { type: 'bell', playerId: player.id, stationId: st.id });
          }
          break;
        }
        handleCounterInteract('pass');
        break;
      }

      case 'prep': {
        if (
          st.hasBoard &&
          !held &&
          st.placedItem &&
          (st.placedItem.id === 'tomato' || st.placedItem.id === 'lettuce')
        ) {
          const veg = st.placedItem.id;
          st.chopSteps += 1;
          if (st.chopSteps >= chopRequired) {
            const resultId: FoodItemId =
              veg === 'tomato' ? 'sliced_tomato' : 'chopped_lettuce';
            setStationItem({ id: resultId });
            toast = `${FOOD_META[resultId].label} ready!`;
            emitEffect(room, {
              type: 'cook_ready',
              playerId: player.id,
              stationId: st.id,
              toast,
            });
          } else {
            toast = `Chopping... ${st.chopSteps}/${chopRequired}`;
            emitEffect(room, { type: 'chop', playerId: player.id, stationId: st.id });
          }
          break;
        }
        if (st.hasBoard && !held && !st.placedItem) {
          toast = 'Place a Tomato or Lettuce here to chop';
          emitEffect(room, { type: 'chop', playerId: player.id, stationId: st.id });
          break;
        }
        handleCounterInteract('counter');
        break;
      }
    }

    broadcastRoomState(room);
    return { ok: true, toast };
  }

  io.on('connection', (socket) => {
    socketMeta.set(socket, { roomCode: null, playerId: null });

    socket.on('room:create', (payload, cb) => {
      try {
        if (rooms.size >= MAX_ROOMS) {
          cb({ ok: false, error: 'Kitchen servers are busy right now. Try again shortly.' });
          return;
        }
        detachPlayerFromSocket(socket, true);

        const code = generateRoomCode();
        const playerId = crypto.randomUUID();
        const sessionToken = crypto.randomBytes(16).toString('hex');
        const spawn = GAME_CONSTANTS.PLAYER_SPAWNS[0];
        const playerName = sanitizePlayerName(payload?.playerName, 'Chef Mochi');

        const host: ServerPlayer = {
          id: playerId,
          sessionToken,
          socketId: socket.id,
          slot: 0,
          name: playerName,
          ready: false,
          connected: true,
          isHost: true,
          x: spawn.x,
          z: spawn.z,
          yaw: spawn.yaw,
          speedNorm: 0,
          holding: null,
          disconnectedAt: null,
          lastMoveAt: 0,
          lastInteractAt: 0,
        };

        const now = Date.now();
        const room: ServerRoom = {
          code,
          phase: 'lobby',
          players: [host],
          stations: createInitialStations(),
          customers: [],
          orders: [],
          nextOrderId: 1,
          nextCustomerId: 1,
          nextCustomerSpawnTimer: 0,
          shiftTimeRemaining: GAME_CONSTANTS.SHIFT_DURATION_SEC,
          shiftDuration: GAME_CONSTANTS.SHIFT_DURATION_SEC,
          sessionCoins: 0,
          score: 0,
          servedCount: 0,
          failedCount: 0,
          satisfactionSamples: [],
          lastResults: null,
          sinkRunning: false,
          sinkTimer: 0,
          createdAt: now,
          lastActivityAt: now,
          lastSnapshotBroadcastAt: now,
          dirty: false,
        };

        rooms.set(code, room);
        socketMeta.set(socket, { roomCode: code, playerId });
        socket.join(code);

        const snapshot = toRoomSnapshot(room);
        cb({ ok: true, room: snapshot, playerId, sessionToken });
        broadcastRoomState(room);
      } catch {
        cb({ ok: false, error: 'Could not create room. Please try again.' });
      }
    });

    socket.on('room:join', (payload, cb) => {
      const code = normalizeRoomCode(payload?.code);
      if (!ROOM_CODE_REGEX.test(code)) {
        cb({ ok: false, error: 'Enter a valid 6-character room code.' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        cb({ ok: false, error: 'Room not found. Double-check the code.' });
        return;
      }
      if (room.phase !== 'lobby') {
        cb({ ok: false, error: 'This kitchen has already started cooking.' });
        return;
      }
      if (room.players.length >= GAME_CONSTANTS.MAX_PLAYERS) {
        cb({ ok: false, error: 'This room is already full (2/2 chefs).' });
        return;
      }

      detachPlayerFromSocket(socket, true);

      const usedSlot = room.players[0]?.slot ?? -1;
      const slot: 0 | 1 = usedSlot === 0 ? 1 : 0;
      const spawn = GAME_CONSTANTS.PLAYER_SPAWNS[slot];
      const playerId = crypto.randomUUID();
      const sessionToken = crypto.randomBytes(16).toString('hex');
      const playerName = sanitizePlayerName(
        payload?.playerName,
        slot === 0 ? 'Chef Mochi' : 'Chef Matcha'
      );

      const joiner: ServerPlayer = {
        id: playerId,
        sessionToken,
        socketId: socket.id,
        slot,
        name: playerName,
        ready: false,
        connected: true,
        isHost: false,
        x: spawn.x,
        z: spawn.z,
        yaw: spawn.yaw,
        speedNorm: 0,
        holding: null,
        disconnectedAt: null,
        lastMoveAt: 0,
        lastInteractAt: 0,
      };

      room.players.push(joiner);
      room.lastActivityAt = Date.now();
      socketMeta.set(socket, { roomCode: code, playerId });
      socket.join(code);

      const snapshot = toRoomSnapshot(room);
      cb({ ok: true, room: snapshot, playerId, sessionToken });
      io.to(code).emit('room:notice', { message: `${playerName} joined the kitchen!` });
      broadcastRoomState(room);
    });

    socket.on('room:rejoin', (payload, cb) => {
      const code = normalizeRoomCode(payload?.code);
      const room = rooms.get(code);
      if (!room) {
        cb({ ok: false, error: 'Room expired or closed.' });
        return;
      }
      const player = room.players.find((p) => p.id === payload?.playerId);
      if (!player || !tokensEqual(player.sessionToken, payload?.sessionToken ?? '')) {
        cb({ ok: false, error: 'Session expired. Please rejoin from the lobby.' });
        return;
      }

      player.socketId = socket.id;
      player.connected = true;
      player.disconnectedAt = null;
      room.lastActivityAt = Date.now();

      socketMeta.set(socket, { roomCode: code, playerId: player.id });
      socket.join(code);

      const snapshot = toRoomSnapshot(room);
      cb({ ok: true, room: snapshot, playerId: player.id, sessionToken: player.sessionToken });
      io.to(code).emit('room:notice', { message: `${player.name} reconnected!` });
      broadcastRoomState(room);
    });

    socket.on('room:ready', (payload, cb) => {
      const session = getAuthenticatedSession(socket);
      if (!session) {
        cb?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      const { room, player } = session;
      if (room.phase !== 'lobby') {
        cb?.({ ok: false, error: 'Game already in progress.' });
        return;
      }
      player.ready = Boolean(payload?.ready);
      room.lastActivityAt = Date.now();
      broadcastRoomState(room);
      cb?.({ ok: true });
    });

    socket.on('room:start', (cb) => {
      const session = getAuthenticatedSession(socket);
      if (!session) {
        cb?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      const { room, player } = session;
      if (!player.isHost) {
        cb?.({ ok: false, error: 'Only the host can start the shift.' });
        return;
      }
      if (room.phase !== 'lobby') {
        cb?.({ ok: false, error: 'Shift already started.' });
        return;
      }
      if (room.players.length < 2) {
        cb?.({ ok: false, error: 'Wait for a partner chef to join before starting.' });
        return;
      }
      if (!room.players.every((p) => p.connected && p.ready)) {
        cb?.({ ok: false, error: 'Both chefs must be connected and Ready!' });
        return;
      }

      resetRoomForShift(room);
      emitEffect(room, {
        type: 'bell',
        toast: 'Shift started! Guests are arriving in the dining room!',
      });
      broadcastRoomState(room);
      cb?.({ ok: true });
    });

    socket.on('room:next_shift', (cb) => {
      const session = getAuthenticatedSession(socket);
      if (!session) {
        cb?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      const { room, player } = session;
      if (!player.isHost) {
        cb?.({ ok: false, error: 'Only the host can start the next shift.' });
        return;
      }
      if (room.phase !== 'results') {
        cb?.({ ok: false, error: 'Finish the current shift first.' });
        return;
      }
      resetRoomForShift(room);
      emitEffect(room, {
        type: 'bell',
        toast: 'New shift open! Keep those orders rolling!',
      });
      broadcastRoomState(room);
      cb?.({ ok: true });
    });

    socket.on('upgrade:buy', (payload, cb) => {
      const session = getAuthenticatedSession(socket);
      if (!session) {
        cb?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      if (!isValidUpgradeId(payload?.upgradeId)) {
        cb?.({ ok: false, error: 'Invalid upgrade.' });
        return;
      }
      const result = purchaseUpgrade(payload.upgradeId);
      if (!result.ok) {
        cb?.({ ok: false, error: result.error });
        return;
      }
      // Broadcast to all active rooms so wallet & decor stay synced across clients
      rooms.forEach((r) => {
        emitEffect(r, { type: 'upgrade_bought', toast: result.toast });
        broadcastRoomState(r);
      });
      cb?.({ ok: true, toast: result.toast, progress: sharedProgress });
    });

    socket.on('room:leave', (cb) => {
      detachPlayerFromSocket(socket, true);
      cb?.({ ok: true });
    });

    socket.on('player:move', (payload) => {
      const session = getAuthenticatedSession(socket);
      if (!session) return;
      const { room, player } = session;
      if (room.phase !== 'playing') return;

      const now = Date.now();
      if (now - player.lastMoveAt < MOVE_RATE_MIN_MS) return;

      if (
        !payload ||
        typeof payload.x !== 'number' ||
        typeof payload.z !== 'number' ||
        typeof payload.yaw !== 'number' ||
        typeof payload.speedNorm !== 'number' ||
        !Number.isFinite(payload.x) ||
        !Number.isFinite(payload.z) ||
        !Number.isFinite(payload.yaw) ||
        !Number.isFinite(payload.speedNorm)
      ) {
        return;
      }

      const dtSec =
        player.lastMoveAt > 0 ? Math.min(0.25, (now - player.lastMoveAt) / 1000) : 0.08;
      const maxStep = GAME_CONSTANTS.MOVE_SPEED * dtSec * 1.9 + 0.35;
      const targetX = clampCoord(
        payload.x,
        GAME_CONSTANTS.KITCHEN_BOUNDS.minX,
        GAME_CONSTANTS.KITCHEN_BOUNDS.maxX
      );
      const targetZ = clampCoord(
        payload.z,
        GAME_CONSTANTS.KITCHEN_BOUNDS.minZ,
        GAME_CONSTANTS.KITCHEN_BOUNDS.maxZ
      );

      const dx = targetX - player.x;
      const dz = targetZ - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxStep && dist > 0) {
        player.x += (dx / dist) * maxStep;
        player.z += (dz / dist) * maxStep;
      } else {
        player.x = targetX;
        player.z = targetZ;
      }

      player.yaw = payload.yaw;
      player.speedNorm = clampCoord(payload.speedNorm, 0, 1);
      player.lastMoveAt = now;
      room.lastActivityAt = now;

      socket.to(room.code).emit('player:moved', {
        id: player.id,
        x: Number(player.x.toFixed(3)),
        z: Number(player.z.toFixed(3)),
        yaw: Number(player.yaw.toFixed(3)),
        speedNorm: Number(player.speedNorm.toFixed(2)),
      });
    });

    socket.on('station:interact', (payload, cb) => {
      const session = getAuthenticatedSession(socket);
      if (!session) {
        cb?.({ ok: false, error: 'Not connected to a room.' });
        return;
      }
      if (!payload || typeof payload.stationId !== 'string') {
        cb?.({ ok: false, error: 'Invalid station.' });
        return;
      }
      const ack = handleStationInteract(
        session.room,
        session.player,
        payload.stationId,
        payload.clientX,
        payload.clientZ
      );
      cb?.(ack);
    });

    socket.on('disconnect', () => {
      detachPlayerFromSocket(socket, false);
    });
  });

  // Authoritative 20 Hz simulation tick for active rooms
  const TICK_MS = 50;
  setInterval(() => {
    const now = Date.now();
    const dt = TICK_MS / 1000;

    rooms.forEach((room) => {
      if (room.phase !== 'playing') return;

      // 1. Shift countdown
      room.shiftTimeRemaining -= dt;
      room.dirty = true;
      if (room.shiftTimeRemaining <= 0) {
        endShift(room);
        return;
      }

      // 2. Stove cooking & burning (burger patty, raw pizza, raw pancake)
      const stove = room.stations.find((s) => s.id === 'stove_main');
      if (stove?.placedItem && isCookableOnStove(stove.placedItem.id)) {
        const cookDur = getStoveCookDuration(stove.placedItem.id, sharedProgress.upgrades);
        stove.cookTime += dt;
        if (stove.cookTime >= cookDur) {
          const out = getStoveCookOutput(stove.placedItem.id)!;
          stove.placedItem = { id: out };
          stove.cookTime = 0;
          stove.burnTime = 0;
          emitEffect(room, {
            type: 'cook_ready',
            stationId: stove.id,
            toast: `${FOOD_META[out].label} is done! Grab it before it burns!`,
          });
          broadcastRoomState(room);
        }
      } else if (
        stove?.placedItem &&
        (stove.placedItem.id === 'cooked_patty' ||
          stove.placedItem.id === 'pizza' ||
          stove.placedItem.id === 'strawberry_pancake')
      ) {
        const burnScale = 1 + (sharedProgress.upgrades.kitchen_speed ?? 0) * 0.1;
        stove.burnTime += dt;
        if (stove.burnTime >= GAME_CONSTANTS.BURN_DURATION * burnScale) {
          const burntId: FoodItemId =
            stove.placedItem.id === 'cooked_patty' ? 'burnt_patty' : 'burnt_food';
          stove.placedItem = { id: burntId };
          stove.burnTime = 0;
          emitEffect(room, {
            type: 'burn',
            stationId: stove.id,
            toast: 'Dish burnt! Toss it in the trash bin.',
          });
          broadcastRoomState(room);
        }
      }

      // 3. Sink timer
      if (room.sinkRunning) {
        room.sinkTimer -= dt;
        if (room.sinkTimer <= 0) {
          room.sinkRunning = false;
          room.sinkTimer = 0;
        }
      }

      // 4. Deterministic Customer AI State Machine
      const maxSeats = getMaxSeats(sharedProgress.upgrades);
      const elapsedShift = room.shiftDuration - room.shiftTimeRemaining;
      const spawnInterval = Math.max(5.5, 11.5 - elapsedShift * 0.032);

      if (room.customers.length < maxSeats) {
        room.nextCustomerSpawnTimer -= dt;
        if (room.nextCustomerSpawnTimer <= 0) {
          spawnCustomer(room);
          room.nextCustomerSpawnTimer = spawnInterval;
        }
      }

      for (let i = room.customers.length - 1; i >= 0; i--) {
        const c = room.customers[i];
        const seat = DINING_SEATS[c.seatIndex];

        if (c.state === 'ARRIVING') {
          const dx = seat.seatX - c.x;
          const dz = seat.seatZ - c.z;
          const dist = Math.hypot(dx, dz);
          const step = GAME_CONSTANTS.CUSTOMER_ARRIVE_SPEED * dt;
          if (dist <= step) {
            c.x = seat.seatX;
            c.z = seat.seatZ;
            c.yaw = seat.faceYaw;
            c.state = 'WAITING';
            c.stateTimer = GAME_CONSTANTS.CUSTOMER_WAIT_SEC;
          } else {
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.yaw = Math.atan2(dx, dz);
          }
        } else if (c.state === 'WAITING') {
          c.stateTimer -= dt;
          if (c.stateTimer <= 0) {
            c.state = 'ORDERING';
            const recipe = RECIPES[c.recipeId];
            const orderId = room.nextOrderId++;
            c.orderId = orderId;
            room.orders.push({
              id: orderId,
              recipeId: c.recipeId,
              recipeName: recipe.name,
              rewardCoins: recipe.baseCoins,
              timeRemaining: c.maxPatience,
              maxTime: c.maxPatience,
              customerId: c.id,
              seatIndex: c.seatIndex,
            });
            broadcastRoomState(room);
          }
        } else if (c.state === 'ORDERING') {
          c.patience -= dt;
          const ord = room.orders.find((o) => o.id === c.orderId);
          if (ord) {
            ord.timeRemaining = Math.max(0, c.patience);
          }
          if (c.patience <= 0) {
            // Unhappy departure + penalty!
            c.happy = false;
            c.state = 'LEAVING';
            c.patience = 0;
            if (c.orderId !== null) {
              const oi = room.orders.findIndex((o) => o.id === c.orderId);
              if (oi !== -1) room.orders.splice(oi, 1);
              c.orderId = null;
            }
            room.failedCount += 1;
            room.score = Math.max(0, room.score - GAME_CONSTANTS.FAILURE_SCORE_PENALTY);
            room.satisfactionSamples.push(0);
            emitEffect(room, {
              type: 'customer_angry',
              toast: `${RECIPES[c.recipeId].name} guest left unhappy (-${GAME_CONSTANTS.FAILURE_SCORE_PENALTY} pts)`,
            });
            broadcastRoomState(room);
          }
        } else if (c.state === 'EATING') {
          c.stateTimer -= dt;
          if (c.stateTimer <= 0) {
            c.state = 'LEAVING';
            c.yaw = Math.atan2(seat.entryX - c.x, seat.entryZ - c.z);
          }
        } else if (c.state === 'LEAVING') {
          const dx = seat.entryX - c.x;
          const dz = seat.entryZ - c.z;
          const dist = Math.hypot(dx, dz);
          const step = GAME_CONSTANTS.CUSTOMER_ARRIVE_SPEED * 1.1 * dt;
          if (dist <= step) {
            room.customers.splice(i, 1);
          } else {
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.yaw = Math.atan2(dx, dz);
          }
        }
      }

      if (room.dirty && now - room.lastSnapshotBroadcastAt >= 220) {
        broadcastRoomState(room);
      }
    });
  }, TICK_MS);

  // Room reaper
  setInterval(() => {
    const now = Date.now();
    rooms.forEach((room, code) => {
      const anyConnected = room.players.some((p) => p.connected);
      if (!anyConnected) {
        const latestDisconnect = Math.max(
          ...room.players.map((p) => p.disconnectedAt ?? room.lastActivityAt)
        );
        if (now - latestDisconnect > DISCONNECT_GRACE_MS) {
          rooms.delete(code);
        }
        return;
      }
      if (room.phase === 'lobby' && now - room.lastActivityAt > LOBBY_IDLE_TTL_MS) {
        io.to(code).emit('room:closed', { reason: 'Lobby closed due to inactivity.' });
        rooms.delete(code);
      }
    });
  }, 15_000);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `DUO DINER server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'}, data=${PROGRESS_FILE})`
    );
  });

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down DUO DINER server cleanly...`);
    io.close(() => {
      httpServer.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start DUO DINER server:', err);
  process.exit(1);
});
