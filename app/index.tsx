import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useGame } from '../store/GameContext';
import { hasSupabase } from '../lib/supabase';

export default function Index() {
  const router = useRouter();
  const { user, isLoading } = useGame();

  useEffect(() => {
    if (isLoading) return;
    if (hasSupabase()) {
      router.replace(user ? '/(tabs)' : '/auth');
    } else {
      router.replace(user ? '/(tabs)' : '/onboarding');
    }
  }, [isLoading, user, router]);

  return <View style={s.screen} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0a0a0a' },
});
