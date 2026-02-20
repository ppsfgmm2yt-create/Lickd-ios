import Constants from 'expo-constants';

const API = 'https://api.spotify.com/v1';
const AUTH = 'https://accounts.spotify.com/api/token';

function creds(): { clientId: string; clientSecret: string } {
  const e = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;
  let clientId = (e.SPOTIFY_CLIENT_ID ?? '').trim();
  let clientSecret = (e.SPOTIFY_CLIENT_SECRET ?? '').trim();
  if (!clientId || !clientSecret) {
    try {
      const cfg = require('../app.config.js');
      const extra = cfg.expo?.extra ?? {};
      clientId = (extra.SPOTIFY_CLIENT_ID ?? '').trim();
      clientSecret = (extra.SPOTIFY_CLIENT_SECRET ?? '').trim();
    } catch (_) {}
  }
  return { clientId, clientSecret };
}

function b64(s: string): string {
  if (typeof globalThis !== 'undefined' && typeof (globalThis as { btoa?: (x: string) => string }).btoa === 'function') {
    try {
      return (globalThis as { btoa: (x: string) => string }).btoa(s);
    } catch (_) {}
  }
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let o = '';
  for (let i = 0; i < s.length; i += 3) {
    const a = s.charCodeAt(i), b = i + 1 < s.length ? s.charCodeAt(i + 1) : 0, d = i + 2 < s.length ? s.charCodeAt(i + 2) : 0;
    const n = (a << 16) | (b << 8) | d;
    o += c[(n >> 18) & 63] + c[(n >> 12) & 63] + c[(n >> 6) & 63] + c[n & 63];
  }
  const p = s.length % 3;
  return (p ? o.slice(0, -(3 - p)) : o) + (p === 1 ? '==' : p === 2 ? '=' : '');
}

let token: string | null = null;
let expires = 0;

function clearToken() {
  token = null;
  expires = 0;
}

async function getToken(): Promise<string> {
  if (token && Date.now() < expires - 60000) return token;
  const { clientId, clientSecret } = creds();
  if (!clientId || !clientSecret || clientId === 'your_client_id_here' || clientSecret === 'your_client_secret_here') {
    throw new Error('Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to app.config.js');
  }
  const authHeader = 'Basic ' + b64(clientId + ':' + clientSecret);
  const res = await fetch(AUTH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': authHeader,
    },
    body: 'grant_type=client_credentials',
  });
  const txt = await res.text();
  if (!res.ok) {
    clearToken();
    throw new Error('Spotify auth failed: ' + res.status + ' ' + txt);
  }
  const d = JSON.parse(txt);
  token = d.access_token;
  expires = Date.now() + (d.expires_in || 3600) * 1000;
  return token!;
}

export function hasSpotifyConfig(): boolean {
  const { clientId, clientSecret } = creds();
  return !!(clientId && clientSecret && clientId !== 'your_client_id_here' && clientSecret !== 'your_client_secret_here');
}

export interface SpotifySearchResult {
  artists: { id: string; name: string; images: { url: string; width?: number; height?: number }[] }[];
  albums: { id: string; name: string; artists: { id: string; name: string }[]; images: { url: string }[]; release_date: string }[];
  tracks: { id: string; name: string; artists: { id: string; name: string }[]; album: { images: { url: string }[]; release_date?: string } }[];
}

export async function search(q: string): Promise<SpotifySearchResult> {
  const query = String(q || '').trim().slice(0, 100);
  if (!query) return { artists: [], albums: [], tracks: [] };
  let t = await getToken();
  const url = API + '/search?q=' + encodeURIComponent(query) + '&type=artist,album,track&limit=10&market=US';
  let res = await fetch(url, { headers: { 'Authorization': 'Bearer ' + t } });
  if (res.status === 401) {
    clearToken();
    t = await getToken();
    res = await fetch(url, { headers: { 'Authorization': 'Bearer ' + t } });
  }
  const txt = await res.text();
  if (!res.ok) throw new Error('Spotify search failed: ' + res.status + ' ' + txt);
  const d = JSON.parse(txt);
  return { artists: d.artists?.items ?? [], albums: d.albums?.items ?? [], tracks: d.tracks?.items ?? [] };
}

export function bestImage(imgs: { url: string; width?: number }[]): string {
  if (!imgs?.length) return '';
  const s = [...imgs].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return s[0].url;
}

export async function getArtist(id: string): Promise<{ popularity: number; name: string; images?: { url: string }[]; followers?: number }> {
  const t = await getToken();
  const res = await fetch(API + '/artists/' + id, { headers: { 'Authorization': 'Bearer ' + t } });
  if (!res.ok) throw new Error('Artist failed');
  const d = await res.json();
  const followers = d.followers?.total ?? 0;
  return { popularity: d.popularity ?? 50, name: d.name ?? '', images: d.images ?? [], followers };
}

export async function getArtistAlbums(id: string, limit = 10): Promise<{ id: string; name: string; artists: { id: string; name: string }[]; images: { url: string }[]; release_date: string; album_type: string }[]> {
  const t = await getToken();
  const l = Math.min(10, Math.max(1, limit)); // Spotify API max for artist albums is 10
  const res = await fetch(API + '/artists/' + id + '/albums?limit=' + l + '&market=US&include_groups=album,single', { headers: { 'Authorization': 'Bearer ' + t } });
  if (!res.ok) throw new Error('Artist albums failed');
  const d = await res.json();
  return (d.items ?? []).map((a: Record<string, unknown>) => ({
    id: a.id,
    name: a.name ?? '',
    artists: a.artists ?? [],
    images: a.images ?? [],
    release_date: a.release_date ?? '',
    album_type: a.album_type ?? 'album',
  }));
}

export async function getAlbum(id: string): Promise<{ popularity: number; release_date: string; artists: { id: string; name: string }[]; images: { url: string }[]; name: string; album_type: string }> {
  const t = await getToken();
  const res = await fetch(API + '/albums/' + id, { headers: { 'Authorization': 'Bearer ' + t } });
  if (!res.ok) throw new Error('Album failed');
  const d = await res.json();
  return { popularity: d.popularity ?? 50, release_date: d.release_date ?? '', artists: d.artists ?? [], images: d.images ?? [], name: d.name ?? '', album_type: d.album_type ?? 'album' };
}

export async function getTrack(id: string): Promise<{ popularity: number; name: string; artists: { id: string; name: string }[]; album: { id: string; name: string; release_date?: string; images?: { url: string }[] } }> {
  const t = await getToken();
  const res = await fetch(API + '/tracks/' + id, { headers: { 'Authorization': 'Bearer ' + t } });
  if (!res.ok) throw new Error('Track failed');
  const d = await res.json();
  return { popularity: d.popularity ?? 50, name: d.name ?? '', artists: d.artists ?? [], album: d.album ?? {} };
}

export async function getNewReleases(limit = 20): Promise<{ id: string; name: string; artists: { id: string; name: string }[]; images: { url: string }[]; release_date: string; album_type: string }[]> {
  const t = await getToken();
  const res = await fetch(API + '/browse/new-releases?limit=' + limit + '&market=US', { headers: { 'Authorization': 'Bearer ' + t } });
  if (!res.ok) throw new Error('New releases failed');
  const d = await res.json();
  return (d.albums?.items ?? []).map((a: Record<string, unknown>) => ({
    id: a.id,
    name: a.name ?? '',
    artists: a.artists ?? [],
    images: a.images ?? [],
    release_date: a.release_date ?? '',
    album_type: a.album_type ?? 'album',
  }));
}
