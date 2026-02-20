/**
 * Sync featured drop to Supabase so get_daily_drop_state and place_drop_stake work.
 */

import { supabase } from '../lib/supabase';
import type { FeaturedDrop } from '../types';
import { upsertAssetToSupabase } from './assetSync';
import { totalLicksFromPopularity } from '../engine/supplyTiers';
import type { Asset } from '../types';

export async function syncFeaturedDropToSupabase(drop: FeaturedDrop): Promise<void> {
  if (!supabase) return;
  const assetId = drop.id;
  const pop = Math.min(100, Math.max(0, (drop.expectationScore ?? 0.5) * 100));
  const totalLicks = totalLicksFromPopularity(pop);
  const minimalAsset: Asset = {
    id: assetId,
    artist: drop.artist,
    title: drop.title,
    coverArtUrl: drop.coverUrl,
    releaseDate: drop.releaseDate,
    artistPopularity: pop,
    currentPopularity: pop,
    popularityHistory: [pop],
    expectationScore: drop.expectationScore,
    volatility: 1.2,
    releaseType: 'album',
    basePrice: drop.basePriceAtFeature,
    displayPrice: drop.basePriceAtFeature,
    priceHistory: [drop.basePriceAtFeature],
    totalLicks,
    licksSold: 0,
  };
  await upsertAssetToSupabase(minimalAsset);
  await supabase.from('featured_drop').upsert(
    {
      date: drop.featuredDate,
      asset_id: assetId,
      type: drop.type,
      call_window_ends_at: drop.callWindowEndsAt,
      reveal_at: drop.revealAt,
      expectation_score: drop.expectationScore,
      base_price_snapshot: drop.basePriceAtFeature,
    },
    { onConflict: 'date' }
  );
}
