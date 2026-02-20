import type { FeaturedDrop } from '../types';

export function resolveFeaturedOutcome(drop: FeaturedDrop, _currentBase: number): 'HIT' | 'MISS' {
  const seed = drop.featuredDate.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return seed % 2 === 0 ? 'HIT' : 'MISS';
}

export function computeDailyCallRP(outcome: 'WIN' | 'LOSS', _expectation: number): number {
  return outcome === 'WIN' ? 25 : 0;
}

export function computeDailyCallXP(outcome: 'WIN' | 'LOSS'): number {
  return outcome === 'WIN' ? 15 : 5;
}
