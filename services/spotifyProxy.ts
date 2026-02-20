/**
 * Spotify API via Supabase Edge Function proxy.
 * Use when Supabase is configured; falls back to direct spotify.ts when not.
 */

import Constants from 'expo-constants';
import type { SpotifySearchResult } from './spotify';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;
const supabaseUrl = extra.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = extra.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

function proxyUrl(path: string, params?: Record<string, string>): string {
  if (!supabaseUrl) return '';
  const base = supabaseUrl.replace(/\/$/, '') + '/functions/v1/spotify-proxy';
  const u = new URL(base + path);
  if (params) Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

function proxyHeaders(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (supabaseAnonKey) {
    // Use apikey header - works better with Supabase Edge Functions (no-verify-jwt)
    h['apikey'] = supabaseAnonKey;
    h['Authorization'] = 'Bearer ' + supabaseAnonKey;
  }
  return h;
}


export function hasSpotifyProxy(): boolean {
  return !!supabaseUrl;
}

export async function searchProxy(q: string): Promise<SpotifySearchResult> {
  const url = proxyUrl('/search', { q });
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = d.error?.message ?? d.error ?? (typeof d === 'string' ? d : '');
    throw new Error('Spotify search failed: ' + res.status + (msg ? ' - ' + msg : ''));
  }
  return {
    artists: d.artists?.items ?? [],
    albums: d.albums?.items ?? [],
    tracks: d.tracks?.items ?? [],
  };
}

export async function getAlbumProxy(id: string) {
  const url = proxyUrl(`/albums/${id}`);
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  if (!res.ok) throw new Error('Album failed');
  return res.json();
}

export async function getArtistProxy(id: string) {
  const url = proxyUrl(`/artists/${id}`);
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  if (!res.ok) throw new Error('Artist failed');
  return res.json();
}

export async function getArtistAlbumsProxy(id: string, limit = 10) {
  // Spotify API max for artist albums is 10
  const url = proxyUrl(`/artists/${id}/albums`, { limit: String(Math.min(10, Math.max(1, limit))) });
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Artist albums failed: ' + res.status + (d.error?.message ? ' ' + d.error.message : ''));
  return d.items ?? [];
}

export async function getTrackProxy(id: string) {
  const url = proxyUrl(`/tracks/${id}`);
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  if (!res.ok) throw new Error('Track failed');
  return res.json();
}

export async function getNewReleasesProxy(limit = 20) {
  const url = proxyUrl('/browse/new-releases', { limit: String(limit) });
  if (!url) throw new Error('Spotify proxy not configured');
  const res = await fetch(url, { headers: proxyHeaders() });
  if (!res.ok) throw new Error('New releases failed');
  const d = await res.json();
  return d.albums?.items ?? [];
}
