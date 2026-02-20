import type { Asset } from '../types';
import { applyMicroVolatility } from './priceModel';
import { displayPriceFromBase } from './scarcity';

/** Append to priceHistory every ~60s (12 ticks at 5s). Cap at 500. */
const TICKS_PER_SNAPSHOT = 12;
const MAX_HISTORY = 500;

export function runGlobalUpdate(assets: Asset[], tick?: number): Asset[] {
  const shouldSnapshot = tick != null && tick > 0 && tick % TICKS_PER_SNAPSHOT === 0;

  return assets.map((a) => {
    const base = a.basePrice ?? 1;
    const disp = a.displayPrice ?? base;
    const serverPrice = displayPriceFromBase(
      base,
      a.totalLicks ?? 10000,
      a.licksSold ?? 0,
      a.expectationScore ?? 50
    );
    const newDisp = applyMicroVolatility(serverPrice);

    const history = a.priceHistory ?? [];
    const nextHistory = shouldSnapshot
      ? [...history, newDisp].slice(-MAX_HISTORY)
      : history;

    return { ...a, displayPrice: newDisp, priceHistory: nextHistory };
  });
}
