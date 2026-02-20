// Daily drop: selects one featured asset per day, stores in featured_drop
// Run via cron or manually. Requires Supabase service role.
// Set secrets: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_AUTH = 'https://accounts.spotify.com/api/token';

async function getSpotifyToken(): Promise<string> {
  const clientId = Deno.env.get('SPOTIFY_CLIENT_ID');
  const clientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');
  if (!clientId || !clientSecret) throw new Error('Missing Spotify credentials');
  const auth = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(SPOTIFY_AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${auth}` },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new Error('Spotify auth failed');
  const d = await res.json();
  return d.access_token;
}

serve(async (req) => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const date = new Date().toISOString().slice(0, 10);

    const { data: existing } = await supabase.from('featured_drop').select('date').eq('date', date).single();
    if (existing) return new Response(JSON.stringify({ ok: true, date, existing: true }));

    const token = await getSpotifyToken();
    const res = await fetch(`${SPOTIFY_API}/browse/new-releases?limit=30&market=US`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    const albums = data.albums?.items ?? [];
    const withImg = albums.filter((a: { images?: { url: string }[] }) => a.images?.[0]?.url);
    if (withImg.length === 0) return new Response(JSON.stringify({ ok: false, error: 'No albums' }), { status: 500 });

    const idx = withImg.reduce((h: number, c: { name: string }) => (h * 31 + c.name.length) >>> 0, 0) % withImg.length;
    const album = withImg[idx];
    const albumId = 'album:' + album.id;

    const today = new Date(date + 'T00:00:00');
    const callEnd = new Date(today);
    callEnd.setHours(12, 0, 0, 0);
    const reveal = new Date(callEnd);
    reveal.setDate(reveal.getDate() + 1);

    const popularity = album.popularity ?? 50;
    const { error: assetErr } = await supabase.from('assets').upsert({
      id: albumId,
      type: 'album',
      title: album.name,
      artist: album.artists?.[0]?.name ?? 'Unknown',
      cover_url: album.images?.[0]?.url,
      release_date: album.release_date ?? '',
      expectation_score: 0.6,
      total_licks: 10000,
      licks_sold: 0,
      base_price: 5,
      popularity,
      popularity_snapshot: popularity,
    }, { onConflict: 'id' });
    if (assetErr) console.error('Asset upsert:', assetErr);

    const { error: dropErr } = await supabase.from('featured_drop').upsert({
      date,
      asset_id: albumId,
      type: 'album',
      call_window_ends_at: callEnd.toISOString(),
      reveal_at: reveal.toISOString(),
      expectation_score: 0.6,
      base_price_snapshot: 5,
    }, { onConflict: 'date' });
    if (dropErr) return new Response(JSON.stringify({ ok: false, error: dropErr.message }), { status: 500 });

    return new Response(JSON.stringify({ ok: true, date, asset_id: albumId }));
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
  }
});
