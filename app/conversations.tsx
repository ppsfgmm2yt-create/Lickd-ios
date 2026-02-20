import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../theme';
import { getConversationsServer } from '../services/socialApi';

type Conv = { userId: string; username: string; profilePicture?: string; lastMessage?: string; lastAt?: string };

export default function ConversationsScreen() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conv[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await getConversationsServer();
    if (r.ok && r.conversations) {
      setConversations(r.conversations);
    } else {
      setConversations([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>Messages</Text>
      </View>
      {loading ? (
        <View style={s.loader}><ActivityIndicator size="large" color="#22c55e" /></View>
      ) : conversations.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>No conversations yet</Text>
          <Text style={s.emptySub}>Message friends from their profile or Top Owners on an album</Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.userId}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={s.row}
              onPress={() => router.push({ pathname: `/chat/${item.userId}`, params: { username: item.username } })}
              activeOpacity={0.8}
            >
              <View style={s.avatar}>
                <Text style={s.avatarText}>{(item.username?.[0] ?? '?').toUpperCase()}</Text>
              </View>
              <View style={s.info}>
                <Text style={s.name}>{item.username}</Text>
                {item.lastMessage && (
                  <Text style={s.preview} numberOfLines={1}>{item.lastMessage}</Text>
                )}
              </View>
            </TouchableOpacity>
          )}
          contentContainerStyle={s.list}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#333' },
  backBtn: { marginRight: spacing.md },
  backText: { color: colors.primary },
  title: { color: colors.text, ...typography.title },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  emptyText: { color: colors.text, ...typography.body, marginBottom: spacing.sm },
  emptySub: { color: colors.textMuted, ...typography.bodySmall, textAlign: 'center' },
  list: { padding: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.sm },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#333', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: colors.text, fontSize: 20, fontWeight: '700' },
  info: { marginLeft: spacing.md, flex: 1 },
  name: { color: colors.text, ...typography.body, fontWeight: '600' },
  preview: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.xs },
});
