/**
 * Total shares (licks) per album based on artist popularity and audience size (monthly listeners / followers).
 * More popular artists + more listeners = fewer shares (more exclusive).
 * Smaller/emerging artists = more shares (more liquid).
 */
function baseLicksFromPopularity(pop: number): number {
  if (pop >= 95) return 2_500;
  if (pop >= 90) return 5_000;
  if (pop >= 85) return 7_500;
  if (pop >= 80) return 10_000;
  if (pop >= 70) return 15_000;
  if (pop >= 60) return 20_000;
  if (pop >= 50) return 25_000;
  if (pop >= 40) return 30_000;
  if (pop >= 30) return 40_000;
  return 50_000;
}

/**
 * Scale factor from audience size (followers or monthly listeners).
 * Bigger audience = more exclusive = fewer licks (multiplier < 1).
 */
function listenerScaleFactor(listenersOrFollowers: number): number {
  if (listenersOrFollowers >= 50_000_000) return 0.2;
  if (listenersOrFollowers >= 20_000_000) return 0.35;
  if (listenersOrFollowers >= 10_000_000) return 0.5;
  if (listenersOrFollowers >= 5_000_000) return 0.6;
  if (listenersOrFollowers >= 1_000_000) return 0.75;
  if (listenersOrFollowers >= 500_000) return 0.85;
  if (listenersOrFollowers >= 100_000) return 0.92;
  return 1;
}

/**
 * Total licks from popularity only (backward compatible).
 * Use totalLicksFromPopularityAndListeners when you have follower/listener counts.
 */
export function totalLicksFromPopularity(pop: number, monthlyListenersOrFollowers?: number): number {
  if (monthlyListenersOrFollowers != null && monthlyListenersOrFollowers > 0) {
    return totalLicksFromPopularityAndListeners(pop, monthlyListenersOrFollowers);
  }
  return baseLicksFromPopularity(pop);
}

/**
 * Total licks from popularity and monthly listeners (or followers).
 * When listeners/followers is provided, supply is reduced for bigger artists.
 */
export function totalLicksFromPopularityAndListeners(
  pop: number,
  monthlyListenersOrFollowers: number
): number {
  const base = baseLicksFromPopularity(pop);
  const scale = listenerScaleFactor(monthlyListenersOrFollowers);
  return Math.max(1_000, Math.round(base * scale));
}
