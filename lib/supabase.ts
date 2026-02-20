import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;
const url = extra.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = extra.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function hasSupabase(): boolean {
  return !!supabase;
}
