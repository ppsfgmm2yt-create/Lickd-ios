import * as SplashScreen from 'expo-splash-screen';
import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useGame } from '../../store/GameContext';
import { hasSupabase } from '../../lib/supabase';

export default function TabsLayout() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated } = useGame();

  useEffect(() => { SplashScreen.hideAsync(); }, []);

  useEffect(() => {
    if (isLoading) return;
    if (hasSupabase()) {
      // Only redirect if we're sure they're not logged in (no session)
      if (!isAuthenticated && !user) router.replace('/auth');
    } else {
      if (!user) router.replace('/onboarding');
    }
  }, [isLoading, user, isAuthenticated, router]);

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarStyle: { backgroundColor: '#0a0a0a', borderTopColor: '#222' }, tabBarActiveTintColor: '#22c55e', tabBarInactiveTintColor: '#666' }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: 'Home' }} />
      <Tabs.Screen name="search" options={{ title: 'Find friends', tabBarLabel: 'Find friends' }} />
      <Tabs.Screen name="portfolio" options={{ title: 'Portfolio', tabBarLabel: 'Portfolio' }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends', tabBarLabel: 'Friends' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarLabel: 'Profile' }} />
      <Tabs.Screen name="calls" options={{ href: null }} />
      <Tabs.Screen name="leaderboard" options={{ href: null }} />
    </Tabs>
  );
}
