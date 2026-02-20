/**
 * Server-side market API (Supabase RPC).
 * Buy/sell use transactional RPCs with scarcity pricing.
 * Requires authenticated session.
 */

import { supabase } from '../lib/supabase';

export type BuyResult = { ok: boolean; error?: string; price?: number; totalCost?: number; newBalance?: number; licksOwned?: number };
export type SellResult = { ok: boolean; error?: string; price?: number; proceeds?: number; newBalance?: number; licksOwned?: number };
export type PlaceCallResult = { ok: boolean; error?: string };
export type ResolveResult = { ok: boolean; error?: string; resolved?: boolean; skipped?: boolean; outcome?: string };
export type PlaceDropStakeResult = { ok: boolean; error?: string; dropId?: string; side?: string; stake?: number; newBalance?: number };
export type DropStateResult = { ok: boolean; error?: string; dropId?: string; status?: string; closeTime?: string; result?: string; totalHitStake?: number; totalMissStake?: number; mySide?: string; myStake?: number; hitPct?: number };

export async function buyLicksServer(assetId: string, licksToBuy: number): Promise<BuyResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('buy_licks', {
    p_asset_id: assetId,
    p_licks_to_buy: licksToBuy,
  });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as BuyResult;
}

export async function sellLicksServer(assetId: string, licksToSell: number): Promise<SellResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('sell_licks', {
    p_asset_id: assetId,
    p_licks_to_sell: licksToSell,
  });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as SellResult;
}

export async function getAssetPriceServer(assetId: string): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_asset_price', { p_asset_id: assetId });
  if (error) return null;
  return typeof data === 'number' ? data : parseFloat(String(data ?? 0)) || null;
}

export async function getAssetSupplyServer(assetId: string): Promise<{ totalLicks: number; licksSold: number } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('assets')
    .select('total_licks, licks_sold')
    .eq('id', assetId)
    .single();
  if (error || !data) return null;
  return {
    totalLicks: parseInt(String(data.total_licks ?? 10000), 10) || 10000,
    licksSold: parseInt(String(data.licks_sold ?? 0), 10) || 0,
  };
}

export async function placeDailyCallServer(call: 'HIT' | 'MISS'): Promise<PlaceCallResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('place_daily_call', { p_call: call });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as PlaceCallResult;
}

export async function resolveDailyDropServer(date?: string): Promise<ResolveResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('resolve_daily_drop', { p_date: date ?? null });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as ResolveResult;
}

export async function placeDropStakeServer(side: 'HIT' | 'MISS', stakeAmount: number): Promise<PlaceDropStakeResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('place_drop_stake', { p_side: side, p_stake_amount: stakeAmount });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as PlaceDropStakeResult;
}

export async function getDailyDropStateServer(date?: string): Promise<DropStateResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('get_daily_drop_state', { p_date: date ?? null });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as DropStateResult;
}

export async function resolveDropZeroSumServer(date?: string): Promise<ResolveResult> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('resolve_drop_zero_sum', { p_date: date ?? null });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as ResolveResult;
}

export async function getTopOwnersServer(assetId: string): Promise<Array<{ userId: string; username: string; profilePicture?: string; licksOwned: number }>> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_top_owners', { p_asset_id: assetId });
  if (error) return [];
  return Array.isArray(data) ? data : (data ?? []);
}

export async function getMyPointsServer(): Promise<{ ok: boolean; error?: string; points?: number }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('get_my_points');
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string; points?: number };
}

export type ProfileUser = {
  id: string;
  username: string;
  points: number;
  rp: number;
  xp: number;
  level: number;
  streak_daily: number;
  streak_correct: number;
  last_call_date: string | null;
  show_drop_history_to_friends?: boolean;
};

export type ProfilePosition = { albumId: string; licks: number; totalCost: number };

export async function getMyProfileServer(): Promise<{
  ok: boolean;
  error?: string;
  user?: ProfileUser;
  positions?: ProfilePosition[];
}> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; user?: ProfileUser; positions?: ProfilePosition[] };
  return { ...r, positions: r.positions ?? [] };
}
