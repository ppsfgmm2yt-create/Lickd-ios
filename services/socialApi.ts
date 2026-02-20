/**
 * Social API: messages, trade requests, friends
 */

import { supabase } from '../lib/supabase';

// Friends
export type FriendEntry = { userId: string; username: string; rp: number; streak: number };

export async function searchUsersByUsernameServer(query: string): Promise<{ ok: boolean; error?: string; users?: { id: string; username: string; rp: number; streak_daily: number }[] }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('search_users_by_username', { p_query: query });
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; users?: { id: string; username: string; rp: number; streak_daily: number }[] };
  return { ...r, users: r.users ?? [] };
}

export async function sendFriendRequestServer(username: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('send_friend_request', { p_username: username.trim() });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function listFriendsServer(): Promise<{ ok: boolean; error?: string; friends?: FriendEntry[] }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('list_friends');
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; friends?: FriendEntry[] };
  return { ...r, friends: (r.friends ?? []) as FriendEntry[] };
}

export async function listFriendRequestsServer(direction: 'incoming' | 'outgoing' = 'incoming'): Promise<{ ok: boolean; error?: string; requests?: (FriendEntry & { direction: string })[] }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('list_friend_requests', { p_direction: direction });
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; requests?: (FriendEntry & { direction: string })[] };
  return { ...r, requests: (r.requests ?? []) as (FriendEntry & { direction: string })[] };
}

export async function acceptFriendRequestServer(fromUserId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('accept_friend_request', { p_from_user_id: fromUserId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function declineFriendRequestServer(fromUserId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('decline_friend_request', { p_from_user_id: fromUserId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function removeFriendServer(friendId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('remove_friend', { p_friend_id: friendId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function blockUserServer(userId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('block_user', { p_user_id: userId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function sendMessageServer(receiverId: string, text: string): Promise<{ ok: boolean; error?: string; id?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('send_message', { p_receiver_id: receiverId, p_text: text });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string; id?: string };
}

export async function getConversationsServer(): Promise<{ ok: boolean; error?: string; conversations?: Array<{ userId: string; username: string; profilePicture?: string; lastMessage?: string; lastAt?: string }> }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('get_conversations');
  if (error) return { ok: false, error: error.message };
  type Conv = { userId: string; username: string; profilePicture?: string; lastMessage?: string; lastAt?: string };
  const r = (data ?? {}) as { ok: boolean; error?: string; conversations?: Conv[] };
  return { ...r, conversations: (r.conversations ?? []) as Conv[] };
}

export async function getMessagesServer(otherId: string, limit = 50): Promise<{ ok: boolean; error?: string; messages?: Array<{ id: string; senderId: string; text: string; createdAt: string }> }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('get_messages', { p_other_id: otherId, p_limit: limit });
  if (error) return { ok: false, error: error.message };
  type Msg = { id: string; senderId: string; text: string; createdAt: string };
  const r = (data ?? {}) as { ok: boolean; error?: string; messages?: Msg[] };
  return { ...r, messages: (r.messages ?? []) as Msg[] };
}

export async function createTradeRequestServer(
  toUserId: string,
  offeredAlbumId: string,
  offeredLicks: number,
  requestedAlbumId: string,
  requestedLicks: number
): Promise<{ ok: boolean; error?: string; id?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('create_trade_request', {
    p_to_user_id: toUserId,
    p_offered_album_id: offeredAlbumId,
    p_offered_licks: offeredLicks,
    p_requested_album_id: requestedAlbumId,
    p_requested_licks: requestedLicks,
  });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string; id?: string };
}

export type TradeRequestItem = {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromUsername: string;
  offeredAlbumId: string;
  offeredLicks: number;
  requestedAlbumId: string;
  requestedLicks: number;
  status: string;
  createdAt: string;
};

export async function listTradeRequestsServer(filter: 'all' | 'incoming' | 'outgoing' = 'all'): Promise<{ ok: boolean; error?: string; trades?: TradeRequestItem[] }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('list_trade_requests', { p_filter: filter });
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; trades?: TradeRequestItem[] };
  return { ...r, trades: r.trades ?? [] };
}

export async function acceptTradeRequestServer(tradeId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('accept_trade_request', { p_trade_id: tradeId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

export async function declineTradeRequestServer(tradeId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('decline_trade_request', { p_trade_id: tradeId });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}

// ---- Friend drop history (social ownership indicator) ----

export type FriendDropHistoryEntry = { userId: string; username: string; firstBuyAt: string };

const friendDropHistoryCache: { [assetId: string]: { data: FriendDropHistoryEntry[]; ts: number } } = {};
const FRIEND_DROP_CACHE_TTL_MS = 2 * 60 * 1000;

export async function getFriendDropHistoryForAssetServer(assetId: string): Promise<{
  ok: boolean;
  error?: string;
  friends?: FriendDropHistoryEntry[];
}> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const cached = friendDropHistoryCache[assetId];
  if (cached && Date.now() - cached.ts < FRIEND_DROP_CACHE_TTL_MS) {
    return { ok: true, friends: cached.data };
  }
  const { data, error } = await supabase.rpc('get_friend_drop_history_for_asset', { p_asset_id: assetId });
  if (error) return { ok: false, error: error.message };
  const r = (data ?? {}) as { ok: boolean; error?: string; friends?: FriendDropHistoryEntry[] };
  const list = r.friends ?? [];
  friendDropHistoryCache[assetId] = { data: list, ts: Date.now() };
  return { ok: true, friends: list };
}

export function clearFriendDropHistoryCache(assetId?: string): void {
  if (assetId) delete friendDropHistoryCache[assetId];
  else Object.keys(friendDropHistoryCache).forEach((k) => delete friendDropHistoryCache[k]);
}

export async function updateMyDropHistoryVisibilityServer(visible: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Not configured' };
  const { data, error } = await supabase.rpc('update_my_drop_history_visibility', { p_visible: visible });
  if (error) return { ok: false, error: error.message };
  return (data ?? {}) as { ok: boolean; error?: string };
}
