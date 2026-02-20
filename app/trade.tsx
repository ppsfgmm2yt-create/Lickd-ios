import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../theme';
import { useGame } from '../store/GameContext';
import { createTradeRequestServer } from '../services/socialApi';

export default function TradeScreen() {
  const { toUserId, contextAlbumId } = useLocalSearchParams<{ toUserId: string; contextAlbumId?: string }>();
  const router = useRouter();
  const { user, assets } = useGame();
  const [offeredAlbumId, setOfferedAlbumId] = useState(contextAlbumId ?? '');
  const [offeredLicks, setOfferedLicks] = useState('');
  const [requestedAlbumId, setRequestedAlbumId] = useState('');
  const [requestedLicks, setRequestedLicks] = useState('');
  const [busy, setBusy] = useState(false);

  const myHoldings = (user?.positions ?? []).filter((p) => p.licks > 0).map((p) => ({ albumId: p.albumId, licks: p.licks }));
  const offeredAsset = assets.find((a) => a.id === offeredAlbumId);
  const requestedAsset = assets.find((a) => a.id === requestedAlbumId);

  const submit = async () => {
    if (!toUserId) return;
    const oL = parseInt(offeredLicks, 10);
    const rL = parseInt(requestedLicks, 10);
    if (isNaN(oL) || oL < 1 || isNaN(rL) || rL < 1) {
      Alert.alert('Error', 'Enter valid amounts');
      return;
    }
    if (!offeredAlbumId || !requestedAlbumId) {
      Alert.alert('Error', 'Select both albums');
      return;
    }
    setBusy(true);
    const r = await createTradeRequestServer(toUserId, offeredAlbumId, oL, requestedAlbumId, rL);
    setBusy(false);
    if (r.ok) {
      Alert.alert('Sent', 'Trade request sent. They can accept or decline.');
      router.back();
    } else {
      Alert.alert('Error', r.error ?? 'Failed');
    }
  };

  if (!toUserId) return null;

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>New Trade</Text>
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        <Text style={s.label}>You give</Text>
        <Text style={s.hint}>Album</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.picker}>
          {myHoldings.map((h) => {
            const a = assets.find((x) => x.id === h.albumId);
            return (
              <TouchableOpacity key={h.albumId} style={[s.albumChip, offeredAlbumId === h.albumId && s.albumChipActive]} onPress={() => setOfferedAlbumId(h.albumId)}>
                <Text style={s.albumChipText} numberOfLines={1}>{a?.title ?? h.albumId}</Text>
                <Text style={s.albumChipLicks}>{h.licks} licks</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <Text style={s.hint}>Licks</Text>
        <TextInput style={s.input} placeholder="0" placeholderTextColor="#666" value={offeredLicks} onChangeText={setOfferedLicks} keyboardType="number-pad" />

        <Text style={[s.label, s.labelTop]}>You want</Text>
        <Text style={s.hint}>Album (paste ID or pick)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.picker}>
          {assets.slice(0, 20).map((a) => (
            <TouchableOpacity key={a.id} style={[s.albumChip, requestedAlbumId === a.id && s.albumChipActive]} onPress={() => setRequestedAlbumId(a.id)}>
              <Text style={s.albumChipText} numberOfLines={1}>{a.title}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <Text style={s.hint}>Licks</Text>
        <TextInput style={s.input} placeholder="0" placeholderTextColor="#666" value={requestedLicks} onChangeText={setRequestedLicks} keyboardType="number-pad" />

        {offeredAsset && requestedAsset && offeredLicks && requestedLicks && (
          <View style={s.summary}>
            <Text style={s.summaryText}>You give: {offeredLicks} licks of {offeredAsset.title}</Text>
            <Text style={s.summaryText}>You receive: {requestedLicks} licks of {requestedAsset.title}</Text>
          </View>
        )}

        <TouchableOpacity style={s.submit} onPress={submit} disabled={busy}>
          <Text style={s.submitText}>{busy ? '…' : 'Send Trade Request'}</Text>
        </TouchableOpacity>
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
  scroll: { flex: 1 },
  content: { padding: spacing.xl },
  label: { color: colors.text, ...typography.body, fontWeight: '600', marginBottom: spacing.sm },
  labelTop: { marginTop: spacing.xl },
  hint: { color: colors.textMuted, ...typography.caption, marginBottom: spacing.xs },
  picker: { marginBottom: spacing.md },
  albumChip: { padding: spacing.md, backgroundColor: colors.card, borderRadius: radius.md, marginRight: spacing.sm, minWidth: 120 },
  albumChipActive: { borderWidth: 2, borderColor: colors.primary },
  albumChipText: { color: colors.text, ...typography.caption },
  albumChipLicks: { color: colors.textMuted, fontSize: 11 },
  input: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, color: colors.text, marginBottom: spacing.md },
  summary: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginTop: spacing.lg },
  summaryText: { color: colors.text, marginBottom: spacing.xs },
  submit: { marginTop: spacing.xl, padding: spacing.lg, backgroundColor: colors.primary, borderRadius: radius.md, alignItems: 'center' },
  submitText: { color: '#000', fontWeight: '700' },
});
