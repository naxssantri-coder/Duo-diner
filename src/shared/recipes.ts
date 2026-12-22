import type {
  BurgerPlateState,
  FoodItemId,
  HeldItem,
  IngredientType,
} from './protocol.ts';

export type RecipeId = 'classic_burger' | 'pizza' | 'strawberry_pancake';

export interface RecipeStepHint {
  item: string;
  prep: 'Fresh' | 'Chop' | 'Grill' | 'Bake';
  color: string;
}

export interface RecipeDefinition {
  id: RecipeId;
  name: string;
  shortName: string;
  accent: string;
  baseCoins: number;
  baseScore: number;
  basePatienceSec: number;
  steps: RecipeStepHint[];
  outputItem: FoodItemId;
}

export const RECIPES: Record<RecipeId, RecipeDefinition> = {
  classic_burger: {
    id: 'classic_burger',
    name: 'Classic Burger',
    shortName: 'Burger',
    accent: '#f26c4f',
    baseCoins: 14,
    baseScore: 120,
    basePatienceSec: 85,
    outputItem: 'classic_burger',
    steps: [
      { item: 'Bun', prep: 'Fresh', color: '#e49b4e' },
      { item: 'Patty', prep: 'Grill', color: '#8f4d32' },
      { item: 'Lettuce', prep: 'Chop', color: '#5db858' },
      { item: 'Tomato', prep: 'Chop', color: '#e6473d' },
    ],
  },
  pizza: {
    id: 'pizza',
    name: 'Pizza',
    shortName: 'Pizza',
    accent: '#e88b3a',
    baseCoins: 12,
    baseScore: 100,
    basePatienceSec: 75,
    outputItem: 'pizza',
    steps: [
      { item: 'Dough', prep: 'Fresh', color: '#e7c995' },
      { item: 'Tomato', prep: 'Chop', color: '#e6473d' },
      { item: 'Oven', prep: 'Bake', color: '#f2a144' },
    ],
  },
  strawberry_pancake: {
    id: 'strawberry_pancake',
    name: 'Strawberry Pancake',
    shortName: 'Pancake',
    accent: '#df3f62',
    baseCoins: 11,
    baseScore: 95,
    basePatienceSec: 70,
    outputItem: 'strawberry_pancake',
    steps: [
      { item: 'Dough', prep: 'Fresh', color: '#e7c995' },
      { item: 'Berry', prep: 'Fresh', color: '#df3f62' },
      { item: 'Griddle', prep: 'Grill', color: '#f2a144' },
    ],
  },
};

export const RECIPE_LIST: RecipeDefinition[] = [
  RECIPES.classic_burger,
  RECIPES.pizza,
  RECIPES.strawberry_pancake,
];

export type UpgradeId =
  | 'kitchen_speed'
  | 'kitchen_prep'
  | 'service_patience'
  | 'service_capacity'
  | 'decor_furniture'
  | 'decor_lighting';

export type UpgradeCategory = 'kitchen' | 'service' | 'decoration';

export interface UpgradeDefinition {
  id: UpgradeId;
  category: UpgradeCategory;
  name: string;
  description: string;
  costs: number[];
  levelLabels: string[];
}

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    id: 'kitchen_speed',
    category: 'kitchen',
    name: 'Turbo Burner',
    description: 'Faster stove grilling & baking',
    costs: [30, 60, 100],
    levelLabels: ['+20% speed', '+35% speed', '+50% speed'],
  },
  {
    id: 'kitchen_prep',
    category: 'kitchen',
    name: 'Sharp Chef Knife',
    description: 'Fewer taps to chop veggies',
    costs: [35, 75],
    levelLabels: ['2 taps', '1 tap'],
  },
  {
    id: 'service_patience',
    category: 'service',
    name: 'Cozy Seating',
    description: 'Customers wait longer before leaving',
    costs: [30, 60, 95],
    levelLabels: ['+20% patience', '+40% patience', '+60% patience'],
  },
  {
    id: 'service_capacity',
    category: 'service',
    name: 'Extra Tables',
    description: 'Serve more dining guests at once',
    costs: [45, 90],
    levelLabels: ['3 seats', '4 seats'],
  },
  {
    id: 'decor_furniture',
    category: 'decoration',
    name: 'Charming Bistro',
    description: 'Runner rug, blooms & +1 tip coin',
    costs: [25, 60],
    levelLabels: ['Cafe rug & blooms', 'Grand floral bistro'],
  },
  {
    id: 'decor_lighting',
    category: 'decoration',
    name: 'Warm Fairy Lights',
    description: 'Golden lanterns & +1 tip coin',
    costs: [25, 55],
    levelLabels: ['String lights', 'Golden gala glow'],
  },
];

export type UpgradeLevels = Record<UpgradeId, number>;

export function createDefaultUpgrades(): UpgradeLevels {
  return {
    kitchen_speed: 0,
    kitchen_prep: 0,
    service_patience: 0,
    service_capacity: 0,
    decor_furniture: 0,
    decor_lighting: 0,
  };
}

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number | null {
  const def = UPGRADE_DEFS.find((u) => u.id === id);
  if (!def || currentLevel < 0 || currentLevel >= def.costs.length) return null;
  return def.costs[currentLevel];
}

export function getCookMultiplier(levels: UpgradeLevels): number {
  const lv = levels.kitchen_speed ?? 0;
  return lv === 0 ? 1 : lv === 1 ? 1.2 : lv === 2 ? 1.35 : 1.5;
}

export function getChopRequired(levels: UpgradeLevels): number {
  const lv = levels.kitchen_prep ?? 0;
  return lv === 0 ? 3 : lv === 1 ? 2 : 1;
}

export function getPatienceMultiplier(levels: UpgradeLevels): number {
  const lv = levels.service_patience ?? 0;
  return 1 + lv * 0.2;
}

export function getMaxSeats(levels: UpgradeLevels): number {
  const lv = levels.service_capacity ?? 0;
  return Math.min(4, 2 + lv);
}

export function getDecorTipBonus(levels: UpgradeLevels): number {
  return (levels.decor_furniture ?? 0) + (levels.decor_lighting ?? 0);
}

export function isCookableOnStove(id: FoodItemId): boolean {
  return id === 'patty' || id === 'raw_pizza' || id === 'raw_pancake';
}

export function getStoveCookDuration(id: FoodItemId, levels: UpgradeLevels): number {
  const base = id === 'raw_pizza' ? 4.5 : id === 'raw_pancake' ? 3.5 : 4.0;
  return base / getCookMultiplier(levels);
}

export function getStoveCookOutput(id: FoodItemId): FoodItemId | null {
  if (id === 'patty') return 'cooked_patty';
  if (id === 'raw_pizza') return 'pizza';
  if (id === 'raw_pancake') return 'strawberry_pancake';
  return null;
}

export function isFinishedDish(id: FoodItemId): boolean {
  return id === 'classic_burger' || id === 'pizza' || id === 'strawberry_pancake';
}

export function getRecipeIdForItem(id: FoodItemId): RecipeId | null {
  if (id === 'classic_burger') return 'classic_burger';
  if (id === 'pizza') return 'pizza';
  if (id === 'strawberry_pancake') return 'strawberry_pancake';
  return null;
}

export interface PersistentProgress {
  walletCoins: number;
  upgrades: UpgradeLevels;
  lifetimeServed: number;
  lifetimeFailed: number;
  bestScore: number;
  updatedAt: number;
}

export function createDefaultProgress(): PersistentProgress {
  return {
    walletCoins: 0,
    upgrades: createDefaultUpgrades(),
    lifetimeServed: 0,
    lifetimeFailed: 0,
    bestScore: 0,
    updatedAt: Date.now(),
  };
}

// Re-export helper type signatures cleanly for convenience
export type { BurgerPlateState, HeldItem, IngredientType };
