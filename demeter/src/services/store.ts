import AsyncStorage from '@react-native-async-storage/async-storage';
import { uid, todayIso } from '../shared/format';
import { DEFAULT_AI, type AiSettings } from './aiSettings';
import {
  DEFAULT_STATS_WIDGETS,
  normalizeStatsWidgets,
  tripLineTotal,
  tripReconcile as reconcileTrip,
} from '../domain/stats';
import { formatQty } from '../shared/format';
import { slugCategory, type CategoryDef } from '../domain/categories';
import {
  DEFAULT_SHOP_PROFILE,
  normalizeShopProfile,
  type ShopProfileId,
} from '../domain/shopProfiles';
import {
  readAiApiKey,
  stripAiKeyFromSettings,
  writeAiApiKey,
} from './secureSecrets';
import { roundCop } from '../domain/money';
import { monthKeyBogota, previousMonthKey } from '../domain/dates';
import { suggestMassCoerce } from '../domain/units';
import {
  emptyPlanning,
  foodConflict,
  normalizePlanning,
  validDateOnly,
  type ExpiryBatch,
  type PlanningData,
} from '../domain/planning';
import { convertFoodQty, foodKey } from '../domain/food';
import type { PriceSource } from '../domain/productModel';
import { foldName, normalizeVocabulary, type LearnedWord } from '../domain/productIdentity';
import { categorizeProduct } from '../domain/categories';
import type { ReconciliationRecord } from '../domain/receiptReconciliation';
import { consumeExpiryBatch, rebaseExpiryBatches, validateExpiryPurchase } from '../domain/expiry';

const BASE_KEY = 'demeter_mercado_v1';
let KEY = BASE_KEY;
let switchChain: Promise<void> = Promise.resolve();

/** Clave local del invitado o de una cuenta. El invitado conserva `demeter_mercado_v1`. */
export function localStoreKey(userId?: string | null) {
  const id = String(userId || '').trim();
  return id ? `${BASE_KEY}:user:${id}` : BASE_KEY;
}

export type CartItem = {
  id: string;
  name: string;
  /** Cantidad de unidades de venta (cubetas, kg, und). */
  qty: number;
  unit: string;
  /** Total de línea en COP enteros. */
  amount: number | null;
  category: string;
  photoDataUrl?: string | null;
  createdAt: string;
  /** Precio por unidad de venta, si se conoce. */
  unitPrice?: number | null;
  /** Contenido de cada presentación (30 huevos, 5 kg). */
  packQty?: number | null;
  packUnit?: string | null;
  /** Cantidad ambigua (p. ej. 1530 kg) pendiente de revisión. */
  needsReview?: boolean;
  /** Estimación histórica; no cuenta como gasto real. */
  estimatedAmount?: number | null;
  brand?: string | null;
  /** Lotes opcionales con vencimientos independientes. */
  expiryBatches?: ExpiryBatch[];
  /** Número corto dentro de la compra, para corregir por voz. */
  ref?: number;
  variant?: string | null;
  priceSource?: PriceSource | null;
};

export type Trip = {
  id: string;
  createdAt: string;
  closedAt: string | null;
  storeName: string;
  budget: number;
  status: 'open' | 'checkout' | 'closed';
  items: CartItem[];
  receipt: { photoDataUrl?: string | null; ticketTotal?: number | null; notes?: string; reconciliation?: ReconciliationRecord } | null;
  sync: { at: string; ok: boolean; error?: string } | null;
  /** Compra de prueba: visible en historial, fuera de estadísticas. */
  excludeFromStats?: boolean;
  /** Anulada: se conserva, no suma gasto. */
  voided?: boolean;
};

type Product = {
  name: string;
  category: string;
  photos: string[];
  priceHistory: Array<{
    date: string;
    unitPrice: number;
    qty: number;
    unit: string;
    amount: number | null;
    tripId: string | null;
    packQty?: number | null;
    packUnit?: string | null;
  }>;
};

export type AppSettings = {
  budgetDefault: number;
  /** Presupuesto del mes, distinto del tope de una compra. */
  monthlyBudget?: number;
  currency: string;
  ai: AiSettings;
  /** Base URL de Delfos para sync de gasto (ej. https://host:5000) */
  delfosApiBase?: string;
  delfosAccountId?: string | null;
  /** Gadgets visibles en Estadísticas (ids de domain/stats). */
  statsWidgets?: string[];
  /** Categorías propias (como en Delfos), se mezclan con el catálogo builtin. */
  customCategories?: CategoryDef[];
  /** Perfil de compra: guía recomendaciones y recetas. */
  shopProfile?: ShopProfileId;
  /** Marcas y palabras que el usuario enseñó. */
  vocabulary?: LearnedWord[];
};

/** Registro sin confirmar. Sobrevive a un reinicio y no entra al catálogo. */
export type EntryDraft = { text: string; savedAt: string; payload: Record<string, unknown> };

type State = {
  settings: AppSettings;
  activeTripId: string | null;
  trips: Trip[];
  products: Record<string, Product>;
  planning?: PlanningData;
  draft?: EntryDraft | null;
};

const DEFAULT: State = {
  settings: {
    budgetDefault: 200000,
    monthlyBudget: 0,
    currency: 'COP',
    ai: { ...DEFAULT_AI },
    delfosApiBase: '',
    delfosAccountId: null,
    statsWidgets: [...DEFAULT_STATS_WIDGETS],
    customCategories: [],
    shopProfile: DEFAULT_SHOP_PROFILE,
  },
  activeTripId: null,
  trips: [],
  products: {},
};

let cache: State = structuredClone(DEFAULT);
let hydrated = false;
let hydrateFailed = false;
let persistChain: Promise<void> = Promise.resolve();
let closingTrip = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function nameKey(name: string) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function persist() {
  if (hydrateFailed) {
    throw new Error('No pudimos leer tus datos guardados · no los reemplazamos');
  }
  const run = persistChain.then(async () => {
    const key = KEY;
    // Nunca persistir api_key en AsyncStorage / backups JSON.
    const safe = {
      ...cache,
      settings: stripAiKeyFromSettings(cache.settings),
    };
    await AsyncStorage.setItem(key, JSON.stringify(safe));
    if (key === KEY) emit();
  });
  persistChain = run.catch(() => {});
  await run;
}

async function hydrateFromDisk() {
  if (hydrated) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      cache = {
        ...structuredClone(DEFAULT),
        ...data,
        settings: {
          ...DEFAULT.settings,
          ...(data.settings || {}),
          ai: { ...DEFAULT_AI, ...((data.settings && data.settings.ai) || {}) },
          statsWidgets: normalizeStatsWidgets(
            (data.settings && data.settings.statsWidgets) || DEFAULT_STATS_WIDGETS,
          ),
          customCategories: normalizeCustomCategories(
            (data.settings && data.settings.customCategories) || [],
          ),
          shopProfile: normalizeShopProfile(
            (data.settings && data.settings.shopProfile) || DEFAULT_SHOP_PROFILE,
          ),
        },
        products: data.products || {},
        trips: Array.isArray(data.trips) ? data.trips : [],
        planning: normalizePlanning(data.planning),
      };
    }
  } catch {
    hydrateFailed = true;
    cache = structuredClone(DEFAULT);
    hydrated = false;
    emit();
    throw new Error('No pudimos leer tus datos guardados · no los reemplazamos');
  }

  // Migrar key vieja (AsyncStorage) → SecureStore / Keystore.
  const legacy = String(cache.settings.ai?.api_key || '').trim();
  let secure = await readAiApiKey();
  if (legacy && !secure) {
    await writeAiApiKey(legacy);
    secure = legacy;
  }
  cache.settings.ai = { ...DEFAULT_AI, ...cache.settings.ai, api_key: secure || '' };
  if (legacy) await persist();

  hydrateFailed = false;
  hydrated = true;
  emit();
  return cache;
}

export async function initStore() {
  await switchChain;
  return hydrateFromDisk();
}

/** Cambia el almacén local al de la cuenta, o al del invitado si no hay sesión. */
export async function switchLocalAccount(userId: string | null) {
  const next = localStoreKey(userId);
  const run = switchChain.then(async () => {
    if (next === KEY) {
      if (!hydrated) await hydrateFromDisk();
      return cache;
    }
    await persistChain;
    if (hydrated && !hydrateFailed) {
      await persist();
      await persistChain;
    }
    KEY = next;
    hydrated = false;
    hydrateFailed = false;
    cache = structuredClone(DEFAULT);
    return hydrateFromDisk();
  });
  switchChain = run.then(
    () => {},
    () => {},
  );
  return run;
}

export function getState() {
  return cache;
}

export function getAiSettings(): AiSettings {
  return { ...DEFAULT_AI, ...(cache.settings.ai || {}) };
}

export async function updateSettings(patch: Partial<AppSettings>) {
  const nextAi = patch.ai ? { ...cache.settings.ai, ...patch.ai } : cache.settings.ai;
  if (patch.ai && 'api_key' in patch.ai) {
    await writeAiApiKey(nextAi.api_key || '');
  }
  cache.settings = {
    ...cache.settings,
    ...patch,
    ai: nextAi,
    statsWidgets: patch.statsWidgets
      ? normalizeStatsWidgets(patch.statsWidgets)
      : cache.settings.statsWidgets,
    customCategories: patch.customCategories
      ? normalizeCustomCategories(patch.customCategories)
      : cache.settings.customCategories,
    shopProfile:
      patch.shopProfile != null
        ? normalizeShopProfile(patch.shopProfile)
        : cache.settings.shopProfile,
  };
  await persist();
  return cache.settings;
}

export function getShopProfile(): ShopProfileId {
  return normalizeShopProfile(cache.settings.shopProfile);
}

export async function setShopProfile(id: ShopProfileId | string) {
  cache.settings.shopProfile = normalizeShopProfile(id);
  await persist();
  return cache.settings.shopProfile;
}

export type BackupPayload = {
  version: 1;
  app: 'mercapp';
  exportedAt: string;
  state: {
    settings: AppSettings;
    trips: Trip[];
    products: Record<string, Product>;
    activeTripId: string | null;
    planning?: PlanningData;
  };
};

export function exportBackupObject(): BackupPayload {
  return {
    version: 1,
    app: 'mercapp',
    exportedAt: new Date().toISOString(),
    state: {
      settings: stripAiKeyFromSettings(structuredClone(cache.settings)),
      trips: structuredClone(cache.trips),
      products: structuredClone(cache.products),
      activeTripId: cache.activeTripId,
      ...(cache.planning ? { planning: structuredClone(cache.planning) } : {}),
    },
  };
}

export async function restoreFromBackupObject(raw: unknown) {
  if (!raw || typeof raw !== 'object') throw new Error('Ese backup vino vacío');
  const payload = raw as Partial<BackupPayload> & { state?: Partial<State> };
  const state = payload.state;
  if (!state || typeof state !== 'object') throw new Error('Ese backup no trae datos');
  if (payload.app && payload.app !== 'mercapp') {
    throw new Error('Ese archivo no parece un backup de MercApp');
  }
  if (state.trips != null && !Array.isArray(state.trips)) {
    throw new Error('Ese backup trae mercados inválidos');
  }

  const settingsIn = (state.settings || {}) as Partial<AppSettings>;
  const importedKey = String(settingsIn.ai?.api_key || '').trim();
  cache = {
    settings: {
      ...structuredClone(DEFAULT.settings),
      ...settingsIn,
      ai: { ...DEFAULT_AI, ...(settingsIn.ai || {}), api_key: '' },
      statsWidgets: normalizeStatsWidgets(
        settingsIn.statsWidgets || DEFAULT_STATS_WIDGETS,
      ),
      customCategories: normalizeCustomCategories(settingsIn.customCategories || []),
      shopProfile: normalizeShopProfile(settingsIn.shopProfile || DEFAULT_SHOP_PROFILE),
    },
    trips: Array.isArray(state.trips) ? structuredClone(state.trips) : [],
    products:
      state.products && typeof state.products === 'object'
        ? structuredClone(state.products)
        : {},
    activeTripId:
      typeof state.activeTripId === 'string' || state.activeTripId === null
        ? state.activeTripId
        : null,
    planning: normalizePlanning(state.planning),
  };
  // Backup viejo con key: migrar a SecureStore; backups nuevos no traen key.
  if (importedKey) {
    await writeAiApiKey(importedKey);
    cache.settings.ai.api_key = importedKey;
  } else {
    cache.settings.ai.api_key = await readAiApiKey();
  }
  hydrated = true;
  hydrateFailed = false;
  await persist();
  return cache;
}

function normalizeCustomCategories(raw: unknown): CategoryDef[] {
  if (!Array.isArray(raw)) return [];
  const out: CategoryDef[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const id = String((row as CategoryDef).id || '').trim();
    const label = String((row as CategoryDef).label || '').trim();
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label,
      emoji: String((row as CategoryDef).emoji || '🧺').slice(0, 8) || '🧺',
    });
  }
  return out;
}

export function getStatsWidgets() {
  return normalizeStatsWidgets(cache.settings.statsWidgets);
}

export async function setStatsWidgets(ids: string[]) {
  cache.settings.statsWidgets = normalizeStatsWidgets(ids);
  await persist();
  return cache.settings.statsWidgets;
}

export function getCustomCategories(): CategoryDef[] {
  return normalizeCustomCategories(cache.settings.customCategories);
}

export async function addCustomCategory(input: { label: string; emoji?: string }) {
  const label = String(input.label || '').trim();
  if (!label) throw new Error('Ponle un nombre');
  const emoji = String(input.emoji || '🧺').trim() || '🧺';
  let id = slugCategory(label);
  const existing = getCustomCategories();
  if (existing.some((c) => c.id === id)) id = `${id}_${Date.now().toString(36).slice(-4)}`;
  const next = [...existing, { id, label, emoji }];
  cache.settings.customCategories = next;
  await persist();
  return next;
}

export async function removeCustomCategory(id: string) {
  const next = getCustomCategories().filter((c) => c.id !== id);
  cache.settings.customCategories = next;
  await persist();
  return next;
}

/** Solo mercados cerrados — historial y estadísticas. */
export function listClosedTrips() {
  return listTrips().filter((t) => t.status === 'closed');
}

/** Cerrados que sí cuentan como gasto real. */
export function listStatsTrips() {
  return listClosedTrips().filter((t) => !t.voided && !t.excludeFromStats);
}

export async function updateAiSettings(patch: Partial<AiSettings>) {
  const next = { ...getAiSettings(), ...patch };
  if ('api_key' in patch) {
    await writeAiApiKey(next.api_key || '');
  }
  cache.settings.ai = next;
  await persist();
  return cache.settings.ai;
}

export function getActiveTrip() {
  if (!cache.activeTripId) return null;
  return cache.trips.find((t) => t.id === cache.activeTripId) || null;
}

export async function startTrip({ budget, storeName }: { budget?: number; storeName?: string } = {}) {
  const current = getActiveTrip();
  // No spawnear otro open si ya hay uno (evita basura / mercados fantasma).
  if (current && current.status !== 'closed') return current;

  const trip: Trip = {
    id: uid('trip'),
    createdAt: todayIso(),
    closedAt: null,
    storeName: cleanStoreName(storeName),
    budget: Number(budget ?? cache.settings.budgetDefault) || 0,
    status: 'open',
    items: [],
    receipt: null,
    sync: null,
  };
  cache.trips.unshift(trip);
  cache.activeTripId = trip.id;
  await persist();
  return trip;
}

function cleanStoreName(name?: string | null) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'MercApp';
}

export async function updateActiveTripStore(name: string) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') throw new Error('Abre un mercado primero');
  trip.storeName = cleanStoreName(name);
  await persist();
  return trip;
}

export function getVocabulary(): LearnedWord[] {
  return normalizeVocabulary(cache.settings.vocabulary);
}

export async function learnWord(entry: LearnedWord) {
  const list = getVocabulary();
  const prev = list.find((w) => foldName(w.word) === foldName(entry.word));
  const merged = prev ? { ...prev, heard: [...(prev.heard || []), ...(entry.heard || [])] } : entry;
  cache.settings.vocabulary = normalizeVocabulary([...list.filter((w) => w !== prev), merged]);
  await persist();
  return cache.settings.vocabulary;
}

export async function forgetWord(word: string) {
  cache.settings.vocabulary = getVocabulary().filter((w) => foldName(w.word) !== foldName(word));
  await persist();
}

export function getDraft(): EntryDraft | null {
  const d = cache.draft;
  return d && typeof d.text === 'string' && d.payload && typeof d.payload === 'object' ? d : null;
}

export async function saveDraft(draft: { text: string; payload: Record<string, unknown> } | null) {
  if (!draft && !cache.draft) return;
  if (draft) cache.draft = { text: draft.text, payload: draft.payload, savedAt: todayIso() };
  else delete cache.draft;
  await persist();
}

function touchProductMeta(item: CartItem) {
  const key = nameKey(item.name);
  if (!key) return;
  const prev = cache.products[key] || {
    name: item.name,
    category: item.category,
    photos: [],
    priceHistory: [],
  };
  prev.category = item.category || prev.category;
  prev.name = item.name || prev.name;
  cache.products[key] = prev;
}

/** Historial de precio/hábito: solo al cerrar el mercado (no mientras está open). */
function rememberProduct(item: CartItem, tripId: string) {
  const key = nameKey(item.name);
  if (!key) return;
  touchProductMeta(item);
  const unitPrice =
    item.amount != null && item.qty ? Number(item.amount) / Number(item.qty) : null;
  const prev = cache.products[key]!;
  if (prev.priceHistory.some((h) => h.tripId === tripId)) return;
  prev.priceHistory.push({
    date: todayIso(),
    unitPrice: unitPrice != null && Number.isFinite(unitPrice) ? roundCop(unitPrice) : 0,
    qty: item.qty,
    unit: item.unit,
    amount: item.amount,
    tripId,
    packQty: item.packQty ?? null,
    packUnit: item.packUnit ?? null,
  });
  // ponytail: last 40 points
  if (prev.priceHistory.length > 40) prev.priceHistory = prev.priceHistory.slice(-40);
}

/** Solo entradas de mercados ya cerrados (Repetir / último precio). */
function historyFromClosed(
  hist: Product['priceHistory'] | undefined,
): Product['priceHistory'] {
  return (hist || []).filter((h) => {
    if (!h.tripId) return false;
    const t = cache.trips.find((x) => x.id === h.tripId);
    return t?.status === 'closed' && !t.voided && !t.excludeFromStats;
  });
}

function nextRef(trip: Trip | null, offset = 0) {
  const items = trip && trip.status !== 'closed' ? trip.items : [];
  return items.reduce((max, it, i) => Math.max(max, it.ref || i + 1), 0) + 1 + offset;
}

export async function addItem(item: Omit<CartItem, 'id' | 'createdAt'> & { id?: string }) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') throw new Error('Abre un mercado primero');
  const name = String(item.name || '').trim();
  if (!name) throw new Error('Ponle un nombre');
  const qty = Number(item.qty);
  if (!Number.isFinite(qty) || qty <= 0) throw new Error('Esa cantidad no cuadra');
  const amount = item.amount == null ? null : roundCop(Number(item.amount));
  if (amount != null && (!Number.isFinite(amount) || amount <= 0)) {
    throw new Error('Ese precio no cuadra');
  }
  const unit = item.unit || 'und';
  const mass = suggestMassCoerce(qty, unit);
  const row: CartItem = {
    id: uid('item'),
    name,
    qty,
    unit,
    amount,
    category: item.category || 'otros',
    photoDataUrl: item.photoDataUrl || null,
    createdAt: todayIso(),
    unitPrice: item.unitPrice ?? (amount != null && qty ? roundCop(amount / qty) : null),
    packQty: item.packQty ?? null,
    packUnit: item.packUnit ?? null,
    needsReview: Boolean(mass),
    ...(item.estimatedAmount != null ? { estimatedAmount: roundCop(item.estimatedAmount) } : {}),
    ...(item.brand ? { brand: String(item.brand).trim().slice(0, 100) } : {}),
    ...(item.expiryBatches?.length ? { expiryBatches: checkBatches(item.expiryBatches) } : {}),
    ref: nextRef(trip),
    ...(item.variant ? { variant: String(item.variant).trim().slice(0, 100) } : {}),
    ...(item.priceSource && amount != null ? { priceSource: item.priceSource } : {}),
  };
  if (row.expiryBatches) validateExpiryPurchase(row, row.expiryBatches);
  // El catálogo definitivo solo se escribe al cerrar la compra.
  trip.items.push(row);
  await persist();
  return { trip, item: row };
}

export async function updateItem(itemId: string, patch: Partial<CartItem>) {
  const trip = getActiveTrip();
  if (!trip) throw new Error('Abre un mercado primero');
  if (trip.status === 'closed') throw new Error('Ese mercado ya cerró');
  const row = trip.items.find((i) => i.id === itemId);
  if (!row) throw new Error('Ese producto ya no está en el carrito');
  if (patch.name != null) {
    const name = String(patch.name).trim();
    if (!name) throw new Error('Ponle un nombre');
    patch = { ...patch, name };
  }
  if (patch.qty != null) {
    const qty = Number(patch.qty);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Esa cantidad no cuadra');
    patch = { ...patch, qty };
  }
  if (patch.amount !== undefined && patch.amount != null) {
    const amount = roundCop(Number(patch.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Ese precio no cuadra');
    patch = { ...patch, amount };
  }
  if (patch.expiryBatches !== undefined) patch = { ...patch, expiryBatches: checkBatches(patch.expiryBatches) };
  const nextUnit = patch.unit !== undefined ? patch.unit : row.unit;
  const unitChanged = (nextUnit || 'und') !== (row.unit || 'und');
  if (unitChanged && patch.expiryBatches === undefined && row.expiryBatches?.length) {
    const converted = rebaseExpiryBatches(row.expiryBatches, row, { ...row, ...patch });
    if (converted !== row.expiryBatches) patch = { ...patch, expiryBatches: converted };
  }
  if (
    patch.expiryBatches !== undefined ||
    unitChanged ||
    (patch.qty != null && Number(patch.qty) !== Number(row.qty))
  ) {
    const nextBatches = patch.expiryBatches ?? row.expiryBatches ?? [];
    if (nextBatches.length) {
      validateExpiryPurchase(
        { ...row, ...patch },
        nextBatches,
        { purchase: row, batches: row.expiryBatches },
      );
    }
  }
  if (row.estimatedAmount != null && patch.estimatedAmount === undefined && (patch.qty != null || patch.unit != null)) {
    const nextQty = patch.qty != null ? Number(patch.qty) : row.qty;
    const converted = convertFoodQty(nextQty, patch.unit || row.unit, row.unit);
    patch = {
      ...patch,
      estimatedAmount: converted != null && row.qty > 0 ? roundCop((row.estimatedAmount * converted) / row.qty) : null,
    };
  }
  Object.assign(row, patch);
  if (patch.amount !== undefined && patch.amount != null) delete row.estimatedAmount;
  if (row.amount != null && row.qty) row.unitPrice = roundCop(row.amount / row.qty);
  row.needsReview = Boolean(suggestMassCoerce(row.qty, row.unit));
  await persist();
  return { trip, item: row };
}

export async function removeItem(itemId: string) {
  const trip = getActiveTrip();
  if (!trip) throw new Error('Abre un mercado primero');
  if (trip.status === 'closed') throw new Error('Ese mercado ya cerró');
  trip.items = trip.items.filter((i) => i.id !== itemId);
  await persist();
  return trip;
}

export function tripTotal(trip: Trip | null) {
  return tripLineTotal(trip);
}

export function tripReconcile(trip: Trip | null) {
  return reconcileTrip(trip);
}

/** Cerrar solo tiene sentido con al menos un producto. */
export function canCloseTrip(trip: Trip | null) {
  return Boolean(trip && trip.status !== 'closed' && (trip.items?.length ?? 0) > 0);
}

export function listTrips() {
  return [...cache.trips].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function setCheckout(receiptPatch: {
  photoDataUrl?: string | null;
  ticketTotal?: number | null;
  notes?: string;
  storeName?: string;
} = {}) {
  const trip = getActiveTrip();
  if (!trip) throw new Error('Abre un mercado primero');
  if (trip.status === 'closed') throw new Error('Ese mercado ya cerró');
  if (!trip.items.length) throw new Error('El carrito está vacío · suma algo primero');
  if (receiptPatch.ticketTotal != null) {
    const n = Number(receiptPatch.ticketTotal);
    if (!Number.isFinite(n) || n < 0) throw new Error('Ese total de factura no cuadra');
  }
  const { storeName, ...receipt } = receiptPatch;
  if (storeName !== undefined && typeof storeName !== 'string') {
    throw new Error('Ese nombre de establecimiento no cuadra');
  }
  if (storeName !== undefined) {
    trip.storeName = storeName.replace(/\s+/g, ' ').trim().slice(0, 80) || 'MercApp';
  }
  trip.status = 'checkout';
  trip.receipt = { ...(trip.receipt || {}), ...receipt };
  await persist();
  return trip;
}

export async function markSynced(
  tripId: string,
  syncInfo: { at: string; ok: boolean; error?: string; expenseId?: string },
) {
  const trip = cache.trips.find((t) => t.id === tripId);
  if (!trip) return null;
  trip.sync = syncInfo;
  await persist();
  return trip;
}

export async function closeTrip() {
  if (closingTrip) throw new Error('Ese mercado ya se está cerrando');
  const trip = getActiveTrip();
  if (!trip) throw new Error('Abre un mercado primero');
  if (trip.status === 'closed') return trip;
  if (!trip.items.length) throw new Error('El carrito está vacío · suma algo primero');
  closingTrip = true;
  try {
    // Commit hábitos solo al cerrar (Repetir = mercados cerrados).
    for (const item of trip.items) rememberProduct(item, trip.id);
    trip.status = 'closed';
    trip.closedAt = todayIso();
    cache.activeTripId = null;
    delete cache.draft;
    await persist();
    return trip;
  } finally {
    closingTrip = false;
  }
}

/** Aplica la conciliación, cierra y abre la siguiente compra en una sola escritura. */
export async function closeReconciledTrip(
  tripId: string,
  reconId: string,
  build: (trip: Trip) => Pick<Trip, 'items' | 'receipt' | 'storeName'>,
) {
  const trip = cache.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Ese mercado no está');
  if (trip.status === 'closed' && trip.receipt?.reconciliation?.id === reconId) return trip;
  if (closingTrip) throw new Error('Ese mercado ya se está cerrando');
  if (trip.status === 'closed' || trip.id !== cache.activeTripId) throw new Error('Ese mercado ya cerró');
  const patch = build(structuredClone(trip));
  if (!patch.items.length) throw new Error('El carrito está vacío · suma algo primero');
  const previous = { trips: cache.trips, products: cache.products, activeTripId: cache.activeTripId, ...(cache.draft ? { draft: cache.draft } : {}) };
  closingTrip = true;
  try {
    const now = todayIso();
    const closed: Trip = { ...trip, ...patch, status: 'closed', closedAt: now };
    const next: Trip = {
      id: uid('trip'), createdAt: now, closedAt: null, storeName: 'MercApp',
      budget: Number(cache.settings.budgetDefault) || 0, status: 'open', items: [], receipt: null, sync: null,
    };
    cache.products = structuredClone(cache.products);
    for (const item of closed.items) rememberProduct(item, closed.id);
    cache.trips = [next, ...cache.trips.map((t) => (t.id === tripId ? closed : t))];
    cache.activeTripId = next.id;
    delete cache.draft;
    await persist();
    return closed;
  } catch (e) {
    Object.assign(cache, previous);
    emit();
    throw e;
  } finally {
    closingTrip = false;
  }
}

export async function setTripFlags(
  tripId: string,
  flags: { excludeFromStats?: boolean; voided?: boolean },
) {
  const trip = cache.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Ese mercado no está');
  if (flags.excludeFromStats != null) trip.excludeFromStats = Boolean(flags.excludeFromStats);
  if (flags.voided != null) trip.voided = Boolean(flags.voided);
  await persist();
  return trip;
}

export async function updateActiveTripBudget(budget: number) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') throw new Error('Abre un mercado primero');
  const n = roundCop(Number(budget));
  if (!Number.isFinite(n) || n < 0) throw new Error('Ese presupuesto no cuadra');
  trip.budget = n;
  await persist();
  return trip;
}

export function getProducts() {
  return cache.products;
}

export function findCartItemByName(name: string) {
  const trip = getActiveTrip();
  if (!trip) return null;
  const key = nameKey(name);
  if (!key) return null;
  return trip.items.find((i) => nameKey(i.name) === key) || null;
}

export function lastPriceFor(name: string) {
  const key = nameKey(name);
  const hist = historyFromClosed(cache.products[key]?.priceHistory);
  const last = [...hist].reverse().find((h) => Number(h.unitPrice) > 0) || hist.at(-1);
  if (!last) return null;
  const unitPrice = Number(last.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
    return {
      unitPrice: 0,
      unit: last.unit || 'und',
      qty: Number(last.qty) || 1,
      amount: last.amount ?? null,
      amountFor: (_q: number) => (last.amount != null ? Number(last.amount) : null),
    };
  }
  return {
    unitPrice,
    unit: last.unit || 'und',
    qty: Number(last.qty) || 1,
    amount: last.amount ?? null,
    amountFor: (q: number) => Math.round(unitPrice * q),
  };
}

function isLastCalendarMonth(iso: string) {
  const key = monthKeyBogota(iso);
  const nowKey = monthKeyBogota(new Date());
  if (!key || !nowKey) return false;
  return key === previousMonthKey(nowKey);
}

export type HistorySuggestion = {
  name: string;
  qty: number;
  unit: string;
  amount: number | null;
  category: string;
  packQty?: number;
  packUnit?: string;
  source: 'last-month' | 'usual' | 'last';
  label: string;
};

/** Moda de qty+unidad; prioriza compras del mes pasado. Solo mercados cerrados. */
export function suggestFromHistory(name: string): HistorySuggestion | null {
  const product = cache.products[nameKey(name)];
  const hist = historyFromClosed(product?.priceHistory);
  if (!product || !hist.length) return null;

  const lastMonth = hist.filter((h) => isLastCalendarMonth(h.date));
  const pool = lastMonth.length ? lastMonth : hist.slice(-8);
  const counts = new Map<string, { n: number; sample: (typeof hist)[0] }>();
  for (const h of pool) {
    const k = `${Number(h.qty)}|${h.unit || 'und'}`;
    const prev = counts.get(k);
    if (prev) prev.n += 1;
    else counts.set(k, { n: 1, sample: h });
  }
  let best = pool[pool.length - 1];
  let bestN = 0;
  for (const { n, sample } of counts.values()) {
    if (n >= bestN) {
      bestN = n;
      best = sample;
    }
  }

  const qty = Number(best.qty) || 1;
  const unit = best.unit || 'und';
  const unitPrice = Number(best.unitPrice);
  const amount =
    best.amount != null
      ? Number(best.amount)
      : unitPrice > 0
        ? Math.round(unitPrice * qty)
        : null;

  const source = lastMonth.length ? 'last-month' : bestN > 1 ? 'usual' : 'last';
  const prefix =
    source === 'last-month'
      ? 'Como el mes pasado'
      : source === 'usual'
        ? 'Tu clásico'
        : 'La última vez';

  return {
    name: product.name,
    qty,
    unit,
    amount: amount != null && Number.isFinite(amount) ? amount : null,
    category: product.category && product.category !== 'otros' ? product.category : categorizeProduct(product.name),
    ...(best.packQty && best.packUnit ? { packQty: best.packQty, packUnit: best.packUnit } : {}),
    source,
    label: `${prefix} · ${formatQty(qty, unit)}`,
  };
}

/** Chips rápidos: hábitos de mercados cerrados. */
export function recentHabitSuggestions(limit = 6): HistorySuggestion[] {
  const rows = Object.values(cache.products)
    .filter((p) => historyFromClosed(p.priceHistory).length)
    .map((p) => suggestFromHistory(p.name))
    .filter((s): s is HistorySuggestion => Boolean(s))
    .sort((a, b) => {
      const rank = (s: HistorySuggestion) =>
        s.source === 'last-month' ? 0 : s.source === 'usual' ? 1 : 2;
      return rank(a) - rank(b);
    });
  const seen = new Set<string>();
  const out: HistorySuggestion[] = [];
  for (const s of rows) {
    const k = nameKey(s.name);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

/** Test helper: seed closed trip + product habit without UI. */
export function _seedProductForTests(
  name: string,
  entries: Array<{ date: string; qty: number; unit: string; amount?: number | null; unitPrice?: number }>,
) {
  const tripId = uid('trip');
  cache.trips.unshift({
    id: tripId,
    createdAt: entries[0]?.date || todayIso(),
    closedAt: entries.at(-1)?.date || todayIso(),
    storeName: 'seed',
    budget: 0,
    status: 'closed',
    items: [],
    receipt: null,
    sync: null,
  });
  const key = nameKey(name);
  cache.products[key] = {
    name,
    category: 'otros',
    photos: [],
    priceHistory: entries.map((e) => ({
      date: e.date,
      qty: e.qty,
      unit: e.unit,
      amount: e.amount ?? null,
      unitPrice: e.unitPrice ?? (e.amount && e.qty ? Number(e.amount) / e.qty : 0),
      tripId,
    })),
  };
}

function checkBatches(batches: ExpiryBatch[]): ExpiryBatch[] {
  if (!Array.isArray(batches)) throw new Error('Revisa las fechas de vencimiento');
  const ids = new Set<string>();
  return batches.map((b) => {
    if (!b || !validDateOnly(b.date)) throw new Error('Escribe una fecha de vencimiento válida');
    if (!['available', 'consumed', 'discarded', 'untracked'].includes(b.status)) {
      throw new Error('Revisa el estado del alimento');
    }
    if (b.qty != null && (!Number.isFinite(Number(b.qty)) || Number(b.qty) <= 0)) {
      throw new Error('Esa cantidad no cuadra');
    }
    const id = b.id || uid('lote');
    if (ids.has(id)) throw new Error('Hay lotes repetidos');
    ids.add(id);
    return { ...b, id, date: b.date, qty: b.qty == null ? null : Number(b.qty), status: b.status };
  });
}

export function getPlanning(): PlanningData {
  return cache.planning || emptyPlanning();
}

export async function updatePlanning(change: (current: PlanningData) => PlanningData) {
  const previous = cache.planning;
  const next = change(structuredClone(getPlanning()));
  cache.planning = normalizePlanning(next);
  try {
    await persist();
  } catch (e) {
    cache.planning = previous;
    emit();
    throw e;
  }
  return cache.planning;
}

export type PlannedCartItem = {
  name: string;
  qty: number;
  unit: string;
  category: string;
  estimatedAmount?: number | null;
  /** Precio real visto o escrito por el usuario en el comparador. */
  amount?: number | null;
  brand?: string | null;
  packQty?: number | null;
  packUnit?: string | null;
};

/** Agrega en una sola escritura. Los duplicados existentes se omiten. */
export async function addPlannedItems(
  items: PlannedCartItem[],
  opts: { budget?: number | null; checkDiet?: boolean; skipDuplicates?: boolean } = {},
) {
  if (!items.length) return { added: 0, skipped: [] as string[] };
  const rows: CartItem[] = [];
  const skipped: string[] = [];
  const current = getActiveTrip();
  const existing = new Set(
    current && current.status !== 'closed' ? current.items.map((i) => foodKey(i.name)) : [],
  );
  for (const item of items) {
    const name = String(item.name || '').trim();
    const qty = Number(item.qty);
    if (!name || !Number.isFinite(qty) || qty <= 0) throw new Error('Revisa el producto y su cantidad');
    if (opts.checkDiet && foodConflict(getPlanning().profile, [name])) {
      throw new Error(`${name} no es compatible con tus preferencias alimentarias`);
    }
    const key = foodKey(name);
    if (opts.skipDuplicates !== false && existing.has(key)) {
      skipped.push(name);
      continue;
    }
    existing.add(key);
    const amount = item.amount == null ? null : roundCop(Number(item.amount));
    if (amount != null && (!Number.isFinite(amount) || amount <= 0)) throw new Error('Ese precio no cuadra');
    const estimate = item.estimatedAmount == null ? null : roundCop(Number(item.estimatedAmount));
    rows.push({
      id: uid('item'),
      name,
      qty,
      unit: item.unit || 'und',
      amount,
      category: item.category || 'otros',
      createdAt: todayIso(),
      unitPrice: amount != null ? roundCop(amount / qty) : null,
      packQty: item.packQty ?? null,
      packUnit: item.packUnit ?? null,
      needsReview: false,
      ...(estimate != null && estimate > 0 ? { estimatedAmount: estimate } : {}),
      ...(item.brand ? { brand: item.brand } : {}),
      ref: nextRef(current, rows.length),
    });
  }
  if (!rows.length) return { added: 0, skipped };
  const trip = await startTrip({
    budget: opts.budget && opts.budget > 0 ? opts.budget : cache.settings.budgetDefault,
  });
  trip.items.push(...rows);
  await persist();
  return { added: rows.length, skipped };
}

/** Edita vencimientos también después de cerrar la compra. */
export async function setItemExpiryBatches(tripId: string, itemId: string, batches: ExpiryBatch[]) {
  const trip = cache.trips.find((t) => t.id === tripId);
  const item = trip?.items.find((i) => i.id === itemId);
  if (!trip || !item) throw new Error('Ese producto ya no está');
  const checked = checkBatches(batches);
  const previous = item.expiryBatches;
  validateExpiryPurchase(item, checked, { purchase: item, batches: previous });
  if (checked.length) item.expiryBatches = checked;
  else delete item.expiryBatches;
  try {
    await persist();
  } catch (e) {
    if (previous) item.expiryBatches = previous;
    else delete item.expiryBatches;
    emit();
    throw e;
  }
  return checked;
}

export async function consumeItemExpiryBatch(tripId: string, itemId: string, batchId: string, amount?: number) {
  const item = cache.trips.find((t) => t.id === tripId)?.items.find((i) => i.id === itemId);
  if (!item) throw new Error('Ese producto ya no está');
  return setItemExpiryBatches(tripId, itemId, consumeExpiryBatch(item, item.expiryBatches || [], batchId, amount));
}

/** Borra mercados o restablece la app, conservando el estado anterior si falla el guardado. */
export async function deleteAppData(scope: 'markets' | 'all') {
  if (closingTrip) throw new Error('Estamos cerrando una compra. Inténtalo de nuevo.');
  if (scope === 'markets' && hydrateFailed) {
    throw new Error('No pudimos leer tus datos guardados · no los reemplazamos');
  }
  const run = persistChain.then(async () => {
    if (scope === 'markets') {
      const next: State = { ...cache, trips: [], activeTripId: null, products: {} };
      delete next.draft;
      await AsyncStorage.setItem(
        KEY,
        JSON.stringify({ ...next, settings: stripAiKeyFromSettings(next.settings) }),
      );
      cache = next;
    } else {
      const keys = await AsyncStorage.getAllKeys();
      const remove = [
        ...new Set([
          KEY,
          'demeter_expiry_reminders_v1',
          'mercapp_ai_api_key_web',
          ...keys.filter(
            (key) => key.startsWith('demeter_') || key.startsWith('mercapp_') || key.startsWith('@tour_guide:'),
          ),
        ]),
      ];
      await writeAiApiKey('');
      cache.settings = { ...cache.settings, ai: { ...cache.settings.ai, api_key: '' } };
      await AsyncStorage.multiRemove(remove);
      cache = structuredClone(DEFAULT);
      hydrated = true;
      hydrateFailed = false;
    }
    emit();
  });
  persistChain = run.catch(() => {});
  await run;
}
