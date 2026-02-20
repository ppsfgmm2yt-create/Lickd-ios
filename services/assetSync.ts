/**
 * Sync local Asset to Supabase assets table.
 * Required for server-side buy/sell to work on user-added assets.
 */

import { supabase } from '../lib/supabase';
import type { Asset } from '../types';

export async function upsertAssetToSupabase(asset: Asset): Promise<void> {
  if (!supabase) return;
  const expScore = (asset.expectationScore ?? 50) <= 1 ? (asset.expectationScore ?? 0.5) : (asset.expectationScore ?? 50) / 100;
  await supabase.from('assets').upsert(
    {
      id: asset.id,
      type: asset.id.startsWith('track:') ? 'track' : 'album',
      title: asset.title,
      artist: asset.artist,
      cover_url: asset.coverArtUrl,
      release_date: asset.releaseDate ?? '',
      expectation_score: expScore,
      total_licks: asset.totalLicks ?? 10000,
      licks_sold: asset.licksSold ?? 0,
      base_price: asset.basePrice ?? 1,
      popularity: asset.currentPopularity ?? 50,
      popularity_snapshot: asset.popularitySnapshot ?? asset.currentPopularity ?? 50,
    },
    { onConflict: 'id' }
  );
}
