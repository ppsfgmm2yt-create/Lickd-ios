import type { Asset } from '../types';
import { computeExpectation } from '../engine/expectation';
import { totalLicksFromPopularity } from '../engine/supplyTiers';

// Deterministic placeholder images (picsum.photos works in RN)
function coverUrl(_title: string, index: number): string {
  const seeds = [237, 238, 239, 240, 241];
  const s = seeds[index % seeds.length];
  return `https://picsum.photos/id/${s}/400/400`;
}

function priceFromPop(pop: number): number {
  return Math.round((5 + (pop / 100) * 15) * 100) / 100;
}

const RAW = [
  { id: 's1', artist: 'Billie Eilish', title: 'HIT ME HARD AND SOFT', releaseDate: '2024-05-17', artistPopularity: 92, currentPopularity: 88, popularityHistory: [82, 85, 87, 88], volatility: 1.2, releaseType: 'album' as const, genre: 'pop' },
  { id: 's2', artist: 'Charli XCX', title: 'Brat', releaseDate: '2024-06-07', artistPopularity: 78, currentPopularity: 72, popularityHistory: [68, 70, 71, 72], volatility: 1.8, releaseType: 'album' as const, genre: 'pop' },
  { id: 's3', artist: 'Kendrick Lamar', title: 'Not Like Us', releaseDate: '2024-05-04', artistPopularity: 95, currentPopularity: 91, popularityHistory: [89, 90, 91], volatility: 1.0, releaseType: 'single' as const, genre: 'rap' },
  { id: 's4', artist: 'Sabrina Carpenter', title: "Short n' Sweet", releaseDate: '2024-08-23', artistPopularity: 85, currentPopularity: 79, popularityHistory: [75, 77, 78, 79], volatility: 1.4, releaseType: 'album' as const, genre: 'pop' },
  { id: 's5', artist: 'Beyoncé', title: 'COWBOY CARTER', releaseDate: '2024-03-29', artistPopularity: 98, currentPopularity: 94, popularityHistory: [90, 92, 93], volatility: 0.8, releaseType: 'album' as const, genre: 'country' },
];

export function getAssets(): Asset[] {
  return RAW.map((a) => {
    const p = Math.max(1, priceFromPop(a.currentPopularity));
    const total = totalLicksFromPopularity(a.artistPopularity);
    return {
      ...a,
      coverArtUrl: coverUrl(a.title, RAW.indexOf(a)),
      expectationScore: computeExpectation(a),
      basePrice: p,
      displayPrice: p,
      priceHistory: [p],
      totalLicks: total,
      licksSold: 0,
    };
  });
}
