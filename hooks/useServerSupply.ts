/**
 * Server-authoritative supply (total_licks, licks_sold) for an asset.
 * Polls every 3 seconds so Supply and Remaining reflect buys/sells from other users.
 */

import { useState, useEffect, useCallback } from 'react';
import { getAssetSupplyServer } from '../services/marketApi';

export function useServerSupply(
  assetId: string | undefined,
  fallback: { totalLicks: number; licksSold: number }
): { totalLicks: number; licksSold: number; remaining: number } {
  const [supply, setSupply] = useState<{ totalLicks: number; licksSold: number }>(() => fallback);

  const fetchSupply = useCallback(async () => {
    if (!assetId) return;
    try {
      const server = await getAssetSupplyServer(assetId);
      if (server) {
        setSupply(server);
      }
    } catch {
      // Offline or error: keep last value
    }
  }, [assetId]);

  useEffect(() => {
    if (!assetId) {
      setSupply(fallback);
      return;
    }
    fetchSupply();
    const id = setInterval(fetchSupply, 3000);
    return () => clearInterval(id);
  }, [assetId, fetchSupply]);

  const remaining = Math.max(0, supply.totalLicks - supply.licksSold);
  return { ...supply, remaining };
}
