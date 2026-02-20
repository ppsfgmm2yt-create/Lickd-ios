export function levelFromXP(xp: number): number {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

export function computeXPForResolvedCall(opts: { profitPts: number; daysHeld: number; isFirstActionToday: boolean }): number {
  let xp = 10;
  if (opts.profitPts > 0) xp += 20;
  if (opts.daysHeld > 7) xp += 15;
  if (opts.isFirstActionToday) xp += 5;
  return xp;
}
