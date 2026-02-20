/**
 * Deterministic pricing formula (no randomness).
 * Price = basePrice * scarcityMultiplier
 *
 * Scarcity multiplier depends on:
 * - soldRatio = licksSold / totalLicks (demand / supply)
 * - expectationScore (rarity: 0–100, affects curve shape)
 *
 * exponent = 1.3 + 0.9 * (expectationScore/100)
 * scarcityMultiplier = 1 + 2.5 * pow(soldRatio, exponent)
 * capped at 3.5
 *
 * Higher sold ratio = higher price. Rarity shifts the curve.
 */

export function scarcityMultiplier(soldRatio: number, expectationScore: number): number {
  const norm = expectationScore <= 1 ? expectationScore * 100 : expectationScore;
  const exponent = 1.3 + (2.2 - 1.3) * Math.min(1, Math.max(0, norm / 100));
  const mult = 1 + 2.5 * Math.pow(Math.min(1, Math.max(0, soldRatio)), exponent);
  return Math.min(3.5, mult);
}

export function displayPriceFromBase(
  basePrice: number,
  totalLicks: number,
  licksSold: number,
  expectationScore: number,
  microVolatility = 1
): number {
  const soldRatio = totalLicks > 0 ? licksSold / totalLicks : 0;
  const mult = scarcityMultiplier(soldRatio, expectationScore);
  return Math.max(0.5, basePrice * mult * microVolatility);
}
