import {
  ActiveOrder,
  BurgerPlateState,
  ConnectionStatus,
  CustomerSnapshot,
  HeldItem,
  RoomSnapshot,
  SessionSummary,
} from '../shared/protocol';
import type { UpgradeLevels } from '../shared/recipes';
import type { AudioSettings } from './audio';

export type { AudioSettings };
export type QualityTier = 'auto' | 'high' | 'balanced' | 'low';

export {
  type IngredientType,
  type FoodItemId,
  type BurgerPlateState,
  type HeldItem,
  type StationKind,
  type ItemMeta,
  type ActiveOrder,
  type CustomerState,
  type CustomerSnapshot,
  type SessionSummary,
  type RoomPhase,
  type ConnectionStatus,
  type PlayerSnapshot,
  type StationSnapshot,
  type RoomSnapshot,
  type GameEffectEvent,
  INGREDIENT_META,
  FOOD_META,
  GAME_CONSTANTS,
  DINING_SEATS,
  STATION_SPECS,
  ROOM_CODE_REGEX,
  createEmptyPlate,
  clonePlate,
  isPlateComplete,
  countPlateParts,
  describePlate,
  missingPlateParts,
  isBurgerComponent,
  applyComponentToPlate,
  canCombineItems,
  combineItems,
  getItemDisplayLabel,
} from '../shared/protocol';

export {
  type RecipeId,
  type RecipeDefinition,
  type UpgradeId,
  type UpgradeCategory,
  type UpgradeDefinition,
  type UpgradeLevels,
  type PersistentProgress,
  RECIPES,
  RECIPE_LIST,
  UPGRADE_DEFS,
  createDefaultUpgrades,
  createDefaultProgress,
  getUpgradeCost,
  getCookMultiplier,
  getChopRequired,
  getPatienceMultiplier,
  getMaxSeats,
  getDecorTipBonus,
  isCookableOnStove,
  getStoveCookDuration,
  getStoveCookOutput,
  isFinishedDish,
  getRecipeIdForItem,
} from '../shared/recipes';

export type CameraMode = 'follow' | 'overview';
export type GameMode = 'menu' | 'solo' | 'lobby' | 'coop' | 'results';

export interface RectCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface InteractionPrompt {
  stationId: string;
  stationLabel: string;
  actionLabel: string;
  tone: 'primary' | 'mint' | 'neutral';
  canInteract: boolean;
}

export interface HudSnapshot {
  started: boolean;
  mode: GameMode;
  holding: HeldItem | null;
  prompt: InteractionPrompt | null;
  cameraMode: CameraMode;
  muted: boolean;
  audioSettings: AudioSettings;
  qualityTier: QualityTier;
  coins: number;
  sessionCoins: number;
  score: number;
  servedCount: number;
  failedCount: number;
  satisfaction: number;
  shiftTimeRemaining: number;
  shiftDuration: number;
  upgrades: UpgradeLevels;
  bestScore: number;
  customers: CustomerSnapshot[];
  orders: ActiveOrder[];
  activePlate: BurgerPlateState | null;
  lastResults: SessionSummary | null;
  interactionCount: number;
  toastMessage: string | null;
  toastSeq: number;
  webglError: string | null;
  connectionStatus: ConnectionStatus;
  room: RoomSnapshot | null;
  localPlayerId: string | null;
  partnerName: string | null;
  partnerConnected: boolean;
}
