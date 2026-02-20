import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, typography, colors } from '../theme';
import { signIn, signUp } from '../services/authApi';
import { hasSupabase } from '../lib/supabase';
import { useGame } from '../store/GameContext';

export default function AuthScreen() {
  const router = useRouter();
  const { refreshProfile } = useGame();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  if (!hasSupabase()) {
    return (
      <View style={s.container}>
        <Text style={s.error}>Supabase not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.</Text>
        <TouchableOpacity style={s.btn} onPress={() => router.back()}>
          <Text style={s.btnText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSubmit = async () => {
    const e = email.trim().toLowerCase();
    const p = password;
    const u = username.trim();
    if (!e || !p) {
      Alert.alert('Error', 'Enter email and password');
      return;
    }
    if (mode === 'signup') {
      if (u.length < 2) {
        Alert.alert('Error', 'Username must be at least 2 characters');
        return;
      }
      if (!ageConfirmed) {
        Alert.alert('Age requirement', 'You must be 13 years or older to use this app.');
        return;
      }
    }
    if (p.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      const r = mode === 'signup'
        ? await signUp(e, p, u || e.split('@')[0])
        : await signIn(e, p);
      if (r.ok) {
        if (r.error && r.error.includes('Check your email')) {
          Alert.alert('Check your email', r.error);
        }
        const hydrated = await refreshProfile();
        if (hydrated) {
          router.replace('/(tabs)');
        } else {
          Alert.alert('Error', 'Signed in but could not load profile. Try again.');
        }
      } else {
        Alert.alert('Error', r.error ?? 'Failed');
      }
    } catch (err) {
      Alert.alert('Error', (err as Error)?.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.container}>
      <View style={s.content}>
        <Text style={s.title}>MusicInvestor</Text>
        <Text style={s.subtitle}>{mode === 'signin' ? 'Sign in to your account' : 'Create an account'}</Text>

        {mode === 'signup' && (
          <>
          <TextInput
            style={s.input}
            placeholder="Username"
            placeholderTextColor="#666"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />
          <View style={s.ageRow}>
            <Switch value={ageConfirmed} onValueChange={setAgeConfirmed} trackColor={{ false: '#333', true: colors.primary }} thumbColor="#fff" disabled={loading} />
            <Text style={s.ageText}>I am 13 years or older</Text>
          </View>
          </>
        )}
        <TextInput
          style={s.input}
          placeholder="Email"
          placeholderTextColor="#666"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />
        <TextInput
          style={s.input}
          placeholder="Password (min 6)"
          placeholderTextColor="#666"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          editable={!loading}
        />

        <TouchableOpacity style={s.btn} onPress={handleSubmit} disabled={loading}>
          {loading ? <ActivityIndicator color="#000" /> : <Text style={s.btnText}>{mode === 'signin' ? 'Sign In' : 'Sign Up'}</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={s.switch} onPress={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setPassword(''); }} disabled={loading}>
          <Text style={s.switchText}>
            {mode === 'signin' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl },
  content: { gap: spacing.md },
  title: { color: colors.text, ...typography.title, fontSize: 28, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { color: colors.textMuted, ...typography.body, textAlign: 'center', marginBottom: spacing.lg },
  input: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, color: colors.text, ...typography.body },
  btn: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.lg, alignItems: 'center', marginTop: spacing.sm },
  btnText: { color: '#000', fontWeight: '700', fontSize: 16 },
  switch: { marginTop: spacing.lg, alignItems: 'center' },
  switchText: { color: colors.primary },
  error: { color: colors.error, textAlign: 'center', marginBottom: spacing.lg },
  ageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ageText: { color: colors.textMuted, ...typography.bodySmall },
});
