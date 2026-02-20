/**
 * Box earn conditions (achievement-based, not RNG).
 */

import type { User, UserCall } from '../types';

export type EarnEvent =
  | { type: 'STREAK_MILESTONE'; streak: number }
  | { type: 'LEVEL_UP'; level: number }
  | { type: 'WEEKLY_PARTICIPATION'; calls: number }
  | { type: 'CORRECT_EARLY'; earlyScore: number }
  | { type: 'CORRECT_CONTRARIAN' }
  | { type: 'CORRECT_STREAK_MILESTONE'; streak: number }
  | { type: 'WEEKLY_TOP_10'; rank: number };

const STREAK_COMMON_MILESTONES = [3, 6, 9, 12];
const CORRECT_STREAK_RARE_MILESTONES = [5, 7, 10];
const WEEKLY_CALLS_FOR_COMMON = 5;

export function checkCommonBoxEarn(
  user: User,
  event: EarnEvent
): boolean {
  switch (event.type) {
    case 'STREAK_MILESTONE':
      return STREAK_COMMON_MILESTONES.includes(event.streak);
    case 'LEVEL_UP':
      return event.level >= 1;
    case 'WEEKLY_PARTICIPATION':
      return event.calls >= WEEKLY_CALLS_FOR_COMMON;
    default:
      return false;
  }
}

export function checkRareBoxEarn(
  user: User,
  event: EarnEvent
): boolean {
  switch (event.type) {
    case 'CORRECT_EARLY':
      return event.earlyScore >= 0.7;
    case 'CORRECT_CONTRARIAN':
      return true;
    case 'CORRECT_STREAK_MILESTONE':
      return CORRECT_STREAK_RARE_MILESTONES.includes(event.streak);
    case 'WEEKLY_TOP_10':
      return event.rank <= 10;
    default:
      return false;
  }
}

export function getCallsThisWeek(userCalls: UserCall[]): number {
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const cut = weekStart.getTime();
  return userCalls.filter((c) => new Date(c.placedAt).getTime() >= cut).length;
}

/** Returns user-friendly hints for when the next box will unlock. */
export function getNextBoxHints(user: { dailyCallStreak?: number; correctCallStreak?: number } | null): { common: string | null; rare: string | null } {
  if (!user) return { common: null, rare: null };
  const dailyStreak = user.dailyCallStreak ?? 0;
  const correctStreak = user.correctCallStreak ?? 0;

  const nextCommon = STREAK_COMMON_MILESTONES.find((m) => m > dailyStreak);
  const nextRare = CORRECT_STREAK_RARE_MILESTONES.find((m) => m > correctStreak);

  return {
    common: nextCommon != null ? `Next Common Box: ${nextCommon} day streak` : null,
    rare: nextRare != null ? `Next Rare Box: ${nextRare} correct streak` : null,
  };
}
