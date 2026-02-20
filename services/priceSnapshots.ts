/**
 * Fetch price snapshots for chart timeframes
 * Server: from Supabase price_snapshots
 * Local: synthesize from asset.priceHistory
 */

import { supabase } from '../lib/supabase';

export type Timeframe = '1H' | '24H' | '7D' | '30D' | '90D' | 'ALL';

export type LocalChartInput = {
  priceHistory?: number[];
  currentPrice: number;
};

const INTERVALS: Record<Timeframe, { hours?: number; days?: number }> = {
  '1H': { hours: 1 },
  '24H': { hours: 24 },
  '7D': { days: 7 },
  '30D': { days: 30 },
  '90D': { days: 90 },
  ALL: {},
};

export async function fetchPriceSnapshots(
  assetId: string,
  timeframe: Timeframe,
  localFallback?: LocalChartInput
): Promise<{ ts: string; price: number }[]> {
  if (supabase) {
    const server = await fetchFromServer(supabase, assetId, timeframe);
    if (server.length > 0) return server;
  }

  if (localFallback?.priceHistory?.length) {
    return synthesizeFromHistory(localFallback.priceHistory, localFallback.currentPrice, timeframe);
  }

  if (localFallback?.currentPrice) {
    return [{ ts: new Date().toISOString(), price: localFallback.currentPrice }];
  }

  return [];
}

async function fetchFromServer(
  client: NonNullable<typeof supabase>,
  assetId: string,
  timeframe: Timeframe
): Promise<{ ts: string; price: number }[]> {
  const interval = INTERVALS[timeframe];
  let query = client
    .from('price_snapshots')
    .select('ts, price')
    .eq('asset_id', assetId);

  if (interval.hours) {
    const since = new Date(Date.now() - interval.hours * 60 * 60 * 1000).toISOString();
    query = query.gte('ts', since).order('ts', { ascending: true });
  } else if (interval.days) {
    const since = new Date(Date.now() - interval.days * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte('ts', since).order('ts', { ascending: true });
  } else {
    query = query.order('ts', { ascending: false }).limit(5000);
  }

  const { data, error } = await query;
  if (error) return [];

  let rows = (data ?? []).map((r: { ts: string; price?: number; display_price?: number }) => ({
    ts: r.ts,
    price: parseFloat(String(r.price ?? r.display_price ?? 0)) || 0,
  }));

  if (!interval.hours && !interval.days) {
    rows = rows.reverse();
  }

  return downsample(rows, timeframe);
}

function synthesizeFromHistory(
  history: number[],
  currentPrice: number,
  timeframe: Timeframe
): { ts: string; price: number }[] {
  const now = Date.now();
  const interval = INTERVALS[timeframe];
  let startMs = now - 24 * 60 * 60 * 1000;
  if (interval.hours) startMs = now - interval.hours * 60 * 60 * 1000;
  else if (interval.days) startMs = now - interval.days * 24 * 60 * 60 * 1000;
  else startMs = 0;

  const merged = [...history, currentPrice].filter((p) => p > 0);
  const step = Math.max(60000, (now - startMs) / Math.max(1, merged.length));
  return merged.map((price, i) => ({
    ts: new Date(startMs + i * step).toISOString(),
    price,
  }));
}

/** Downsample to max 500 points, aggregate by interval */
function downsample(
  rows: { ts: string; price: number }[],
  timeframe: Timeframe
): { ts: string; price: number }[] {
  if (rows.length <= 500) return rows;

  const bucketMs =
    timeframe === '1H' ? 60_000 * 1 : timeframe === '24H' ? 60_000 * 5 : 60_000 * 60;
  const buckets = new Map<number, { sum: number; count: number }>();

  for (const r of rows) {
    const t = new Date(r.ts).getTime();
    const bucket = Math.floor(t / bucketMs) * bucketMs;
    const cur = buckets.get(bucket) ?? { sum: 0, count: 0 };
    cur.sum += r.price;
    cur.count += 1;
    buckets.set(bucket, cur);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ts, { sum, count }]) => ({
      ts: new Date(ts).toISOString(),
      price: Math.round((sum / count) * 10000) / 10000,
    }));
}
