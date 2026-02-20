/**
 * Simplified market depth: available supply, volume, last price.
 * Buy "listings" = remaining licks; Sell = user's holdings as sell capacity.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, radius, typography, colors } from '../theme';

type Props = {
  lastPrice: number;
  availableToBuy: number;
  totalSupply: number;
  volume24h: number;
  youCanSell: number;
};

export function MarketDepth({ lastPrice, availableToBuy, totalSupply, volume24h, youCanSell }: Props) {
  const soldPct = totalSupply > 0 ? ((totalSupply - availableToBuy) / totalSupply) * 100 : 0;

  return (
    <View style={s.container}>
      <Text style={s.section}>Market</Text>
      <View style={s.grid}>
        <View style={s.item}>
          <Text style={s.label}>Last price</Text>
          <Text style={s.value}>{lastPrice.toFixed(2)} pts</Text>
        </View>
        <View style={s.item}>
          <Text style={s.label}>24h volume</Text>
          <Text style={s.value}>{volume24h.toLocaleString()} licks</Text>
        </View>
        <View style={s.item}>
          <Text style={s.label}>Available</Text>
          <Text style={s.value}>{availableToBuy.toLocaleString()}</Text>
        </View>
        <View style={s.item}>
          <Text style={s.label}>Supply</Text>
          <Text style={s.value}>{totalSupply.toLocaleString()}</Text>
        </View>
      </View>
      <View style={s.depthBar}>
        <View style={[s.depthFill, { width: `${soldPct}%` }]} />
      </View>
      <Text style={s.depthLabel}>{soldPct.toFixed(0)}% sold</Text>
      {youCanSell > 0 && (
        <Text style={s.sellHint}>You can sell up to {youCanSell} licks</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { width: '100%', marginTop: spacing.lg },
  section: { color: colors.textMuted, ...typography.bodySmall, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  item: { flex: 1, minWidth: 80 },
  label: { color: colors.textMuted, ...typography.caption },
  value: { color: colors.text, ...typography.body, fontWeight: '600', marginTop: spacing.xs },
  depthBar: { height: 6, backgroundColor: colors.border, borderRadius: 3, marginTop: spacing.md, overflow: 'hidden' },
  depthFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 3 },
  depthLabel: { color: colors.textMuted, ...typography.caption, marginTop: spacing.xs },
  sellHint: { color: colors.primary, ...typography.caption, marginTop: spacing.sm },
});
