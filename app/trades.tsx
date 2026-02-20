import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../theme';
import { useGame } from '../store/GameContext';
import { listTradeRequestsServer, acceptTradeRequestServer, declineTradeRequestServer, type TradeRequestItem } from '../services/socialApi';

export default function TradesScreen() {
  const router = useRouter();
  const { assets } = useGame();
  const [trades, setTrades] = useState<TradeRequestItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'incoming' | 'outgoing'>('incoming');

  const load = async () => {
    const r = await listTradeRequestsServer(filter);
    if (r.ok && r.trades) setTrades(r.trades);
  };

  useEffect(() => {
    load();
  }, [filter]);

  const assetTitle = (id: string) => assets.find((a) => a.id === id)?.title ?? id;
  const handleAccept = async (t: TradeRequestItem) => {
    const r = await acceptTradeRequestServer(t.id);
    if (r.ok) {
      Alert.alert('Accepted', 'Trade completed!');
      load();
    } else Alert.alert('Error', r.error);
  };
  const handleDecline = async (t: TradeRequestItem) => {
    await declineTradeRequestServer(t.id);
    load();
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>Trade Requests</Text>
      </View>
      <View style={s.tabs}>
        {(['incoming', 'outgoing', 'all'] as const).map((f) => (
          <TouchableOpacity key={f} style={[s.tab, filter === f && s.tabActive]} onPress={() => setFilter(f)}>
            <Text style={[s.tabText, filter === f && s.tabTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {trades.length === 0 ? (
          <Text style={s.empty}>No trades</Text>
        ) : (
          trades.map((t) => (
            <View key={t.id} style={s.card}>
              <Text style={s.cardFrom}>{t.fromUsername} → You</Text>
              <Text style={s.cardOffer}>Offers: {t.offeredLicks} of {assetTitle(t.offeredAlbumId)}</Text>
              <Text style={s.cardRequest}>Wants: {t.requestedLicks} of {assetTitle(t.requestedAlbumId)}</Text>
              <Text style={s.cardStatus}>{t.status}</Text>
              {t.status === 'PENDING' && filter === 'incoming' && (
                <View style={s.cardBtns}>
                  <TouchableOpacity style={[s.cardBtn, s.accept]} onPress={() => handleAccept(t)}>
                    <Text style={s.cardBtnText}>Accept</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.cardBtn, s.decline]} onPress={() => handleDecline(t)}>
                    <Text style={s.cardBtnText}>Decline</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#333' },
  backBtn: { marginRight: spacing.md },
  backText: { color: colors.primary },
  title: { color: colors.text, ...typography.section },
  tabs: { flexDirection: 'row', padding: spacing.md, gap: spacing.sm },
  tab: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.sm },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.textMuted },
  tabTextActive: { color: '#000', fontWeight: '600' },
  scroll: { flex: 1 },
  content: { padding: spacing.lg },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.xxl },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.md },
  cardFrom: { color: colors.text, fontWeight: '600' },
  cardOffer: { color: colors.textMuted, marginTop: spacing.xs },
  cardRequest: { color: colors.textMuted, marginTop: spacing.xs },
  cardStatus: { color: colors.textDim, fontSize: 12, marginTop: spacing.sm },
  cardBtns: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  cardBtn: { flex: 1, padding: spacing.md, borderRadius: radius.md, alignItems: 'center' },
  accept: { backgroundColor: colors.primary },
  decline: { backgroundColor: '#333' },
  cardBtnText: { color: colors.text, fontWeight: '600' },
});
