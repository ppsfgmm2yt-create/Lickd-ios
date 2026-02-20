/**
 * Box API: open box, award box, load inventory.
 * Server runs weighted drop for fairness.
 */

import { supabase } from '../lib/supabase';
import type { DropResult } from '../types/boxes';
import type { UserInventory } from '../types/boxes';

export type OpenBoxResult = { ok: boolean; error?: string; drop?: DropResult };
export type AwardBoxResult = { ok: boolean; error?: string };
export type GetInventoryResult = { ok: boolean; error?: string } & Partial<UserInventory>;

function parseDrop(d: { kind?: string; amount?: number; multiplier?: number; uses?: number; cosmeticId?: string; badgeId?: string }): DropResult | undefined {
  if (!d?.kind) return undefined;
  if (d.kind === 'XP') return { kind: 'XP', amount: d.amount ?? 0 };
  if (d.kind === 'RP_BOOST') return { kind: 'RP_BOOST', multiplier: d.multiplier ?? 1.05, uses: d.uses ?? 2 };
  if (d.kind === 'FADE_SHIELD') return { kind: 'FADE_SHIELD', uses: d.uses ?? 1 };
  if (d.kind === 'EARLY_MULTIPLIER') return { kind: 'EARLY_MULTIPLIER', multiplier: d.multiplier ?? 1.1, uses: d.uses ?? 1 };
  if (d.kind === 'COSMETIC') return { kind: 'COSMETIC', cosmeticId: d.cosmeticId ?? 'glow_sm' };
  if (d.kind === 'BADGE') return { kind: 'BADGE', badgeId: d.badgeId ?? 'box_master' };
  return undefined;
}

export async function openBoxServer(boxType: 'COMMON' | 'RARE'): Promise<OpenBoxResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('open_box', { p_box_type: boxType });
  if (error) return { ok: false, error: error.message };
  const d = (data ?? {}) as { ok?: boolean; error?: string; drop?: Record<string, unknown> };
  const drop = d.drop ? parseDrop(d.drop as Parameters<typeof parseDrop>[0]) : undefined;
  return { ok: d.ok ?? false, error: d.error, drop };
}

export async function awardBoxServer(userId: string, boxType: 'COMMON' | 'RARE', count = 1): Promise<AwardBoxResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('award_box', {
    p_user_id: userId,
    p_box_type: boxType,
    p_count: count,
  });
  if (error) return { ok: false, error: error.message };
  const d = (data ?? {}) as { ok?: boolean; error?: string };
  return { ok: d.ok ?? false, error: d.error };
}

export async function awardBoxSelfServer(boxType: 'COMMON' | 'RARE', count = 1): Promise<AwardBoxResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('award_box_self', {
    p_box_type: boxType,
    p_count: count,
  });
  if (error) return { ok: false, error: error.message };
  const d = (data ?? {}) as { ok?: boolean; error?: string };
  return { ok: d.ok ?? false, error: d.error };
}

export async function getInventoryServer(): Promise<GetInventoryResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not authenticated' };

  const { data, error } = await supabase.rpc('get_inventory');
  if (error) return { ok: false, error: error.message };
  const d = (data ?? {}) as { ok?: boolean; commonBoxes?: number; rareBoxes?: number; boosts?: Record<string, { uses: number; multiplier?: number }>; cosmetics?: string[] };
  return {
    ok: d.ok ?? false,
    commonBoxes: d.commonBoxes ?? 0,
    rareBoxes: d.rareBoxes ?? 0,
    boosts: d.boosts ?? {},
    cosmetics: d.cosmetics ?? [],
  };
}
