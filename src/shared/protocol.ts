import type {
  PersistentProgress,
  RecipeId,
  UpgradeId,
  UpgradeLevels,
} from './recipes.ts';

export type IngredientType =
  | 'bun'
  | 'patty'
  | 'tomato'
  | 'lettuce'
  | 'dough'
  | 'strawberry';

export type FoodItemId =
  | 'bun'
  | 'patty'
  | 'cooked_patty'
  | 'burnt_patty'
  | 'tomato'
  | 'sliced_tomato'
  | 'lettuce'
  | 'chopped_lettuce'
  | 'dough'
  | 'strawberry'
  | 'classic_burger'
  | 'burger_plate'
  | 'raw_pizza'
  | 'pizza'
  | 'raw_pancake'
  | 'strawberry_pancake'
  | 'burnt_food';

export interface BurgerPlateState {
  hasBun: boolean;
  hasPatty: boolean;
  hasLettuce: boolean;
  hasTomato: boolean;
}

export interface HeldItem {
  id: FoodItemId;
  plate?: BurgerPlateState;
}

export type StationKind =
  | 'crate'
  | 'prep'
  | 'stove'
  | 'sink'
  | 'trash'
  | 'serve';

export type CustomerState =
  | 'ARRIVING'
  | 'WAITING'
  | 'ORDERING'
  | 'EATING'
  | 'LEAVING';

export interface CustomerSnapshot {
  id: number;
  seatIndex: number;
  state: CustomerState;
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

export interface ActiveOrder {
  id: number;
  recipeId: RecipeId;
  recipeName: string;
  rewardCoins: number;
  timeRemaining: number;
  maxTime: number;
  customerId?: number;
  seatIndex?: number;
}

export interface SessionSummary {
  servedCount: number;
  failedCount: number;
  sessionCoins: number;
  sessionScore: number;
  satisfaction: number; // 0-100
  walletCoins: number;
  bestScore: number;
  durationSec: number;
}

export interface ItemMeta {
  id: FoodItemId;
  label: string;
  accent: string;
  shortLabel?: string;
}

export const INGREDIENT_META: Record<IngredientType, ItemMeta> = {
  bun: { id: 'bun', label: 'Brioche Bun', shortLabel: 'Bun', accent: '#d8923f' },
  patty: { id: 'patty', label: 'Raw Patty', shortLabel: 'Patty', accent: '#c96f6b' },
  tomato: { id: 'tomato', label: 'Tomato', shortLabel: 'Tomato', accent: '#e04f47' },
  lettuce: { id: 'lettuce', label: 'Lettuce', shortLabel: 'Lettuce', accent: '#62b35e' },
  dough: { id: 'dough', label: 'Pizza Dough', shortLabel: 'Dough', accent: '#e7c995' },
  strawberry: { id: 'strawberry', label: 'Strawberry', shortLabel: 'Berry', accent: '#df3f62' },
};

export const FOOD_META: Record<FoodItemId, ItemMeta> = {
  bun: INGREDIENT_META.bun,
  patty: INGREDIENT_META.patty,
  cooked_patty: { id: 'cooked_patty', label: 'Grilled Patty', shortLabel: 'Cooked', accent: '#7c442d' },
  burnt_patty: { id: 'burnt_patty', label: 'Burnt Patty', shortLabel: 'Burnt', accent: '#2f2928' },
  tomato: INGREDIENT_META.tomato,
  sliced_tomato: { id: 'sliced_tomato', label: 'Tomato Slices', shortLabel: 'Sliced', accent: '#e6473d' },
  lettuce: INGREDIENT_META.lettuce,
  chopped_lettuce: { id: 'chopped_lettuce', label: 'Chopped Lettuce', shortLabel: 'Chopped', accent: '#5db858' },
  dough: INGREDIENT_META.dough,
  strawberry: INGREDIENT_META.strawberry,
  classic_burger: { id: 'classic_burger', label: 'Classic Burger', shortLabel: 'Burger', accent: '#f26c4f' },
  burger_plate: { id: 'burger_plate', label: 'Burger Plate', shortLabel: 'Plate', accent: '#d8923f' },
  raw_pizza: { id: 'raw_pizza', label: 'Raw Pizza', shortLabel: 'Raw Pizza', accent: '#eb9f6a' },
  pizza: { id: 'pizza', label: 'Pizza', shortLabel: 'Pizza', accent: '#e88b3a' },
  raw_pancake: { id: 'raw_pancake', label: 'Pancake Batter', shortLabel: 'Batter', accent: '#f2c3a4' },
  strawberry_pancake: { id: 'strawberry_pancake', label: 'Strawberry Pancake', shortLabel: 'Pancake', accent: '#df3f62' },
  burnt_food: { id: 'burnt_food', label: 'Burnt Dish', shortLabel: 'Burnt', accent: '#2f2928' },
};

// Shared authoritative gameplay constants (used by both client and server)
export const GAME_CONSTANTS = {
  COOK_DURATION: 4.0,
  BURN_DURATION: 8.5,
  CHOP_REQUIRED: 3,
  ORDER_DURATION: 85,
  MAX_ORDERS: 4,
  SHIFT_DURATION_SEC: 180,
  CUSTOMER_ARRIVE_SPEED: 2.35,
  CUSTOMER_WAIT_SEC: 1.4,
  CUSTOMER_EAT_SEC: 3.4,
  FAILURE_SCORE_PENALTY: 40,
  MOVE_SPEED: 4.6,
  CHEF_RADIUS: 0.46,
  ROOM_CODE_LEN: 6,
  MAX_PLAYERS: 2,
  KITCHEN_BOUNDS: {
    minX: -5.15,
    maxX: 5.15,
    minZ: -3.35,
    maxZ: 3.35,
  },
  PLAYER_SPAWNS: [
    { x: -1.15, z: 1.72, yaw: Math.PI },
    { x: 1.15, z: 1.72, yaw: Math.PI },
  ] as const,
} as const;

export interface DiningSeatSpec {
  index: number;
  seatX: number;
  seatZ: number;
  faceYaw: number;
  tableX: number;
  tableZ: number;
  foodX: number;
  foodZ: number;
  entryX: number;
  entryZ: number;
}

// Matches cafe tables at (-2.9, 5.9) and (2.7, 5.9) in src/game/models/kitchen.ts
export const DINING_SEATS: DiningSeatSpec[] = [
  {
    index: 0,
    seatX: -3.78,
    seatZ: 5.9,
    faceYaw: Math.PI / 2,
    tableX: -2.9,
    tableZ: 5.9,
    foodX: -3.22,
    foodZ: 5.9,
    entryX: -6.2,
    entryZ: 7.4,
  },
  {
    index: 1,
    seatX: 1.82,
    seatZ: 5.9,
    faceYaw: Math.PI / 2,
    tableX: 2.7,
    tableZ: 5.9,
    foodX: 2.38,
    foodZ: 5.9,
    entryX: 6.2,
    entryZ: 7.4,
  },
  {
    index: 2,
    seatX: -2.02,
    seatZ: 5.9,
    faceYaw: -Math.PI / 2,
    tableX: -2.9,
    tableZ: 5.9,
    foodX: -2.58,
    foodZ: 5.9,
    entryX: -0.4,
    entryZ: 8.6,
  },
  {
    index: 3,
    seatX: 3.58,
    seatZ: 5.9,
    faceYaw: -Math.PI / 2,
    tableX: 2.7,
    tableZ: 5.9,
    foodX: 3.02,
    foodZ: 5.9,
    entryX: 6.2,
    entryZ: 7.4,
  },
];

export interface StationSpec {
  id: string;
  kind: StationKind;
  label: string;
  ingredient?: IngredientType;
  worldX: number;
  worldZ: number;
  interactX: number;
  interactZ: number;
  radius: number;
  hasBoard?: boolean;
  hasBell?: boolean;
}

// Single source of truth for station locations matching src/game/models/kitchen.ts
export const STATION_SPECS: StationSpec[] = [
  { id: 'crate_bun', kind: 'crate', label: 'Brioche Bun Crate', ingredient: 'bun', worldX: -4.2, worldZ: -3.1, interactX: -4.2, interactZ: -2.48, radius: 1.42 },
  { id: 'crate_patty', kind: 'crate', label: 'Raw Patty Crate', ingredient: 'patty', worldX: -2.92, worldZ: -3.1, interactX: -2.92, interactZ: -2.48, radius: 1.42 },
  { id: 'crate_tomato', kind: 'crate', label: 'Tomato Crate', ingredient: 'tomato', worldX: -1.64, worldZ: -3.1, interactX: -1.64, interactZ: -2.48, radius: 1.42 },
  { id: 'crate_lettuce', kind: 'crate', label: 'Lettuce Crate', ingredient: 'lettuce', worldX: -0.36, worldZ: -3.1, interactX: -0.36, interactZ: -2.48, radius: 1.42 },
  { id: 'crate_dough', kind: 'crate', label: 'Pizza Dough Crate', ingredient: 'dough', worldX: 0.92, worldZ: -3.1, interactX: 0.92, interactZ: -2.48, radius: 1.42 },
  { id: 'crate_strawberry', kind: 'crate', label: 'Strawberry Crate', ingredient: 'strawberry', worldX: 2.2, worldZ: -3.1, interactX: 2.2, interactZ: -2.48, radius: 1.42 },
  { id: 'stove_main', kind: 'stove', label: 'Gas Stove', worldX: 4.15, worldZ: -3.05, interactX: 4.15, interactZ: -2.33, radius: 1.55 },
  { id: 'sink_main', kind: 'sink', label: 'Wash Sink', worldX: 4.95, worldZ: -0.55, interactX: 4.3, interactZ: -0.55, radius: 1.5 },
  { id: 'trash_main', kind: 'trash', label: 'Trash Bin', worldX: 4.95, worldZ: 1.45, interactX: 4.45, interactZ: 1.45, radius: 1.45 },
  { id: 'prep_left', kind: 'prep', label: 'Chopping Board', worldX: -1.55, worldZ: 0.2, interactX: -1.55, interactZ: 0.92, radius: 1.5, hasBoard: true },
  { id: 'prep_mid', kind: 'prep', label: 'Prep Counter', worldX: 0.0, worldZ: 0.2, interactX: 0.0, interactZ: 0.92, radius: 1.5, hasBoard: false },
  { id: 'prep_right', kind: 'prep', label: 'Plating Station', worldX: 1.55, worldZ: 0.2, interactX: 1.55, interactZ: 0.92, radius: 1.5, hasBoard: false },
  { id: 'serve_left', kind: 'serve', label: 'Serving Counter', worldX: -1.5, worldZ: 3.12, interactX: -1.5, interactZ: 2.44, radius: 1.48, hasBell: false },
  { id: 'serve_bell', kind: 'serve', label: 'Order Bell', worldX: 0.0, worldZ: 3.12, interactX: 0.0, interactZ: 2.44, radius: 1.48, hasBell: true },
  { id: 'serve_right', kind: 'serve', label: 'Serving Counter', worldX: 1.5, worldZ: 3.12, interactX: 1.5, interactZ: 2.44, radius: 1.48, hasBell: false },
];

export const ROOM_CODE_REGEX = /^[A-HJ-NP-Z2-9]{6}$/;

export function createEmptyPlate(): BurgerPlateState {
  return { hasBun: false, hasPatty: false, hasLettuce: false, hasTomato: false };
}

export function clonePlate(p?: BurgerPlateState): BurgerPlateState {
  if (!p) return createEmptyPlate();
  return {
    hasBun: Boolean(p.hasBun),
    hasPatty: Boolean(p.hasPatty),
    hasLettuce: Boolean(p.hasLettuce),
    hasTomato: Boolean(p.hasTomato),
  };
}

export function isPlateComplete(p: BurgerPlateState): boolean {
  return p.hasBun && p.hasPatty && p.hasLettuce && p.hasTomato;
}

export function countPlateParts(p: BurgerPlateState): number {
  return (
    (p.hasBun ? 1 : 0) +
    (p.hasPatty ? 1 : 0) +
    (p.hasLettuce ? 1 : 0) +
    (p.hasTomato ? 1 : 0)
  );
}

export function describePlate(p: BurgerPlateState): string {
  const parts: string[] = [];
  if (p.hasBun) parts.push('Bun');
  if (p.hasPatty) parts.push('Patty');
  if (p.hasLettuce) parts.push('Lettuce');
  if (p.hasTomato) parts.push('Tomato');
  return parts.length > 0 ? `Plate (${parts.join(' · ')})` : 'Empty Plate';
}

export function missingPlateParts(p: BurgerPlateState): string[] {
  const missing: string[] = [];
  if (!p.hasBun) missing.push('Bun');
  if (!p.hasPatty) missing.push('Grilled Patty');
  if (!p.hasLettuce) missing.push('Chopped Lettuce');
  if (!p.hasTomato) missing.push('Tomato Slices');
  return missing;
}

export function isBurgerComponent(
  id: FoodItemId
): id is 'bun' | 'cooked_patty' | 'chopped_lettuce' | 'sliced_tomato' {
  return (
    id === 'bun' ||
    id === 'cooked_patty' ||
    id === 'chopped_lettuce' ||
    id === 'sliced_tomato'
  );
}

export function applyComponentToPlate(
  plate: BurgerPlateState,
  comp: 'bun' | 'cooked_patty' | 'chopped_lettuce' | 'sliced_tomato'
): boolean {
  if (comp === 'bun' && !plate.hasBun) {
    plate.hasBun = true;
    return true;
  }
  if (comp === 'cooked_patty' && !plate.hasPatty) {
    plate.hasPatty = true;
    return true;
  }
  if (comp === 'chopped_lettuce' && !plate.hasLettuce) {
    plate.hasLettuce = true;
    return true;
  }
  if (comp === 'sliced_tomato' && !plate.hasTomato) {
    plate.hasTomato = true;
    return true;
  }
  return false;
}

export function canCombineItems(a: HeldItem, b: HeldItem): boolean {
  // Pizza dough combos: dough + sliced_tomato -> raw_pizza; dough + strawberry -> raw_pancake
  const pair = [a.id, b.id].sort().join('+');
  if (pair === 'dough+sliced_tomato' || pair === 'dough+strawberry') {
    return true;
  }

  // Classic Burger plate assembly
  if (
    a.id === 'classic_burger' ||
    b.id === 'classic_burger' ||
    a.id === 'pizza' ||
    b.id === 'pizza' ||
    a.id === 'strawberry_pancake' ||
    b.id === 'strawberry_pancake' ||
    a.id === 'raw_pizza' ||
    b.id === 'raw_pizza' ||
    a.id === 'raw_pancake' ||
    b.id === 'raw_pancake'
  ) {
    return false;
  }

  if (a.id === 'burger_plate' && b.id === 'burger_plate') {
    const pa = a.plate ?? createEmptyPlate();
    const pb = b.plate ?? createEmptyPlate();
    return (
      (!pa.hasBun || !pb.hasBun) &&
      (!pa.hasPatty || !pb.hasPatty) &&
      (!pa.hasLettuce || !pb.hasLettuce) &&
      (!pa.hasTomato || !pb.hasTomato)
    );
  }
  if (a.id === 'burger_plate' && isBurgerComponent(b.id)) {
    return applyComponentToPlate(clonePlate(a.plate), b.id);
  }
  if (b.id === 'burger_plate' && isBurgerComponent(a.id)) {
    return applyComponentToPlate(clonePlate(b.plate), a.id);
  }
  if (isBurgerComponent(a.id) && isBurgerComponent(b.id)) {
    return a.id !== b.id;
  }
  return false;
}

export function combineItems(a: HeldItem, b: HeldItem): HeldItem {
  const pair = [a.id, b.id].sort().join('+');
  if (pair === 'dough+sliced_tomato') {
    return { id: 'raw_pizza' };
  }
  if (pair === 'dough+strawberry') {
    return { id: 'raw_pancake' };
  }

  const plate = createEmptyPlate();
  const absorb = (item: HeldItem) => {
    if (item.id === 'burger_plate' && item.plate) {
      if (item.plate.hasBun) plate.hasBun = true;
      if (item.plate.hasPatty) plate.hasPatty = true;
      if (item.plate.hasLettuce) plate.hasLettuce = true;
      if (item.plate.hasTomato) plate.hasTomato = true;
    } else if (isBurgerComponent(item.id)) {
      applyComponentToPlate(plate, item.id);
    }
  };
  absorb(a);
  absorb(b);
  if (isPlateComplete(plate)) {
    return { id: 'classic_burger' };
  }
  return { id: 'burger_plate', plate };
}

export function getItemDisplayLabel(item: HeldItem | null): string {
  if (!item) return 'Hands empty';
  if (item.id === 'burger_plate' && item.plate) {
    return describePlate(item.plate);
  }
  return FOOD_META[item.id].label;
}

// --- MULTIPLAYER NETWORK TYPES ---

export type RoomPhase = 'lobby' | 'playing' | 'results';
export type ConnectionStatus = 'offline' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface PlayerSnapshot {
  id: string;
  slot: 0 | 1; // 0 = Host (Mochi - coral), 1 = Partner (Matcha - mint)
  name: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  x: number;
  z: number;
  yaw: number;
  speedNorm: number;
  holding: HeldItem | null;
}

export interface StationSnapshot {
  id: string;
  placedItem: HeldItem | null;
  cookTime: number;
  burnTime: number;
  chopSteps: number;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  players: PlayerSnapshot[];
  stations: StationSnapshot[];
  customers: CustomerSnapshot[];
  orders: ActiveOrder[];
  coins: number; // Shared restaurant wallet coins
  sessionCoins: number; // Earned during current shift
  score: number;
  servedCount: number;
  failedCount: number;
  satisfaction: number;
  shiftTimeRemaining: number;
  shiftDuration: number;
  upgrades: UpgradeLevels;
  bestScore: number;
  lastResults: SessionSummary | null;
  sinkRunning: boolean;
  sinkTimer: number;
  serverTime: number;
}

export interface GameEffectEvent {
  type:
    | 'hop'
    | 'chop'
    | 'bell'
    | 'trash'
    | 'water'
    | 'cook_ready'
    | 'burn'
    | 'assemble'
    | 'serve'
    | 'pickup'
    | 'place'
    | 'hint'
    | 'customer_angry'
    | 'upgrade_bought'
    | 'shift_end';
  playerId?: string;
  stationId?: string;
  toast?: string;
}

export interface PlayerMovePayload {
  x: number;
  z: number;
  yaw: number;
  speedNorm: number;
}

export interface RoomAck {
  ok: boolean;
  error?: string;
  room?: RoomSnapshot;
  playerId?: string;
  sessionToken?: string;
}

export interface ActionAck {
  ok: boolean;
  error?: string;
  toast?: string;
  progress?: PersistentProgress;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { playerName: string },
    cb: (ack: RoomAck) => void
  ) => void;
  'room:join': (
    payload: { code: string; playerName: string },
    cb: (ack: RoomAck) => void
  ) => void;
  'room:rejoin': (
    payload: { code: string; playerId: string; sessionToken: string },
    cb: (ack: RoomAck) => void
  ) => void;
  'room:ready': (payload: { ready: boolean }, cb?: (ack: ActionAck) => void) => void;
  'room:start': (cb?: (ack: ActionAck) => void) => void;
  'room:next_shift': (cb?: (ack: ActionAck) => void) => void;
  'room:leave': (cb?: (ack: ActionAck) => void) => void;
  'player:move': (payload: PlayerMovePayload) => void;
  'station:interact': (
    payload: { stationId: string; clientX?: number; clientZ?: number },
    cb?: (ack: ActionAck) => void
  ) => void;
  'upgrade:buy': (
    payload: { upgradeId: UpgradeId },
    cb?: (ack: ActionAck) => void
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'player:moved': (payload: {
    id: string;
    x: number;
    z: number;
    yaw: number;
    speedNorm: number;
  }) => void;
  'game:effect': (event: GameEffectEvent) => void;
  'room:notice': (payload: { message: string }) => void;
  'room:closed': (payload: { reason: string }) => void;
}
