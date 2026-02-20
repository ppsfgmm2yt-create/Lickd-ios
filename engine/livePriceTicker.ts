import type { Asset } from '../types';

export function updateLivePrices(assets: Asset[]): Asset[] {
  return assets.map((a) => {
    const base = a.basePrice ?? 1;
    const disp = a.displayPrice ?? base;
    const tick = (Math.random() - 0.5) * 0.01;
    const next = Math.max(0.5, disp * (1 + tick));
    return { ...a, displayPrice: next };
  });
}
