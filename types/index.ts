export type FeaturedDrop = {
  id: string;
  type: 'album' | 'track';
  title: string;
  artist: string;
  coverUrl: string;
  releaseDate: string;
  featuredDate: string;
  callWindowEndsAt: string;
  revealAt: string;
  expectationScore: number;
  basePriceAtFeature: number;
};

export type UserCall = {
  featuredDate: string;
  assetId: string;
  call: 'HIT' | 'MISS';
  placedAt: string;
  locked: true;
  resolved?: boolean;
  outcome?: 'WIN' | 'LOSS';
  rpDelta?: number;
  xpDelta?: number;
};

export type DropState = {
  status: 'OPEN' | 'LOCKED' | 'RESOLVED';
  closeTime: string;
  result?: 'HIT' | 'MISS' | null;
  totalHitStake: number;
  totalMissStake: number;
  mySide?: 'HIT' | 'MISS' | null;
  myStake?: number;
  hitPct: number;
};

export type FeedEvent =
  | { type: 'FRIEND_CALLED'; at: string; username: string; assetId: string; call: 'HIT' | 'MISS' }
  | { type: 'YOU_CALLED'; at: string; assetId: string; call: 'HIT' | 'MISS' }
  | { type: 'CALL_WINDOW_CLOSING'; at: string; assetId: string; minutesLeft: number }
  | { type: 'REVEAL_READY'; at: string; assetId: string; outcome: 'WIN' | 'LOSS'; rpDelta: number; xpDelta: number }
  | { type: 'PRICE_SPIKE'; at: string; assetId: string; pct: number }
  | { type: 'BADGE_UNLOCKED'; at: string; badgeId: string; label: string }
  | { type: 'SUPPLY_LOW'; at: string; assetId: string; pctRemaining: number }
  | { type: 'SOLD_OUT'; at: string; assetId: string }
  | { type: 'LICKS_BOUGHT'; at: string; assetId: string; amount: number }
  | { type: 'TRADE_COMPLETED'; at: string; fromUser: string; toUser: string; summary: string }
  | { type: 'BOX_OPENED'; at: string; boxType: 'COMMON' | 'RARE'; drop: { kind: string; [k: string]: unknown } };

export interface Asset {
  id: string;
  artist: string;
  title: string;
  coverArtUrl: string;
  releaseDate: string;
  artistPopularity: number;
  currentPopularity: number;
  popularitySnapshot?: number;
  popularityHistory: number[];
  expectationScore: number;
  volatility: number;
  releaseType: 'single' | 'album';
  genre?: string;
  basePrice: number;
  displayPrice: number;
  priceHistory: number[];
  totalLicks: number;
  licksSold: number;
}

export type PriceSnapshot = { ts: string; price: number };

export function licksRemaining(a: Asset): number {
  return Math.max(0, (a.totalLicks ?? 10000) - (a.licksSold ?? 0));
}

export interface User {
  username: string;
  points: number;
  positions: { albumId: string; licks: number; totalCost: number }[];
  purchaseHistory: { albumId: string; licks: number; entryPrice: number; timestamp: string }[];
  sellHistory: { albumId: string; licksSold: number; sellPrice: number; timestamp: string }[];
  rankingPoints?: number;
  xp?: number;
  dailyCallStreak?: number;
  correctCallStreak?: number;
  lastCallDate?: string | null;
  userCalls?: UserCall[];
  portfolioValueHistory?: { timestamp: string; value: number }[];
  showDropHistoryToFriends?: boolean;
}
