import type { User } from '../types';

export function computePortfolioValue(user: User, assets: { id?: string; displayPrice?: number; basePrice?: number }[]): number {
  let total = user.points ?? 0;
  for (const p of user.positions ?? []) {
    const a = assets.find((x) => x.id === p.albumId);
    total += p.licks * ((a?.displayPrice ?? a?.basePrice) ?? 1);
  }
  return total;
}

export function takePortfolioSnapshot(user: User, assets: { id?: string; displayPrice?: number; basePrice?: number }[], tick: number): { timestamp: string; value: number }[] {
  const hist = user.portfolioValueHistory ?? [];
  const val = computePortfolioValue(user, assets);
  if (tick % 6 === 0) {
    const next = [...hist, { timestamp: new Date().toISOString(), value: val }];
    return next.slice(-168);
  }
  return hist;
}

export function computePL(history: { timestamp: string; value: number }[], currentValue: number): { daily: number; weekly: number; lifetime: number } {
  if (!history.length) return { daily: 0, weekly: 0, lifetime: 0 };
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const sorted = [...history].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  const valDayAgo = sorted.reduce((best, h) => (new Date(h.timestamp).getTime() <= dayAgo ? h.value : best), sorted[0]?.value ?? currentValue);
  const valWeekAgo = sorted.reduce((best, h) => (new Date(h.timestamp).getTime() <= weekAgo ? h.value : best), sorted[0]?.value ?? currentValue);
  const valStart = sorted[0]?.value ?? currentValue;
  return {
    daily: currentValue - valDayAgo,
    weekly: currentValue - valWeekAgo,
    lifetime: currentValue - valStart,
  };
}

export function computeUnrealizedGain(
  position: { licks: number; totalCost: number },
  currentPrice: number
): { gain: number; gainPct: number } {
  const costBasis = position.totalCost;
  const currentVal = position.licks * currentPrice;
  const gain = currentVal - costBasis;
  const gainPct = costBasis > 0 ? (gain / costBasis) * 100 : 0;
  return { gain, gainPct };
}

export function computeRealizedGains(sellHistory: { albumId: string; licksSold: number; sellPrice: number; costBasis?: number }[]): number {
  let realized = 0;
  for (const s of sellHistory ?? []) {
    if (s.costBasis != null) {
      realized += (s.sellPrice - s.costBasis) * s.licksSold;
    }
  }
  return realized;
}

