export function boxForBigWin(_rp: number): { id: string; type: string } | null {
  return null;
}
export function boxForStreakMilestone(_n: number): { id: string; type: string } | null {
  return null;
}
export function boxesForLevelUp(_prev: number, _next: number): { id: string; type: string }[] {
  return [];
}
export function openBox(_user: unknown): { type: string } {
  return { type: 'xp_boost' };
}
