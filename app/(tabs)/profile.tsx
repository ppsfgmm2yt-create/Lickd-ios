import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Linking, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../../theme';
import { useGame } from '../../store/GameContext';
import { PRIVACY_POLICY_URL, TERMS_OF_SERVICE_URL, VIRTUAL_CURRENCY_DISCLAIMER } from '../../constants/app';
import { updateMyDropHistoryVisibilityServer } from '../../services/socialApi';
import { levelFromXP } from '../../engine/xp';
import { getNextBoxHints } from '../../engine/boxEarn';
import { getBoxOdds, getBoxEV } from '../../engine/boxOdds';
import { OpenBoxModal } from '../../components/OpenBoxModal';

const BADGES = [
  { id: 'early_spotter', name: 'Early Spotter', emoji: '🔍' },
  { id: 'fade_god', name: 'Fade God', emoji: '📉' },
  { id: 'breakout_hunter', name: 'Breakout Hunter', emoji: '📈' },
  { id: 'box_master', name: 'Box Master', emoji: '🎁' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, inventory, openBox, isAuthenticated, signOut, refreshProfile } = useGame();
  const [boxModal, setBoxModal] = useState<{ visible: boolean; boxType: 'COMMON' | 'RARE'; loading: boolean; result: import('../../types/boxes').DropResult | null }>({
    visible: false,
    boxType: 'COMMON',
    loading: false,
    result: null,
  });

  const handleOpenBox = useCallback(async (boxType: 'COMMON' | 'RARE') => {
    setBoxModal({ visible: true, boxType, loading: true, result: null });
    const r = await openBox(boxType);
    setBoxModal((p) => ({ ...p, loading: false, result: r.drop ?? null }));
  }, [openBox]);

  const xp = user?.xp ?? 0;
  const level = levelFromXP(xp);
  const nextBoxHints = getNextBoxHints(user);
  const xpForNext = level * level * 100;
  const xpInLevel = xp - ((level - 1) ** 2) * 100;
  const xpNeeded = xpForNext - (level - 1) ** 2 * 100;
  const progress = Math.min(1, xpNeeded > 0 ? xpInLevel / xpNeeded : 1);

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <Text style={s.title}>Profile</Text>
      <View style={s.card}>
        <Text style={s.label}>Username</Text>
        <Text style={s.value}>{user?.username ?? '—'}</Text>
      </View>
      <View style={s.row}>
        <View style={[s.card, s.half]}>
          <Text style={s.label}>RP</Text>
          <Text style={s.value}>{(user?.rankingPoints ?? 0).toLocaleString()}</Text>
        </View>
        <View style={[s.card, s.half]}>
          <Text style={s.label}>Virtual Points</Text>
          <Text style={s.value}>{(user?.points ?? 0).toLocaleString()}</Text>
        </View>
      </View>
      <Text style={s.disclaimer}>{VIRTUAL_CURRENCY_DISCLAIMER}</Text>
      <View style={s.card}>
        <Text style={s.label}>Level {level}</Text>
        <View style={s.xpBar}>
          <View style={[s.xpFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={s.xpText}>{xp} XP</Text>
      </View>
      <View style={s.row}>
        <View style={[s.card, s.half]}>
          <Text style={s.label}>Daily Streak</Text>
          <Text style={s.value}>{(user?.dailyCallStreak ?? 0)} 🔥</Text>
        </View>
        <View style={[s.card, s.half]}>
          <Text style={s.label}>Correct Streak</Text>
          <Text style={s.value}>{(user?.correctCallStreak ?? 0)} 🧠</Text>
        </View>
      </View>
      <View style={s.toggleRow}>
        <Text style={s.toggleLabel}>Show my drop history to friends</Text>
        <Switch
          value={user?.showDropHistoryToFriends ?? true}
          onValueChange={async (v) => {
            const r = await updateMyDropHistoryVisibilityServer(v);
            if (r.ok) await refreshProfile?.();
          }}
          trackColor={{ false: '#333', true: colors.primary }}
          thumbColor="#fff"
        />
      </View>
      <TouchableOpacity style={s.linkCard} onPress={() => router.push('/trades')}>
        <Text style={s.linkText}>📬 Trade Requests</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkCard} onPress={() => router.push('/conversations')}>
        <Text style={s.linkText}>💬 Messages</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkCard} onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}>
        <Text style={s.linkText}>Privacy Policy</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkCard} onPress={() => Linking.openURL(TERMS_OF_SERVICE_URL).catch(() => {})}>
        <Text style={s.linkText}>Terms of Service</Text>
      </TouchableOpacity>
      {isAuthenticated && (
        <TouchableOpacity
          style={[s.linkCard, s.signOut]}
          onPress={async () => {
            await signOut();
            router.replace('/auth');
          }}
        >
          <Text style={s.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      )}
      <Text style={s.section}>Badges</Text>
      <View style={s.badgeGrid}>
        {BADGES.map((b) => (
          <View key={b.id} style={s.badge}>
            <Text style={s.badgeEmoji}>{b.emoji}</Text>
            <Text style={s.badgeName}>{b.name}</Text>
          </View>
        ))}
      </View>
      <Text style={s.section}>Boxes</Text>
      <View style={s.oddsHint}>
        <Text style={s.oddsText}>Common: {getBoxEV('COMMON')}</Text>
        <Text style={s.oddsText}>Rare: {getBoxEV('RARE')}</Text>
      </View>
      {(nextBoxHints.common || nextBoxHints.rare) && (
        <View style={s.hints}>
          {nextBoxHints.common && <Text style={s.hintText}>{nextBoxHints.common}</Text>}
          {nextBoxHints.rare && <Text style={s.hintText}>{nextBoxHints.rare}</Text>}
        </View>
      )}
      <View style={s.boxRow}>
        <TouchableOpacity style={s.box} onPress={() => inventory.commonBoxes > 0 && handleOpenBox('COMMON')} disabled={inventory.commonBoxes < 1} activeOpacity={0.8}>
          <Text style={s.boxEmoji}>📦</Text>
          <Text style={s.boxName}>Common Box</Text>
          <Text style={s.boxCount}>{inventory.commonBoxes}</Text>
          <Text style={s.boxEv}>{getBoxEV('COMMON')}</Text>
          {inventory.commonBoxes > 0 && <Text style={s.boxAction}>Open</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={s.box} onPress={() => inventory.rareBoxes > 0 && handleOpenBox('RARE')} disabled={inventory.rareBoxes < 1} activeOpacity={0.8}>
          <Text style={s.boxEmoji}>🎁</Text>
          <Text style={s.boxName}>Rare Box</Text>
          <Text style={s.boxCount}>{inventory.rareBoxes}</Text>
          <Text style={s.boxEv}>{getBoxEV('RARE')}</Text>
          {inventory.rareBoxes > 0 && <Text style={s.boxAction}>Open</Text>}
        </TouchableOpacity>
      </View>
      <OpenBoxModal
        visible={boxModal.visible}
        boxType={boxModal.boxType}
        result={boxModal.result}
        loading={boxModal.loading}
        onClose={() => setBoxModal((p) => ({ ...p, visible: false }))}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  title: { color: colors.text, ...typography.title, marginBottom: spacing.lg },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.md },
  half: { flex: 1, marginHorizontal: spacing.xs },
  row: { flexDirection: 'row', marginBottom: spacing.md },
  disclaimer: { color: colors.textDim, ...typography.caption, marginBottom: spacing.lg, fontStyle: 'italic' },
  label: { color: colors.textMuted, ...typography.bodySmall },
  value: { color: colors.text, ...typography.body, fontWeight: '600', marginTop: spacing.xs },
  xpBar: { height: 8, backgroundColor: '#333', borderRadius: radius.xs, marginTop: spacing.sm, overflow: 'hidden' },
  xpFill: { height: '100%', backgroundColor: colors.primary, borderRadius: radius.xs },
  xpText: { color: colors.textMuted, ...typography.caption, marginTop: spacing.xs },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.md },
  toggleLabel: { color: colors.text, ...typography.bodySmall, flex: 1 },
  linkCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.md },
  linkText: { color: colors.primary, fontWeight: '600' },
  signOut: { marginTop: spacing.lg },
  signOutText: { color: '#e57373', fontWeight: '600' },
  section: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.lg, marginBottom: spacing.md },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  badge: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, width: 100, alignItems: 'center' },
  badgeEmoji: { fontSize: 28, marginBottom: spacing.xs },
  badgeName: { color: colors.text, ...typography.caption, textAlign: 'center' },
  boxRow: { flexDirection: 'row', gap: spacing.md },
  box: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, alignItems: 'center' },
  boxEmoji: { fontSize: 32, marginBottom: spacing.xs },
  boxName: { color: colors.text, ...typography.bodySmall, fontWeight: '600' },
  boxCount: { color: colors.textMuted, ...typography.caption, marginTop: spacing.xs },
  oddsHint: { flexDirection: 'row', gap: spacing.lg, marginBottom: spacing.sm },
  oddsText: { color: colors.textMuted, ...typography.caption },
  boxEv: { color: colors.textDim, ...typography.caption, marginTop: spacing.xs },
  boxAction: { color: colors.primary, ...typography.caption, fontWeight: '600', marginTop: spacing.xs },
  hints: { marginBottom: spacing.md },
  hintText: { color: colors.textMuted, ...typography.caption, marginBottom: spacing.xs },
});
