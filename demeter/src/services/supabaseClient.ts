import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

const CHUNK = 1800;

export function readSupabaseConfig() {
  const url = String(process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim();
  const key = String(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim();
  return { url, key, ready: Boolean(url && isPublishableKey(key)) };
}

export function isPublishableKey(key: string) {
  if (!key || key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  const role = jwtRole(key);
  return role === 'anon';
}

function jwtRole(key: string) {
  const payload = key.split('.')[1];
  if (!payload) return '';
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(globalThis.atob(normalized)) as { role?: string };
    return json.role || '';
  } catch {
    return '';
  }
}

const sessionStorage = {
  async getItem(key: string) {
    if (Platform.OS === 'web') return AsyncStorage.getItem(key);
    const count = Number((await SecureStore.getItemAsync(`${key}.n`)) || '0');
    if (!count) return SecureStore.getItemAsync(key);
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      parts.push((await SecureStore.getItemAsync(`${key}.${i}`)) || '');
    }
    return parts.join('');
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(key, value);
      return;
    }
    await clearNative(key);
    const chunks = Math.max(1, Math.ceil(value.length / CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(chunks));
    for (let i = 0; i < chunks; i += 1) {
      await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
  },
  async removeItem(key: string) {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(key);
      return;
    }
    await clearNative(key);
  },
};

async function clearNative(key: string) {
  const count = Number((await SecureStore.getItemAsync(`${key}.n`)) || '0');
  await SecureStore.deleteItemAsync(key);
  await SecureStore.deleteItemAsync(`${key}.n`);
  for (let i = 0; i < count; i += 1) {
    await SecureStore.deleteItemAsync(`${key}.${i}`);
  }
}

function createMercappClient(url: string, key: string) {
  return createClient(url, key, {
    db: { schema: 'mercapp' },
    auth: {
      storage: sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });
}

let client: ReturnType<typeof createMercappClient> | null = null;

export function getSupabase() {
  const { url, key, ready } = readSupabaseConfig();
  if (!ready) return null;
  if (!client) client = createMercappClient(url, key);
  return client;
}
