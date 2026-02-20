export function computeRP(opts: { profitPts: number; avgEntryPrice: number; sellPrice: number; licksSold: number; daysHeld: number; expectationScore: number }): number {
  const base = opts.profitPts > 0 ? 10 : 0;
  const daysBonus = Math.min(opts.daysHeld * 2, 20);
  return Math.round(base + daysBonus + (opts.expectationScore ?? 0.5) * 5);
}

export function daysBetween(a: string, b: string): number {
  const d1 = new Date(a.slice(0, 10)).getTime();
  const d2 = new Date(b.slice(0, 10)).getTime();
  return Math.floor((d2 - d1) / 86400000);
}
