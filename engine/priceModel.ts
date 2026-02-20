/**
 * Price model: performance + scarcity + momentum + micro-volatility
 * Server formula: basePrice × performance × scarcity × momentum
 * Client adds micro-volatility (±0.15%) for display only
 */

import { scarcityMultiplier } from './scarcity';

export type PriceInput = {
  basePrice: number;
  totalLicks: number;
  licksSold: number;
  expectationScore: number;
  currentPopularity: number;
  popularitySnapshot: number;
  price1HourAgo?: number;
  priceAtDayStart?: number;
};

/** Performance: ratio clamped 0.5–2, mult = 1 + (ratio-1)*1.2 */
function performanceMultiplier(current: number, initial: number): number {
  const init = Math.max(0.1, initial);
  const ratio = Math.min(2, Math.max(0.5, current / init));
  return 1 + (ratio - 1) * 1.2;
}

/** Momentum: (now - 1h) / 1h, mult = 1 + clamp(momentum*0.5, -0.2, 0.2) */
function momentumMultiplier(priceNow: number, price1h: number): number {
  if (!price1h || price1h <= 0) return 1;
  const momentum = (priceNow - price1h) / price1h;
  return 1 + Math.min(0.2, Math.max(-0.2, momentum * 0.5));
}

/** Server authoritative price (no micro-volatility) */
export function computeServerPrice(inp: PriceInput): number {
  const scarcity = scarcityMultiplier(
    inp.totalLicks > 0 ? inp.licksSold / inp.totalLicks : 0,
    inp.expectationScore
  );
  const perf = performanceMultiplier(
    inp.currentPopularity ?? 50,
    inp.popularitySnapshot ?? 50
  );
  const baseScarcityPrice = inp.basePrice * scarcity;
  const momentum = momentumMultiplier(baseScarcityPrice * perf, inp.price1HourAgo ?? baseScarcityPrice * perf);
  let price = inp.basePrice * perf * scarcity * momentum;

  const dayStart = inp.priceAtDayStart ?? inp.basePrice;
  price = Math.min(dayStart * 1.15, Math.max(dayStart * 0.85, price));

  return Math.max(0.5, Math.round(price * 10000) / 10000);
}

/** Micro-volatility: ±1%, client-side only, averages to zero */
export function applyMicroVolatility(serverPrice: number): number {
  const noise = (Math.random() - 0.5) * 0.02;
  return Math.max(0.5, serverPrice * (1 + noise));
}
