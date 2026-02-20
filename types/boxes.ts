export type BoxType = 'COMMON' | 'RARE';

export type DropItem =
  | { kind: 'XP'; amount: number; weight: number }
  | { kind: 'RP_BOOST'; multiplier: number; uses: number; weight: number }
  | { kind: 'FADE_SHIELD'; uses: number; weight: number }
  | { kind: 'EARLY_MULTIPLIER'; multiplier: number; uses: number; weight: number }
  | { kind: 'COSMETIC'; cosmeticId: string; weight: number }
  | { kind: 'BADGE'; badgeId: string; weight: number };

export type BoxDefinition = {
  id: string;
  type: BoxType;
  name: string;
  dropTable: DropItem[];
};

export type UserInventory = {
  userId: string;
  commonBoxes: number;
  rareBoxes: number;
  boosts: Record<string, { uses: number; multiplier?: number }>;
  cosmetics: string[];
  badges: string[];
};

export type DropResult =
  | { kind: 'XP'; amount: number }
  | { kind: 'GIFT_BOX'; amount: number }
  | { kind: 'RP_BOOST'; multiplier: number; uses: number }
  | { kind: 'FADE_SHIELD'; uses: number }
  | { kind: 'EARLY_MULTIPLIER'; multiplier: number; uses: number }
  | { kind: 'COSMETIC'; cosmeticId: string }
  | { kind: 'BADGE'; badgeId: string };
