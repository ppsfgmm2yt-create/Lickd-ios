/**
 * Server-authoritative price. Fetches from get_asset_price RPC.
 * Adds ±1% client-side volatility for live fluctuation (updates every 2s).
 * Falls back to local display price when offline.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { getAssetPriceServer } from '../services/marketApi';
import { displayPriceFromBase } from '../engine/scarcity';
import { applyMicroVolatility } from '../engine/priceModel';

export function useServerPrice(
  assetId: string | undefined,
  fallback: { basePrice: number; totalLicks: number; licksSold: number; expectationScore: number }
): number {
  const baseRef = useRef<number>(
    displayPriceFromBase(
      fallback.basePrice ?? 1,
      fallback.totalLicks ?? 10000,
      fallback.licksSold ?? 0,
      fallback.expectationScore ?? 50
    )
  );
  const [displayPrice, setDisplayPrice] = useState<number>(() =>
    applyMicroVolatility(baseRef.current)
  );

  const fetchPrice = useCallback(async () => {
    if (!assetId) return;
    try {
      const serverPrice = await getAssetPriceServer(assetId);
      if (serverPrice != null && serverPrice > 0) {
        baseRef.current = serverPrice;
      }
    } catch {
      // Offline or API error: keep last base
    }
  }, [assetId]);

  useEffect(() => {
    if (!assetId) {
      baseRef.current = displayPriceFromBase(
        fallback.basePrice ?? 1,
        fallback.totalLicks ?? 10000,
        fallback.licksSold ?? 0,
        fallback.expectationScore ?? 50
      );
      setDisplayPrice(applyMicroVolatility(baseRef.current));
      return;
    }
    fetchPrice();
    const fetchId = setInterval(fetchPrice, 2000);
    const volId = setInterval(() => {
      setDisplayPrice(applyMicroVolatility(baseRef.current));
    }, 2000);
    return () => {
      clearInterval(fetchId);
      clearInterval(volId);
    };
  }, [assetId, fetchPrice]);

  return displayPrice;
}
