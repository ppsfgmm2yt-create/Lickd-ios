import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useNotifications } from '../store/NotificationContext';
import { spacing, radius, typography, colors } from '../theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const { notifications, unreadCount, markAllRead, markRead } = useNotifications();

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>Notifications</Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={markAllRead} style={s.markAll}>
            <Text style={s.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {notifications.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyIcon}>🔔</Text>
            <Text style={s.emptyTitle}>No notifications yet</Text>
            <Text style={s.emptyBody}>Purchase licks, make calls, and open boxes to see activity here.</Text>
          </View>
        ) : (
          notifications.map((n) => (
            <TouchableOpacity
              key={n.id}
              style={[s.card, !n.read && s.cardUnread]}
              onPress={() => markRead(n.id)}
              activeOpacity={0.8}
            >
              <Text style={s.cardTitle}>{n.title}</Text>
              <Text style={s.cardBody}>{n.body}</Text>
              <Text style={s.cardTime}>{formatTime(n.at)}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString();
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: 56,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { padding: spacing.sm },
  backText: { color: colors.primary, ...typography.body },
  title: { color: colors.text, ...typography.title },
  markAll: { padding: spacing.sm },
  markAllText: { color: colors.primary, ...typography.caption },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  empty: { alignItems: 'center', paddingVertical: spacing.xxxl * 2 },
  emptyIcon: { fontSize: 48, marginBottom: spacing.lg },
  emptyTitle: { color: colors.text, ...typography.section, marginBottom: spacing.sm },
  emptyBody: { color: colors.textMuted, ...typography.bodySmall, textAlign: 'center', paddingHorizontal: spacing.xxl },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  cardUnread: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  cardTitle: { color: colors.text, ...typography.body, fontWeight: '600' },
  cardBody: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.xs },
  cardTime: { color: colors.textDim, ...typography.caption, marginTop: spacing.sm },
});
