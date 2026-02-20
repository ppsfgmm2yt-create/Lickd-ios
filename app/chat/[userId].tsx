import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Image, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../../theme';
import { getMessagesServer, sendMessageServer } from '../../services/socialApi';

export default function ChatScreen() {
  const { userId, username } = useLocalSearchParams<{ userId: string; username?: string }>();
  const router = useRouter();
  const [messages, setMessages] = useState<Array<{ id: string; senderId: string; text: string; createdAt: string }>>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const r = await getMessagesServer(userId);
    if (r.ok && r.messages) setMessages(r.messages.reverse());
  }, [userId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const lastSendRef = useRef(0);
  const send = async () => {
    const t = input.trim();
    if (!t || !userId) return;
    const now = Date.now();
    if (now - lastSendRef.current < 1000) return;
    lastSendRef.current = now;
    setSending(true);
    const r = await sendMessageServer(userId, t);
    setSending(false);
    if (r.ok) {
      setInput('');
      load();
    } else {
      Alert.alert('Error', r.error ?? 'Could not send message');
    }
  };

  if (!userId) return null;

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Image source={{ uri: `https://placehold.co/36x36/333/666?text=${(username ?? '?')[0]}` }} style={s.avatar} />
        <Text style={s.title}>{username ?? 'Chat'}</Text>
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {messages.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyText}>No messages yet. Say hello!</Text>
          </View>
        ) : (
        messages.map((m) => (
          <View key={m.id} style={s.bubble}>
            <Text style={s.bubbleText}>{m.text}</Text>
            <Text style={s.bubbleTime}>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
        ))
        )}
      </ScrollView>
      <View style={s.inputRow}>
        <TextInput
          style={s.input}
          placeholder="Message..."
          placeholderTextColor="#666"
          value={input}
          onChangeText={setInput}
          maxLength={2000}
          editable={!sending}
        />
        <TouchableOpacity style={s.sendBtn} onPress={send} disabled={!input.trim() || sending}>
          <Text style={s.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#333' },
  backBtn: { marginRight: spacing.md },
  backText: { color: colors.primary },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#333' },
  title: { color: colors.text, ...typography.body, fontWeight: '600' },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  bubble: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm, maxWidth: '85%', alignSelf: 'flex-start' },
  bubbleText: { color: colors.text },
  bubbleTime: { color: colors.textDim, fontSize: 11, marginTop: spacing.xs },
  inputRow: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, color: colors.text },
  sendBtn: { padding: spacing.md, backgroundColor: colors.primary, borderRadius: radius.md },
  sendText: { color: '#000', fontWeight: '600' },
  empty: { paddingVertical: spacing.xxl, alignItems: 'center' },
  emptyText: { color: colors.textMuted, ...typography.bodySmall },
});
