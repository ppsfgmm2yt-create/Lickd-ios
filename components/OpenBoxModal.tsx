import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Animated, Dimensions } from 'react-native';
import { spacing, radius, typography, colors } from '../theme';
import type { DropResult } from '../types/boxes';

const { width } = Dimensions.get('window');

function dropLabel(d: DropResult): string {
  switch (d.kind) {
    case 'XP':
      return `+${d.amount} XP`;
    case 'RP_BOOST':
      return `RP Boost ${d.multiplier}x (${d.uses} uses)`;
    case 'FADE_SHIELD':
      return `Fade Shield (${d.uses} uses)`;
    case 'EARLY_MULTIPLIER':
      return `Early ${d.multiplier}x (${d.uses} use)`;
    case 'COSMETIC':
      return `Cosmetic: ${d.cosmeticId}`;
    case 'BADGE':
      return `Badge: ${d.badgeId}`;
    default:
      return 'Unknown';
  }
}

function dropEmoji(d: DropResult): string {
  switch (d.kind) {
    case 'XP':
      return '⭐';
    case 'RP_BOOST':
      return '📈';
    case 'FADE_SHIELD':
      return '🛡️';
    case 'EARLY_MULTIPLIER':
      return '⚡';
    case 'COSMETIC':
      return '✨';
    case 'BADGE':
      return '🏅';
    default:
      return '🎁';
  }
}

interface Props {
  visible: boolean;
  boxType: 'COMMON' | 'RARE';
  result: DropResult | null;
  loading: boolean;
  onClose: () => void;
}

export function OpenBoxModal({ visible, boxType, result, loading, onClose }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const [showResult, setShowResult] = useState(false);

  useEffect(() => {
    if (visible) {
      setShowResult(!!result && !loading);
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      if (!loading && result) {
        scale.setValue(0.3);
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 120, friction: 10 }).start();
      }
    }
  }, [visible, loading, result, fade, scale]);

  const boxName = boxType === 'RARE' ? 'Rare Box' : 'Common Box';
  const boxEmoji = boxType === 'RARE' ? '🎁' : '📦';

  return (
    <Modal transparent visible={visible} animationType="fade">
      <Animated.View style={[s.overlay, { opacity: fade }]}>
        <View style={s.card}>
          {loading ? (
            <Text style={s.loadingText}>Opening...</Text>
          ) : showResult && result ? (
            <Animated.View style={{ transform: [{ scale }] }}>
              <Text style={s.resultEmoji}>{dropEmoji(result)}</Text>
              <Text style={s.resultLabel}>You got</Text>
              <Text style={s.resultValue}>{dropLabel(result)}</Text>
            </Animated.View>
          ) : (
            <Text style={s.boxLabel}>{boxEmoji} {boxName}</Text>
          )}
          <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={s.closeText}>{showResult && result ? 'Nice!' : 'Close'}</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xxxl,
    alignItems: 'center',
    width: width - 48,
  },
  loadingText: {
    color: colors.textMuted,
    ...typography.body,
    marginBottom: spacing.xl,
  },
  boxLabel: {
    color: colors.text,
    ...typography.section,
    marginBottom: spacing.xl,
  },
  resultEmoji: {
    fontSize: 56,
    marginBottom: spacing.md,
  },
  resultLabel: {
    color: colors.textMuted,
    ...typography.bodySmall,
    marginBottom: spacing.xs,
  },
  resultValue: {
    color: colors.primary,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: spacing.xxl,
  },
  closeBtn: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xxxl,
    borderRadius: radius.md,
  },
  closeText: {
    color: '#000',
    ...typography.body,
    fontWeight: '700',
  },
});
