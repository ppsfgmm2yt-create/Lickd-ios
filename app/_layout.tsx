import 'react-native-url-polyfill/auto';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationProvider } from '../store/NotificationContext';
import { GameProvider } from '../store/GameContext';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

export default function RootLayout() {
  return (
    <SafeAreaProvider>
    <QueryClientProvider client={queryClient}>
    <NotificationProvider>
    <GameProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: '#0a0a0a' } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
        <Stack.Screen name="trades" />
        <Stack.Screen name="trade" />
        <Stack.Screen name="conversations" />
        <Stack.Screen name="chat/[userId]" />
        <Stack.Screen name="asset/[id]" />
        <Stack.Screen name="artist/[id]" />
      </Stack>
    </GameProvider>
    </NotificationProvider>
    </QueryClientProvider>
    </SafeAreaProvider>
  );
}
