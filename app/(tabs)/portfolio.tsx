import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../../theme';
import { useGame } from '../../store/GameContext';
import { AlbumCover } from '../../components/AlbumCover';
import { computePL, computeUnrealizedGain } from '../../engine/portfolio';

export default function PortfolioScreen() {
  const router = useRouter();
  const { user, assets, portfolioValue } = useGame();
  const positions = user?.positions ?? [];
  const pts = user?.points ?? 0;
  const history = user?.portfolioValueHistory ?? [];

  const pl = useMemo(() => computePL(history, portfolioValue), [history, portfolioValue]);

  const formatPL = (val: number) => {
    const sign = val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(0)} pts`;
  };

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <Text style={s.title}>Portfolio</Text>
      <View style={s.valueCard}>
        <Text style={s.valueLabel}>Total Value</Text>
        <Text style={s.value}>{portfolioValue.toLocaleString()} pts</Text>
        <View style={s.plRow}>
          <Text style={[s.plLabel, pl.daily >= 0 ? s.plUp : s.plDown]}>24h {formatPL(pl.daily)}</Text>
          <Text style={[s.plLabel, pl.weekly >= 0 ? s.plUp : s.plDown]}>7d {formatPL(pl.weekly)}</Text>
          <Text style={[s.plLabel, pl.lifetime >= 0 ? s.plUp : s.plDown]}>All {formatPL(pl.lifetime)}</Text>
        </View>
      </View>
      <View style={s.balanceCard}>
        <Text style={s.balanceLabel}>Cash</Text>
        <Text style={s.balance}>{pts.toLocaleString()} pts</Text>
      </View>
      <Text style={s.holdings}>Holdings</Text>
      {positions.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>No positions yet.</Text>
          <Text style={s.emptySub}>Search and add albums to build your portfolio.</Text>
          <TouchableOpacity style={s.searchBtn} onPress={() => router.push('/(tabs)/search')}>
            <Text style={s.searchBtnText}>Search Albums</Text>
          </TouchableOpacity>
        </View>
      ) : (
        positions.map((p) => {
          const a = assets.find((x) => x.id === p.albumId);
          const total = a?.totalLicks ?? 10000;
          const pct = total > 0 ? ((p.licks / total) * 100).toFixed(1) : '0';
          const price = a?.displayPrice ?? a?.basePrice ?? 1;
          const { gain, gainPct } = computeUnrealizedGain(p, price);
          return (
            <TouchableOpacity key={p.albumId} style={s.row} onPress={() => router.push('/asset/' + p.albumId)} activeOpacity={0.8}>
              <AlbumCover uri={a?.coverArtUrl ?? ''} size={48} style={s.thumb} />
              <View style={s.info}>
                <Text style={s.assetTitle}>{a?.title ?? 'Unknown'}</Text>
                <Text style={s.assetArtist}>{a?.artist ?? ''}</Text>
                <Text style={s.licks}>{p.licks} licks ({pct}%)</Text>
                {gain !== 0 && (
                  <Text style={[s.gain, gain >= 0 ? s.gainUp : s.gainDown]}>
                    {gain >= 0 ? '+' : ''}{gain.toFixed(0)} pts ({gain >= 0 ? '+' : ''}{gainPct.toFixed(1)}%)
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  title: { color: colors.text, ...typography.title, marginBottom: spacing.lg },
  valueCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.md },
  valueLabel: { color: colors.textMuted, ...typography.bodySmall },
  value: { color: colors.primary, fontSize: 28, fontWeight: '700', marginTop: spacing.xs },
  balanceCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.xxl },
  balanceLabel: { color: colors.textMuted, ...typography.bodySmall },
  balance: { color: colors.text, fontSize: 20, fontWeight: '600', marginTop: spacing.xs },
  holdings: { color: colors.text, ...typography.section, marginBottom: spacing.md },
  plRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md },
  plLabel: { ...typography.caption },
  plUp: { color: colors.primary },
  plDown: { color: colors.error },
  empty: { alignItems: 'center', paddingVertical: spacing.xxxl },
  emptyText: { color: colors.text, ...typography.body, marginBottom: spacing.xs },
  emptySub: { color: colors.textMuted, ...typography.bodySmall, marginBottom: spacing.lg },
  searchBtn: { backgroundColor: colors.primary, paddingVertical: spacing.md, paddingHorizontal: spacing.xl, borderRadius: radius.md },
  searchBtnText: { color: '#000', fontWeight: '700' },
  gain: { ...typography.caption, marginTop: spacing.xs },
  gainUp: { color: colors.primary },
  gainDown: { color: colors.error },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm },
  thumb: {},
  info: { marginLeft: spacing.md, flex: 1 },
  assetTitle: { color: colors.text, ...typography.body, fontWeight: '600' },
  assetArtist: { color: colors.textMuted, ...typography.bodySmall },
  licks: { color: colors.primary, ...typography.bodySmall, marginTop: spacing.xs },
});
