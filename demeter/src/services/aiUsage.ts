import AsyncStorage from '@react-native-async-storage/async-storage';
import { AI_USAGE_LIMIT, aiUsageRecord, type AiUsageRecord } from '../domain/aiUsage';
import { getActiveTrip } from './store';

const KEY = 'demeter_ai_usage_v1';
let chain: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

async function read(): Promise<AiUsageRecord[]> {
  const raw = await AsyncStorage.getItem(KEY);
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter((r) => r && typeof r === 'object').slice(-AI_USAGE_LIMIT).map((r) => aiUsageRecord(r)) : [];
  } catch {
    return [];
  }
}

function write(next: () => Promise<void>) {
  chain = chain.then(next).then(() => listeners.forEach((l) => l())).catch(() => {});
  return chain;
}

export function aiUsageTrip() {
  try {
    return getActiveTrip()?.id ?? null;
  } catch {
    return null;
  }
}

/** Nunca lanza ni retrasa la llamada que registra. */
export function recordAiUsage(record: () => AiUsageRecord, secret: string) {
  try {
    const clean = aiUsageRecord(record(), secret);
    // ponytail: reescribe la lista completa en cada llamada; con más de unos cientos, pasar a agregados diarios.
    void write(async () => AsyncStorage.setItem(KEY, JSON.stringify([...(await read()), clean].slice(-AI_USAGE_LIMIT))));
  } catch {
    /* Medir es opcional. */
  }
}

export async function getAiUsage(): Promise<AiUsageRecord[]> {
  await chain;
  return read().catch(() => []);
}

export function clearAiUsage() {
  return write(() => AsyncStorage.removeItem(KEY));
}

export function subscribeAiUsage(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
