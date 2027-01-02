import { validDateOnly, type ExpiryBatch, type PlanningData } from './planning';
import { uiCopy } from '../shared/uiCopy';
import { formatEggQty, formatQty, formatUnit } from '../shared/format';
import { uxCopy } from '../shared/copy/ux';
import { convertFoodQty, foodKey, normalizeUnit } from './food';
import { describeProduct, isMeasuredUnit } from './productModel';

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

export type ExpiryPurchase = {
  name?: string;
  qty?: number;
  unit?: string;
  packQty?: number | null;
  packUnit?: string | null;
};

const EPS = 1e-8;
const clean = (n: number) => Math.round(n * 1e9) / 1e9;
const positive = (n: unknown) => {
  const v = Number(n);
  return n != null && Number.isFinite(v) && v > 0 ? v : 0;
};

export type ExpiryDateParts = [string, string, string];

/** Partes en orden colombiano: día, mes, año. */
export function expiryDateParts(value: string): ExpiryDateParts {
  const s = String(value || '');
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) return [iso[3], iso[2], iso[1]];
  const m = /^(\d{0,2})\/(\d{0,2})\/(\d{0,4})$/.exec(s);
  if (m) return [m[1] ? m[1].padStart(2, '0') : '', m[2] ? m[2].padStart(2, '0') : '', m[3]];
  return ['', '', ''];
}

export function expiryDateFromParts(parts: ExpiryDateParts): string {
  if (parts.every((p) => !p)) return '';
  const text = parts.join('/');
  return parseExpiryDate(text) || text;
}

export function expiryAssigned(batches: readonly ExpiryBatch[] = []): number {
  return clean((Array.isArray(batches) ? batches : []).reduce((sum, b) => sum + positive(b?.qty), 0));
}

function sameUnit(a?: string, b?: string) {
  const x = a || 'und';
  const y = b || 'und';
  return x === y || (normalizeUnit(x) != null && normalizeUnit(x) === normalizeUnit(y));
}

/** Valida escrituras nuevas; conserva lotes anteriores inconsistentes mientras no aumente el exceso. */
export function validateExpiryPurchase(
  purchase: ExpiryPurchase,
  batches: ExpiryBatch[],
  previous?: { purchase: ExpiryPurchase; batches?: ExpiryBatch[] },
) {
  const old = Array.isArray(previous?.batches) ? previous!.batches! : [];
  const purchased = Number(purchase.qty);
  const total = expiryAssigned(batches);
  if (Number.isFinite(purchased) && total > purchased + EPS) {
    const oldPurchased = Number(previous?.purchase.qty);
    const oldTotal = expiryAssigned(old);
    const legacy =
      previous &&
      sameUnit(previous.purchase.unit, purchase.unit) &&
      oldTotal > oldPurchased + EPS &&
      total - purchased <= oldTotal - oldPurchased + EPS &&
      batches.every((b) => {
        const before = old.find((o) => o && o.id === b.id);
        if (!before) return positive(b.qty) === 0;
        return positive(b.qty) <= positive(before.qty) + EPS;
      });
    // Al sumar otra compra, los lotes nuevos son válidos si caben en la cantidad agregada.
    const merged =
      previous &&
      sameUnit(previous.purchase.unit, purchase.unit) &&
      oldTotal > oldPurchased + EPS &&
      purchased > oldPurchased &&
      old.every((o) => {
        const next = batches.find((b) => b.id === o?.id);
        return next && positive(next.qty) === positive(o.qty);
      }) &&
      total - oldTotal <= purchased - oldPurchased + EPS;
    if (!legacy && !merged) {
      throw new Error(c.excess(formatQty(total, purchase.unit), formatQty(purchased, purchase.unit)));
    }
  }
  batches.forEach((b, i) => {
    if (b.consumedQty == null) return;
    const consumed = Number(b.consumedQty);
    const before = old.find((o) => o && o.id === b.id);
    const invalid =
      !Number.isFinite(consumed) ||
      consumed < 0 ||
      (consumed > 0 && (b.qty == null || consumed > Number(b.qty) + EPS));
    if (invalid && !(before && before.consumedQty === b.consumedQty && Number(before.qty) === Number(b.qty))) {
      throw new Error(c.lessThanConsumed(i + 1));
    }
  });
}

function scaleBatches(batches: ExpiryBatch[], factor: (n: number) => number): ExpiryBatch[] {
  return batches.map((batch) => {
    if (!batch) return batch;
    const next = { ...batch };
    if (batch.qty != null) next.qty = clean(factor(Number(batch.qty)));
    if (batch.consumedQty != null) next.consumedQty = clean(factor(Number(batch.consumedQty)));
    return next;
  });
}

function packOf(p: ExpiryPurchase) {
  const m = describeProduct({ ...p, name: p.name || '', qty: Number(p.qty) || 0 });
  return !m.bulk && m.netContent && m.contentUnit
    ? { qty: m.netContent, unit: m.contentUnit }
    : null;
}

/**
 * Cuántas unidades nuevas equivalen a una anterior. Usa el contenido del empaque
 * para pasar de cubetas a unidades o de bolsas a kilos, y al revés. null si no hay equivalencia.
 */
export function expiryUnitFactor(from: ExpiryPurchase, to: ExpiryPurchase): number | null {
  const a = from.unit || 'und';
  const b = to.unit || 'und';
  if (sameUnit(a, b)) return 1;
  const direct = convertFoodQty(1, a, b);
  if (direct != null) return direct;
  const before = packOf(from);
  const after = packOf(to);
  const samePack = !!before && !!after && before.qty === after.qty && before.unit === after.unit;
  // El contenido heredado sin cambios no describe la nueva unidad de compra.
  if (before && (!after || samePack)) {
    const out = convertFoodQty(before.qty, before.unit, b);
    if (out != null) return out;
  }
  if (after && (!before || !samePack)) {
    const into = convertFoodQty(after.qty, after.unit, a);
    if (into != null) return 1 / into;
  }
  return null;
}

/** Lotes para la nueva unidad. Sin equivalencia conservan su proporción de la compra. */
export function rebaseExpiryBatches(batches: ExpiryBatch[], from: ExpiryPurchase, to: ExpiryPurchase): ExpiryBatch[] {
  if (sameUnit(from.unit, to.unit)) return batches;
  let factor = expiryUnitFactor(from, to);
  const purchased = positive(to.qty);
  // Una corrección por voz que no ajusta la compra al contenido no puede dejar los lotes por encima.
  if (factor != null && purchased && convertFoodQty(1, from.unit || 'und', to.unit || 'und') == null &&
    expiryAssigned(batches) * factor > purchased + EPS) factor = null;
  factor ??= positive(from.qty) && purchased ? purchased / Number(from.qty) : 1;
  return factor === 1 ? batches : scaleBatches(batches, (n) => n * factor);
}

export function hasExpiryQuantities(batches: readonly ExpiryBatch[]) {
  return batches.some((b) => b && b.qty != null);
}

/** Unidades contables dentro de cada empaque (30 en una cubeta); null si no aplica. */
export function expiryContentPerPack(p: ExpiryPurchase): number | null {
  const pack = packOf(p);
  return pack && pack.unit === 'und' && pack.qty > 1 && canHoldContent(p.unit) ? pack.qty : null;
}

export function isEggPurchase(p: ExpiryPurchase) {
  return foodKey(p.name || '').includes('huevo');
}

/** Lotes antiguos que superan la compra pero caben si se leen como contenido. */
export function legacyContentBatches(p: ExpiryPurchase, batches: ExpiryBatch[]): ExpiryBatch[] | null {
  const per = expiryContentPerPack(p);
  const total = expiryAssigned(batches);
  const purchased = positive(p.qty);
  if (!per || !purchased || total <= purchased + EPS || total > purchased * per + EPS) return null;
  return scaleBatches(batches, (n) => n / per);
}

export type ExpiryScale = {
  /** Unidades mostradas por cada unidad guardada. */
  per: number;
  content: boolean;
  show: (stored: number) => number;
  store: (shown: number) => number;
  unit: (shown?: number) => string;
  format: (stored: number) => string;
};

/**
 * Vista de cantidades de lotes. Se guardan siempre en la unidad de compra, que es la que
 * leen comidas y recordatorios; la interfaz puede mostrarlas en unidades de contenido.
 */
export function expiryScale(
  p: ExpiryPurchase,
  batches: readonly ExpiryBatch[] = [],
  preferContent = true,
): ExpiryScale {
  const per = expiryContentPerPack(p);
  const purchased = positive(p.qty);
  const inconsistent = purchased > 0 && expiryAssigned(batches) > purchased + EPS;
  const content = !!per && preferContent && !inconsistent;
  const factor = content ? per! : 1;
  const unit = content ? 'und' : p.unit || 'und';
  const eggs = normalizeUnit(unit) === 'und' && isEggPurchase(p);
  const show = (n: number) => (content ? Math.round(n * factor * 1000) / 1000 : n);
  return {
    per: factor,
    content,
    show,
    store: (n) => (content ? clean(n / factor) : n),
    unit: (n = 2) => (eggs ? uxCopy.batches.egg(n) : formatUnit(unit, n)),
    format: (n) => (eggs ? formatEggQty(show(n)) : formatQty(show(n), unit)),
  };
}

export function canHoldContent(unit?: string) {
  const u = normalizeUnit(unit || 'und');
  return !!u && u !== 'und' && !isMeasuredUnit(u);
}

export function expiryBatchAmounts(
  batch: ExpiryBatch,
  purchase?: ExpiryPurchase,
  batches: readonly ExpiryBatch[] = [batch],
) {
  let original: number | null = batch.qty != null && Number.isFinite(Number(batch.qty))
    ? Math.max(0, Number(batch.qty))
    : null;
  if (batch.qty == null && purchase) {
    const unknown = batches.filter((b) => b && b.qty == null);
    const purchased = Number(purchase.qty);
    if (unknown.length === 1 && Number.isFinite(purchased) && purchased > 0) {
      original = Math.max(0, clean(purchased - expiryAssigned(batches)));
    }
  }
  if (original == null) return null;
  const partial = Math.min(original, positive(batch.consumedQty));
  const consumed = batch.status === 'consumed' ? original : partial;
  const remaining = Math.max(0, clean(original - consumed));
  return {
    original,
    consumed,
    available: batch.status === 'available' ? remaining : 0,
    remaining,
  };
}

export function withExpiryStatus(batch: ExpiryBatch, status: ExpiryBatch['status']): ExpiryBatch {
  if (batch.status === status) return batch;
  const next = { ...batch, status };
  // Restaurar un lote totalmente consumido vuelve a dejarlo disponible por completo.
  if (status === 'available' && batch.status === 'consumed') delete next.consumedQty;
  return next;
}

/** amount omitido consume todo lo que queda. */
export function consumeExpiryBatch(
  purchase: ExpiryPurchase,
  batches: ExpiryBatch[],
  batchId: string,
  amount?: number,
): ExpiryBatch[] {
  const batch = batches.find((b) => b?.id === batchId);
  if (!batch) throw new Error(c.missing);
  if (batch.status !== 'available') throw new Error(c.notAvailable);
  let next: ExpiryBatch;
  if (amount === undefined) {
    next = { ...batch, status: 'consumed' };
  } else {
    const amounts = expiryBatchAmounts(batch, purchase, batches);
    if (
      !amounts ||
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > amounts.available + EPS
    ) {
      throw new Error(c.partialInvalid);
    }
    const consumed = Math.min(amounts.original, clean(amounts.consumed + amount));
    next = {
      ...batch,
      qty: amounts.original,
      consumedQty: consumed,
      status: consumed >= amounts.original - EPS ? 'consumed' : 'available',
    };
  }
  return batches.map((b) => (b?.id === batchId ? next : b));
}
