import React from 'react';
import { Text } from 'react-native';
import { useServerPrice } from '../hooks/useServerPrice';

interface Props {
  assetId?: string;
  price?: number;
  basePrice: number;
  totalLicks: number;
  licksSold: number;
  expectationScore: number;
  style?: object;
}

export const LivePriceTicker = React.memo(function LivePriceTicker({
  assetId,
  price: priceProp,
  basePrice,
  totalLicks,
  licksSold,
  expectationScore,
  style,
}: Props) {
  const fetchedPrice = useServerPrice(
    priceProp == null && assetId ? assetId : undefined,
    { basePrice, totalLicks, licksSold, expectationScore }
  );
  const price = priceProp ?? fetchedPrice;
  return <Text style={style}>{price.toFixed(2)} pts</Text>;
});
