import { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../../theme';
import { useGame } from '../../store/GameContext';
import { hasSupabase } from '../../lib/supabase';
import {
  sendFriendRequestServer,
  listFriendsServer,
  listFriendRequestsServer,
  acceptFriendRequestServer,
  declineFriendRequestServer,
  removeFriendServer,
  type FriendEntry,
} from '../../services/socialApi';

type FriendWithId = FriendEntry & { userId: string };
type RequestWithId = FriendEntry & { userId: string; direction: string };

function FriendRow({
  item,
  isMe,
  onMessage,
  onTrade,
  onRemove,
}: {
  item: FriendWithId;
  isMe: boolean;
  onMessage: (id: string, username: string) => void;
  onTrade: (id: string) => void;
  onRemove: (id: string, username: string) => void;
}) {
  return (
    <View style={s.row}>
      <View style={s.avatar}><Text style={s.avatarText}>{(item.username[0] ?? '?').toUpperCase()}</Text></View>
      <View style={s.info}>
        <Text style={s.name}>{item.username}{isMe ? ' (You)' : ''}</Text>
        <Text style={s.meta}>{item.rp} RP · {item.streak}🔥 streak</Text>
      </View>
      {!isMe && (
        <View style={s.actions}>
          <TouchableOpacity style={s.actionBtn} onPress={() => onMessage(item.userId, item.username)}>
            <Text style={s.actionText}>Msg</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.actionBtn} onPress={() => onTrade(item.userId)}>
            <Text style={s.actionText}>Trade</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.actionBtn, s.removeBtn]} onPress={() => onRemove(item.userId, item.username)}>
            <Text style={s.removeText}>Remove</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function RequestRow({
  item,
  direction,
  onAccept,
  onDecline,
}: {
  item: RequestWithId;
  direction: 'incoming' | 'outgoing';
  onAccept: (userId: string) => void;
  onDecline: (userId: string) => void;
}) {
  return (
    <View style={s.row}>
      <View style={s.avatar}><Text style={s.avatarText}>{(item.username[0] ?? '?').toUpperCase()}</Text></View>
      <View style={s.info}>
        <Text style={s.name}>{item.username}</Text>
        <Text style={s.meta}>{item.rp} RP · {item.streak}🔥 streak · {direction === 'incoming' ? 'wants to add you' : 'pending'}</Text>
      </View>
      {direction === 'incoming' && (
        <View style={s.actions}>
          <TouchableOpacity style={[s.actionBtn, s.acceptBtn]} onPress={() => onAccept(item.userId)}>
            <Text style={s.acceptBtnText}>Accept</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.actionBtn, s.declineBtn]} onPress={() => onDecline(item.userId)}>
            <Text style={s.actionText}>Decline</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

export default function FriendsScreen() {
  const router = useRouter();
  const { user } = useGame();
  const [username, setUsername] = useState('');
  const [friends, setFriends] = useState<FriendWithId[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<RequestWithId[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<RequestWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!hasSupabase()) return;
    setLoading(true);
    try {
      const [fr, inc, out] = await Promise.all([
        listFriendsServer(),
        listFriendRequestsServer('incoming'),
        listFriendRequestsServer('outgoing'),
      ]);
      if (fr.ok && fr.friends) {
        setFriends(fr.friends.map((f) => ({ ...f, userId: f.userId })));
      } else {
        setFriends([]);
      }
      if (inc.ok && inc.requests) {
        setIncomingRequests(inc.requests.map((r) => ({ ...r, userId: r.userId, direction: 'incoming' })));
      } else {
        setIncomingRequests([]);
      }
      if (out.ok && out.requests) {
        setOutgoingRequests(out.requests.map((r) => ({ ...r, userId: r.userId, direction: 'outgoing' })));
      } else {
        setOutgoingRequests([]);
      }
    } catch {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addFriend = useCallback(async () => {
    const u = username.trim();
    if (!u) return;
    setAdding(true);
    try {
      const r = await sendFriendRequestServer(u);
      if (r.ok) {
        setUsername('');
        Alert.alert('Sent', 'Friend request sent.');
        load();
      } else {
        Alert.alert('Error', r.error ?? 'Could not send request');
      }
    } finally {
      setAdding(false);
    }
  }, [username, load]);

  const handleAccept = useCallback(async (userId: string) => {
    const r = await acceptFriendRequestServer(userId);
    if (r.ok) load();
    else Alert.alert('Error', r.error);
  }, [load]);

  const handleDecline = useCallback(async (userId: string) => {
    await declineFriendRequestServer(userId);
    load();
  }, [load]);

  const handleRemove = useCallback((friendId: string, username: string) => {
    Alert.alert('Remove friend', `Remove ${username} from your friends?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await removeFriendServer(friendId);
          load();
        },
      },
    ]);
  }, [load]);

  const handleMessage = useCallback((userId: string, u: string) => {
    router.push({ pathname: `/chat/${userId}`, params: { username: u } });
  }, [router]);

  const handleTrade = useCallback((userId: string) => {
    router.push({ pathname: '/trade', params: { toUserId: userId } });
  }, [router]);

  const meRow: FriendWithId | null = user
    ? {
        userId: '',
        username: user.username ?? 'You',
        rp: user.rankingPoints ?? 0,
        streak: user.dailyCallStreak ?? 0,
      }
    : null;

  const leaderboard = useMemo(() => {
    const list = friends.map((f) => ({ ...f, userId: f.userId }));
    if (meRow) list.push(meRow);
    return list.sort((a, b) => b.rp - a.rp);
  }, [friends, meRow]);

  return (
    <View style={s.container}>
      <Text style={s.title}>Friends</Text>
      {hasSupabase() ? (
        <>
          <View style={s.addRow}>
            <TextInput
              style={s.input}
              placeholder="Add friend by username"
              placeholderTextColor="#666"
              value={username}
              onChangeText={setUsername}
              onSubmitEditing={addFriend}
              editable={!adding}
            />
            <TouchableOpacity style={s.addBtn} onPress={addFriend} disabled={adding || !username.trim()}>
              <Text style={s.addBtnText}>{adding ? '…' : 'Add'}</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={s.loader}><ActivityIndicator size="large" color="#22c55e" /></View>
          ) : (
            <ScrollView style={s.scroll} contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false}>
              {incomingRequests.length > 0 && (
                <>
                  <Text style={s.section}>Requests</Text>
                  {incomingRequests.map((r) => (
                    <RequestRow
                      key={r.userId}
                      item={r}
                      direction="incoming"
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                    />
                  ))}
                </>
              )}
              {outgoingRequests.length > 0 && (
                <>
                  <Text style={s.section}>Pending</Text>
                  {outgoingRequests.map((r) => (
                    <RequestRow key={r.userId} item={r} direction="outgoing" onAccept={() => {}} onDecline={() => {}} />
                  ))}
                </>
              )}
              <Text style={s.section}>Leaderboard</Text>
              {leaderboard.map((item: FriendWithId) => (
                <FriendRow
                  key={item.userId || 'me'}
                  item={item}
                  isMe={!item.userId}
                  onMessage={handleMessage}
                  onTrade={handleTrade}
                  onRemove={handleRemove}
                />
              ))}
            </ScrollView>
          )}
        </>
      ) : (
        <View style={s.banner}>
          <Text style={s.bannerText}>Sign in with Supabase to sync friends and leaderboard.</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: spacing.xl },
  title: { color: colors.text, ...typography.title, marginBottom: spacing.lg },
  addRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, color: colors.text, ...typography.body },
  addBtn: { backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: spacing.xl, justifyContent: 'center' },
  addBtnText: { color: '#000', fontWeight: '700' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1 },
  listContent: { paddingBottom: spacing.xxxl },
  section: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.lg, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.sm },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#333', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  info: { marginLeft: spacing.md, flex: 1 },
  name: { color: colors.text, ...typography.body, fontWeight: '600' },
  meta: { color: colors.textMuted, ...typography.bodySmall, marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.xs },
  actionBtn: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, backgroundColor: '#333', borderRadius: radius.sm },
  actionText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  acceptBtn: { backgroundColor: colors.primary },
  acceptBtnText: { color: '#000', fontSize: 12, fontWeight: '600' },
  declineBtn: { backgroundColor: '#555' },
  removeBtn: { backgroundColor: 'transparent' },
  removeText: { color: colors.error, fontSize: 12 },
  banner: { backgroundColor: '#1a2e1a', padding: spacing.lg, borderRadius: radius.md },
  bannerText: { color: colors.primary, ...typography.bodySmall },
});
