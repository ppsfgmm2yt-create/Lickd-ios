// Spotify proxy - mints tokens server-side, proxies search/album/artist/track
// Deploy: supabase functions deploy spotify-proxy
// Set secrets: supabase secrets set SPOTIFY_CLIENT_ID=xxx SPOTIFY_CLIENT_SECRET=xxx

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_AUTH = 'https://accounts.spotify.com/api/token';

async function getToken(): Promise<string> {
  const clientId = Deno.env.get('SPOTIFY_CLIENT_ID');
  const clientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');
  if (!clientId || !clientSecret) throw new Error('Missing Spotify credentials');

  const auth = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(SPOTIFY_AUTH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${auth}`,
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Spotify auth failed: ${res.status} - Check SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Supabase secrets. ${text.slice(0, 200)}`);
  }
  const d = await res.json();
  return d.access_token;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

async function proxy(path: string, token: string, retry = true): Promise<Response> {
  const url = `${SPOTIFY_API}${path}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  // Retry once with a fresh token if Spotify returns 401 (token propagation / clock skew)
  if (res.status === 401 && retry) {
    const newToken = await getToken();
    return proxy(path, newToken, false);
  }
  const data = await res.json().catch(() => ({}));
  return new Response(JSON.stringify(data), {
    status: res.status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  };

  try {
    const url = new URL(req.url);
    const idx = url.pathname.indexOf('/spotify-proxy');
    const path = idx >= 0 ? (url.pathname.slice(idx + '/spotify-proxy'.length) || '/') : url.pathname || '/';
    const token = await getToken();

    if (path.startsWith('/search')) {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 250);
      if (!q) return new Response(JSON.stringify({ error: 'Missing query' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });
      // Spotify Search API limit: 0-10 per type
      const limit = Math.min(10, Math.max(1, parseInt(url.searchParams.get('limit') || '10', 10) || 10));
      return proxy(`/search?q=${encodeURIComponent(q)}&type=artist,album,track&limit=${limit}&market=US`, token);
    }
    if (path.startsWith('/albums/')) {
      const id = path.split('/')[2];
      return proxy(`/albums/${id}`, token);
    }
    if (path.match(/^\/artists\/[^/]+\/albums/)) {
      const id = path.split('/')[2];
      // Spotify API max for artist albums is 10
      const limit = Math.min(10, Math.max(1, parseInt(url.searchParams.get('limit') || '10', 10) || 10));
      return proxy(`/artists/${id}/albums?limit=${limit}&market=US&include_groups=album,single`, token);
    }
    if (path.startsWith('/artists/')) {
      const id = path.split('/')[2];
      return proxy(`/artists/${id}`, token);
    }
    if (path.startsWith('/tracks/')) {
      const id = path.split('/')[2];
      return proxy(`/tracks/${id}`, token);
    }
    if (path.startsWith('/browse/new-releases')) {
      const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      return proxy(`/browse/new-releases?limit=${limit}&market=US`, token);
    }

    return new Response(JSON.stringify({ error: 'Unknown path' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
});
