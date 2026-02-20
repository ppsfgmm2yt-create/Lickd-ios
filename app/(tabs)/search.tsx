import { useState, useCallback, useEffect } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { spacing, radius, typography, colors } from '../../theme';
import { searchUsersByUsernameServer, sendFriendRequestServer } from '../../services/socialApi';
import { hasSupabase } from '../../lib/supabase';

type UserHit = { id: string; username: string; rp: number; streak_daily: number };

function UserRow({
  item,
  onAdd,
  adding,
}: {
  item: UserHit;
  onAdd: (username: string) => void;
  adding: string | null;
}) {
  const isAdding = adding === item.username;
  return (
    <View style={s.row}>
      <View style={s.avatar}>
        <Text style={s.avatarText}>{(item.username[0] ?? '?').toUpperCase()}</Text>
      </View>
      <View style={s.text}>
        <Text style={s.name} numberOfLines={1}>{item.username}</Text>
        <Text style={s.meta}>{item.rp} RP · {item.streak_daily}🔥 streak</Text>
      </View>
      <TouchableOpacity
        style={[s.addBtn, isAdding && s.addBtnDisabled]}
        onPress={() => onAdd(item.username)}
        disabled={isAdding}
      >
        {isAdding ? (
          <ActivityIndicator size="small" color="#000" />
        ) : (
          <Text style={s.addBtnText}>Add friend</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<UserHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setUsers([]);
      setError(null);
      return;
    }
    if (!hasSupabase()) {
      setUsers([]);
      setError('Sign in with Supabase to find friends.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const r = await searchUsersByUsernameServer(trimmed);
      if (r.ok && r.users?.length) {
        setUsers(r.users);
      } else {
        setUsers([]);
        if (r.error && !r.ok) setError(r.error);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => run(query), 400);
    return () => clearTimeout(t);
  }, [query, run]);

  const handleAddFriend = useCallback(async (username: string) => {
    setAdding(username);
    try {
      const r = await sendFriendRequestServer(username);
      if (r.ok) {
        Alert.alert('Sent', 'Friend request sent to ' + username);
        setQuery('');
        setUsers((prev) => prev.filter((u) => u.username !== username));
      } else {
        Alert.alert('Error', r.error ?? 'Could not send request');
      }
    } finally {
      setAdding(null);
    }
  }, []);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TextInput
          style={s.input}
          placeholder="Search users by username..."
          placeholderTextColor="#666"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
      </View>
      {!hasSupabase() && (
        <View style={s.banner}>
          <Text style={s.bannerText}>Sign in with Supabase to find and add friends.</Text>
        </View>
      )}
      {error && <Text style={s.error}>{error}</Text>}
      {loading ? (
        <View style={s.loading}>
          <ActivityIndicator size="large" color="#22c55e" />
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <UserRow item={item} onAdd={handleAddFriend} adding={adding} />
          )}
          ListEmptyComponent={
            query.trim().length >= 2 && !loading ? (
              <Text style={s.empty}>No users found. Try a different username.</Text>
            ) : query.trim().length === 1 ? (
              <Text style={s.empty}>Type at least 2 characters to search.</Text>
            ) : null
          }
          contentContainerStyle={s.list}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { padding: spacing.lg, paddingTop: 56 },
  input: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.lg,
    color: colors.text,
    ...typography.body,
  },
  banner: {
    backgroundColor: '#1a2e1a',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
  },
  bannerText: { color: colors.primary, ...typography.bodySmall },
  error: { color: colors.error, padding: spacing.lg },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  text: { flex: 1, marginLeft: spacing.md },
  name: { color: colors.text, ...typography.body, fontWeight: '600' },
  meta: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.xs },
  addBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    minWidth: 100,
    alignItems: 'center',
  },
  addBtnDisabled: { opacity: 0.7 },
  addBtnText: { color: '#000', fontSize: 14, fontWeight: '600' },
  empty: { color: colors.textDim, textAlign: 'center', marginTop: spacing.xxl },
});
