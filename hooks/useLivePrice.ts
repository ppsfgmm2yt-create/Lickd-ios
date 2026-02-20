import { useState, useEffect, useRef } from 'react';
import { displayPriceFromBase } from '../engine/scarcity';
import { applyMicroVolatility } from '../engine/priceModel';

/**
 * Returns live display price with micro-volatility (±0.15%), updating every second.
 * Server price is base; noise is client-only, averages to zero.
 */
export function useLivePrice(
  basePrice: number,
  totalLicks: number,
  licksSold: number,
  expectationScore: number,
  serverPrice?: number
): number {
  const server = serverPrice ?? displayPriceFromBase(basePrice, totalLicks, licksSold, expectationScore);
  const [price, setPrice] = useState(() => applyMicroVolatility(server));

  useEffect(() => {
    const id = setInterval(() => {
      const base = serverPrice ?? displayPriceFromBase(basePrice, totalLicks, licksSold, expectationScore);
      setPrice(applyMicroVolatility(base));
    }, 1000);
    return () => clearInterval(id);
  }, [basePrice, totalLicks, licksSold, expectationScore, serverPrice]);

  return price;
}
