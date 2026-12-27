import { validDateOnly, type ExpiryBatch, type PlanningData } from './planning';
import { uiCopy } from '../shared/uiCopy';

const c = uiCopy.expiry;
const DAY = 86400000;

export type ExpiryTrip = {
  id: string;
  voided?: boolean;
  items: Array<{
    id: string;
    name: string;
    category?: string;
    expiryBatches?: ExpiryBatch[];
  }>;
};

export function userTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function parts(date: Date, timeZone: string) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (k: string) => Number(p.find((x) => x.type === k)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
}

function utcDay(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const out = new Date(0);
  out.setUTCFullYear(y, m - 1, d);
  return out.getTime();
}

export function localDate(now: Date = new Date(), timeZone: string = userTimeZone()) {
  const p = parts(now, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function addDays(date: string, days: number) {
  return new Date(utcDay(date) + days * DAY).toISOString().slice(0, 10);
}

export function daysUntilExpiry(date: string, now: Date = new Date(), timeZone: string = userTimeZone()) {
  return Math.round((utcDay(date) - utcDay(localDate(now, timeZone))) / DAY);
}

export function expiryText(date: string, now: Date = new Date(), timeZone: string = userTimeZone()) {
  return c.relative(daysUntilExpiry(date, now, timeZone));
}

export function parseExpiryDate(value: string): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (validDateOnly(s)) return s;
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return validDateOnly(iso) ? iso : null;
}

export function formatExpiryDate(date: string) {
  if (!validDateOnly(date)) return date;
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Normaliza al guardar; lanza un error sin modificar el borrador. */
export function normalizeExpiryBatches(batches: ExpiryBatch[]): ExpiryBatch[] {
  if (!Array.isArray(batches)) throw new Error(c.invalidBatch);
  const ids = new Set<string>();
  return batches.map((b, i) => {
    if (!b || !b.id || ids.has(b.id) || !['available', 'consumed', 'discarded', 'untracked'].includes(b.status)) {
      throw new Error(c.invalidBatch);
    }
    ids.add(b.id);
    const date = parseExpiryDate(b.date);
    if (!date) throw new Error(c.invalidDate(i + 1));
    if (b.qty != null && (typeof b.qty !== 'number' || !Number.isFinite(b.qty) || b.qty <= 0)) {
      throw new Error(c.invalidQty(i + 1));
    }
    return { ...b, date, qty: b.qty ?? null };
  });
}

function hash(text: string) {
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 16777619);
    b = Math.imul(b, 33) ^ ch;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function expiryKey(tripId: string, itemId: string, batchId: string) {
  return JSON.stringify([tripId, itemId, batchId]);
}

export function availableExpiryBatches<T extends ExpiryTrip>(trips: T[]) {
  const out: Array<{
    key: string;
    trip: T;
    item: T['items'][number];
    batch: ExpiryBatch;
  }> = [];
  for (const trip of trips) {
    if (!trip || trip.voided || !Array.isArray(trip.items)) continue;
    for (const item of trip.items) {
      if (!item || item.category === 'aseo' || !Array.isArray(item.expiryBatches)) continue;
      for (const batch of item.expiryBatches) {
        if (batch && batch.status === 'available' && validDateOnly(batch.date)) {
          out.push({ key: expiryKey(trip.id, item.id, batch.id), trip, item, batch });
        }
      }
    }
  }
  return out.sort((a, b) => a.batch.date.localeCompare(b.batch.date));
}

/** 9:00 a. m. en la zona indicada, también con cambios de horario. */
export function morningAt(date: string, timeZone: string) {
  const target = utcDay(date) + 9 * 3600000;
  let instant = target;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(instant), timeZone);
    const shown = new Date(0);
    shown.setUTCFullYear(p.year, p.month - 1, p.day);
    shown.setUTCHours(p.hour, p.minute, p.second, 0);
    const diff = target - shown.getTime();
    if (!diff) break;
    instant += diff;
  }
  return instant;
}

export const EXPIRY_PREFIX = 'mercapp-expiry-';

export type ExpiryReminder = {
  id: string;
  key: string;
  at: number;
  title: string;
  body: string;
};

export function expiryReminders(
  trips: ExpiryTrip[],
  reminders: PlanningData['reminders'],
  timeZone: string = userTimeZone(),
): ExpiryReminder[] {
  return availableExpiryBatches(trips).map(({ key, item, batch }) => {
    const at = morningAt(addDays(batch.date, -reminders.daysBefore), timeZone);
    const title = c.notificationTitle(item.name);
    const body = c.notificationBody(item.name, formatExpiryDate(batch.date));
    const signature = JSON.stringify([batch.date, batch.qty ?? null, reminders.daysBefore, timeZone, at, title, body]);
    return {
      id: `${EXPIRY_PREFIX}${hash(key)}-${hash(signature)}`,
      key,
      at,
      title,
      body,
    };
  });
}

export function dueExpiryBatches<T extends ExpiryTrip>(
  trips: T[],
  daysBefore: number,
  now: Date = new Date(),
  timeZone: string = userTimeZone(),
) {
  return availableExpiryBatches(trips).filter(
    ({ batch }) => daysUntilExpiry(batch.date, now, timeZone) <= daysBefore,
  );
}
