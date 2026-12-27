import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import {
  EXPIRY_PREFIX,
  addDays,
  expiryReminders,
  localDate,
  morningAt,
  userTimeZone,
  type ExpiryReminder,
} from '../domain/expiry';
import { uiCopy } from '../shared/uiCopy';
import { getPlanning, getState, initStore, subscribe, updatePlanning } from './store';

const c = uiCopy.expiry;
const LEDGER = 'demeter_expiry_reminders_v1';
const CHANNEL = 'mercapp-expiry';
// ponytail: iOS limita las notificaciones pendientes a 64; se programan las 60 más próximas y se renuevan al abrir o sincronizar.
const LIMIT = 60;

export type ExpiryNotificationAdapter = {
  kind: 'native' | 'web';
  supported(): boolean;
  permission(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  scheduled(): Promise<string[]>;
  schedule(reminder: ExpiryReminder): Promise<void>;
  cancel(id: string): Promise<void>;
  presented(): Promise<string[]>;
  dismiss(id: string): Promise<void>;
};

export type ExpiryReminderStatus = 'off' | 'active' | 'denied' | 'unsupported' | 'error';

let status: ExpiryReminderStatus = 'off';
const statusListeners = new Set<() => void>();

function setStatus(next: ExpiryReminderStatus) {
  if (status === next) return;
  status = next;
  for (const fn of statusListeners) fn();
}

export function getExpiryReminderStatus() {
  return status;
}

export function subscribeExpiryReminderStatus(fn: () => void) {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

const nativeAdapter: ExpiryNotificationAdapter = {
  kind: 'native',
  supported: () => Platform.OS === 'ios' || Platform.OS === 'android',
  async permission() {
    const N = await import('expo-notifications');
    const p = await N.getPermissionsAsync();
    if (Platform.OS === 'android') {
      const channel = await N.getNotificationChannelAsync(CHANNEL);
      if (channel?.importance === N.AndroidImportance.NONE) return false;
    }
    return nativeAllowed(N, p);
  },
  async requestPermission() {
    const N = await import('expo-notifications');
    if (Platform.OS === 'android') await ensureChannel(N);
    const current = await N.getPermissionsAsync();
    if (nativeAllowed(N, current)) return this.permission();
    if (current.canAskAgain === false) return false;
    const p = await N.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    return nativeAllowed(N, p) && (await this.permission());
  },
  async scheduled() {
    const N = await import('expo-notifications');
    return (await N.getAllScheduledNotificationsAsync())
      .map((n) => n.identifier)
      .filter((id) => id.startsWith(EXPIRY_PREFIX));
  },
  async schedule(reminder) {
    const N = await import('expo-notifications');
    if (!handlerSet) {
      N.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      handlerSet = true;
    }
    if (Platform.OS === 'android') await ensureChannel(N);
    await N.scheduleNotificationAsync({
      identifier: reminder.id,
      content: {
        title: reminder.title,
        body: reminder.body,
        data: { expiryKey: reminder.key },
      },
      trigger: {
        type: N.SchedulableTriggerInputTypes.DATE,
        date: new Date(reminder.at),
        channelId: CHANNEL,
      },
    });
  },
  async cancel(id) {
    const N = await import('expo-notifications');
    await N.cancelScheduledNotificationAsync(id);
  },
  async presented() {
    const N = await import('expo-notifications');
    return (await N.getPresentedNotificationsAsync())
      .map((n) => n.request.identifier)
      .filter((id) => id.startsWith(EXPIRY_PREFIX));
  },
  async dismiss(id) {
    const N = await import('expo-notifications');
    await N.dismissNotificationAsync(id);
  },
};

let handlerSet = false;
type NotificationsModule = typeof import('expo-notifications');

function nativeAllowed(
  N: NotificationsModule,
  p: Awaited<ReturnType<NotificationsModule['getPermissionsAsync']>>,
) {
  if (Platform.OS === 'ios' && p.ios) {
    return [
      N.IosAuthorizationStatus.AUTHORIZED,
      N.IosAuthorizationStatus.PROVISIONAL,
      N.IosAuthorizationStatus.EPHEMERAL,
    ].includes(p.ios.status);
  }
  return p.granted || p.status === 'granted';
}

async function ensureChannel(N: NotificationsModule) {
  await N.setNotificationChannelAsync(CHANNEL, {
    name: c.channel,
    importance: N.AndroidImportance.DEFAULT,
  });
}

const webShown = new Map<string, Notification>();

export function browserNotificationsSupported() {
  try {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext !== false &&
      'Notification' in window &&
      typeof window.Notification === 'function'
    );
  } catch {
    return false;
  }
}

async function webRegistration() {
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      return await navigator.serviceWorker.getRegistration();
    }
  } catch {
    // El navegador puede bloquear service workers.
  }
  return undefined;
}

const webAdapter: ExpiryNotificationAdapter = {
  kind: 'web',
  supported: browserNotificationsSupported,
  async permission() {
    return browserNotificationsSupported() && window.Notification.permission === 'granted';
  },
  requestPermission() {
    if (!browserNotificationsSupported()) return Promise.resolve(false);
    if (window.Notification.permission !== 'default') {
      return Promise.resolve(window.Notification.permission === 'granted');
    }
    return new Promise<boolean>((resolve, reject) => {
      try {
        const result = window.Notification.requestPermission((p) => resolve(p === 'granted'));
        if (result && typeof result.then === 'function') {
          result.then((p) => resolve(p === 'granted'), reject);
        }
      } catch (e) {
        reject(e);
      }
    });
  },
  async scheduled() {
    return [];
  },
  async schedule(reminder) {
    const options = { body: reminder.body, tag: reminder.id };
    try {
      webShown.set(reminder.id, new window.Notification(reminder.title, options));
    } catch (e) {
      const reg = await webRegistration();
      if (!reg) throw e;
      await reg.showNotification(reminder.title, options);
    }
  },
  async cancel() {},
  async presented() {
    const ids = new Set(webShown.keys());
    const reg = await webRegistration();
    if (reg) {
      for (const n of await reg.getNotifications()) {
        if (n.tag.startsWith(EXPIRY_PREFIX)) ids.add(n.tag);
      }
    }
    return [...ids];
  },
  async dismiss(id) {
    webShown.get(id)?.close();
    webShown.delete(id);
    const reg = await webRegistration();
    if (reg) {
      for (const n of await reg.getNotifications()) {
        if (n.tag === id) n.close();
      }
    }
  },
};

let adapterOverride: ExpiryNotificationAdapter | null = null;
let clock: () => Date = () => new Date();
let zoneOverride: string | undefined;

/** Permite comprobar la sincronización con un adaptador simulado. */
export function setExpiryReminderTestEnvironment(
  adapter: ExpiryNotificationAdapter | null,
  now?: () => Date,
  timeZone?: string,
) {
  adapterOverride = adapter;
  clock = now || (() => new Date());
  zoneOverride = timeZone;
}

function getAdapter() {
  return adapterOverride || (Platform.OS === 'web' ? webAdapter : nativeAdapter);
}

function fallbackTime(expiryDate: string, now: Date, timeZone: string): number | null {
  const today = localDate(now, timeZone);
  if (today > expiryDate) return null;
  const todayMorning = morningAt(today, timeZone);
  if (todayMorning > now.getTime()) return todayMorning;
  const tomorrow = addDays(today, 1);
  return tomorrow <= expiryDate ? morningAt(tomorrow, timeZone) : null;
}

async function readLedger(): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(LEDGER);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

async function reconcile(): Promise<ExpiryReminderStatus> {
  await initStore();
  const adapter = getAdapter();
  const settings = getPlanning().reminders;
  const now = clock();
  const timeZone = zoneOverride || userTimeZone();
  const trips = getState().trips;
  const all = expiryReminders(trips, settings, timeZone);
  const dates = new Map<string, string>();
  for (const trip of trips) {
    if (!trip || !Array.isArray(trip.items)) continue;
    for (const item of trip.items) {
      if (!item || !Array.isArray(item.expiryBatches)) continue;
      for (const b of item.expiryBatches) {
        if (b) dates.set(JSON.stringify([trip.id, item.id, b.id]), b.date);
      }
    }
  }

  let nextStatus: ExpiryReminderStatus = settings.enabled ? 'active' : 'off';
  let allowed = false;
  if (settings.enabled) {
    if (!adapter.supported()) nextStatus = 'unsupported';
    else {
      try {
        allowed = await adapter.permission();
        if (!allowed) nextStatus = 'denied';
      } catch {
        nextStatus = 'error';
      }
    }
  }

  // En web no hay programación del sistema; aun así se cierran avisos obsoletos.
  if (!adapter.supported()) {
    setStatus(nextStatus);
    return nextStatus;
  }

  const scheduled = await adapter.scheduled();
  const ledger = await readLedger();
  const nextLedger: Record<string, number> = {};
  const desired = new Map<string, ExpiryReminder>();
  const valid = new Set(settings.enabled ? all.map((r) => r.id) : []);

  if (allowed) {
    for (const reminder of all) {
      const recorded = ledger[reminder.id];
      let at: number | null = null;
      if (typeof recorded === 'number') {
        at = recorded;
      } else if (adapter.kind === 'web') {
        at = reminder.at;
      } else if (reminder.at > now.getTime()) {
        at = reminder.at;
      } else {
        at = fallbackTime(dates.get(reminder.key) || '', now, timeZone);
      }

      if (at == null) continue;

      if (adapter.kind === 'web') {
        const date = dates.get(reminder.key) || '';
        if (at <= now.getTime()) {
          if (typeof recorded === 'number') {
            nextLedger[reminder.id] = recorded;
          } else if (date >= localDate(now, timeZone)) {
            try {
              await adapter.schedule({ ...reminder, at: now.getTime() });
              nextLedger[reminder.id] = now.getTime();
            } catch {
              nextStatus = 'error';
            }
          }
        }
        continue;
      }

      if (at <= now.getTime()) {
        nextLedger[reminder.id] = at;
        continue;
      }
      desired.set(reminder.id, { ...reminder, at });
    }
  } else {
    for (const [id, at] of Object.entries(ledger)) {
      if (valid.has(id)) nextLedger[id] = at;
    }
  }

  const limited = [...desired.values()].sort((a, b) => a.at - b.at).slice(0, LIMIT);
  const keep = new Set(limited.map((r) => r.id));
  let failed = false;

  const seen = new Set<string>();
  for (const id of scheduled) {
    if (!keep.has(id) || seen.has(id)) {
      try {
        await adapter.cancel(id);
      } catch {
        failed = true;
      }
    }
    seen.add(id);
  }

  try {
    for (const id of await adapter.presented()) {
      if (!valid.has(id)) await adapter.dismiss(id);
    }
  } catch {
    failed = true;
  }

  for (const reminder of limited) {
    try {
      if (!scheduled.includes(reminder.id)) await adapter.schedule(reminder);
      nextLedger[reminder.id] = reminder.at;
    } catch {
      failed = true;
    }
  }

  if (JSON.stringify(ledger) !== JSON.stringify(nextLedger)) {
    await AsyncStorage.setItem(LEDGER, JSON.stringify(nextLedger));
  }
  if (failed) nextStatus = 'error';
  setStatus(nextStatus);
  return nextStatus;
}

let chain: Promise<unknown> = Promise.resolve();
let queued: Promise<ExpiryReminderStatus> | null = null;

export function syncExpiryReminders(): Promise<ExpiryReminderStatus> {
  if (queued) return queued;
  const run = chain.then(async () => {
    queued = null;
    try {
      return await reconcile();
    } catch {
      setStatus('error');
      return 'error' as const;
    }
  });
  queued = run;
  chain = run;
  return run;
}

/** Solo se llama cuando la persona activa los recordatorios. */
export async function enableExpiryReminders() {
  const adapter = getAdapter();
  let granted = false;
  try {
    // Solicitar antes de otras esperas conserva el gesto del usuario en el navegador.
    if (adapter.supported()) granted = await adapter.requestPermission();
  } catch {
    granted = false;
  }
  await updatePlanning((p) => ({ ...p, reminders: { ...p.reminders, enabled: true } }));
  const result = await syncExpiryReminders();
  return { granted, status: result };
}

export async function disableExpiryReminders() {
  await updatePlanning((p) => ({ ...p, reminders: { ...p.reminders, enabled: false } }));
  return syncExpiryReminders();
}

export async function setExpiryReminderDays(daysBefore: 1 | 3 | 7) {
  await updatePlanning((p) => ({ ...p, reminders: { ...p.reminders, daysBefore } }));
  return syncExpiryReminders();
}

/** AppRoot monta esta sincronización y ejecuta la limpieza al desmontar. */
export function startExpiryReminderSync(): () => void {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSnapshot = '';

  const sync = (force = false) => {
    if (!active) return;
    const state = getState();
    const snapshot = JSON.stringify([
      getPlanning().reminders,
      userTimeZone(),
      state.trips.map((t) => [
        t.id,
        !!t.voided,
        (t.items || [])
          .filter((i) => i.expiryBatches?.length)
          .map((i) => [i.id, i.name, i.category, i.expiryBatches]),
      ]),
    ]);
    if (!force && snapshot === lastSnapshot) return;
    lastSnapshot = snapshot;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (active) void syncExpiryReminders();
    }, 50);
  };

  const unsubscribe = subscribe(() => sync());
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') sync(true);
  });
  const interval = setInterval(() => sync(true), 60000);
  void initStore()
    .then(() => sync(true))
    .catch(() => {
      // Si no se pueden leer los datos, conservar las notificaciones existentes.
    });

  return () => {
    active = false;
    unsubscribe();
    appState.remove();
    clearInterval(interval);
    if (timer) clearTimeout(timer);
  };
}
