import { CATEGORIES } from './categories';
import { isCurrentMonthBogota, monthKeyBogota, previousMonthKey } from './dates';
import { roundCop } from './money';
import { convertQty } from './units';

export type TripLike = {
  items?: Array<{ category?: string; amount?: number | null }>;
  receipt?: { ticketTotal?: number | null } | null;
  createdAt?: string | null;
  closedAt?: string | null;
  status?: string;
  excludeFromStats?: boolean;
  voided?: boolean;
};

/** Bloques que la persona elige ver en Números. */
export const STATS_WIDGETS = [
  { id: 'donut', label: '¿En qué gastaste?', blurb: 'Reparto de tu plata por categoría' },
  { id: 'bars', label: 'Gasto por categoría', blurb: 'Cuánto se fue en carnes, lácteos y demás' },
  { id: 'trend', label: 'Gasto mensual', blurb: 'Cómo cambió tu gasto mes a mes' },
  { id: 'ideal', label: 'Tu mercado habitual', blurb: 'Lo que sueles comprar en un mes' },
  { id: 'prices', label: 'Cambios de precio', blurb: 'Si subió o bajó respecto a la compra anterior' },
  { id: 'share', label: 'Resumen para compartir', blurb: 'Tus dos categorías con más gasto' },
] as const;

export type StatsWidgetId = (typeof STATS_WIDGETS)[number]['id'];

export const DEFAULT_STATS_WIDGETS: StatsWidgetId[] = [
  'donut',
  'trend',
  'ideal',
  'prices',
];

const WIDGET_SET = new Set<string>(STATS_WIDGETS.map((w) => w.id));

export function normalizeStatsWidgets(raw: unknown): StatsWidgetId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_STATS_WIDGETS];
  const seen = new Set<string>();
  const out: StatsWidgetId[] = [];
  for (const id of raw) {
    if (typeof id !== 'string' || !WIDGET_SET.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id as StatsWidgetId);
  }
  return out.length ? out : [...DEFAULT_STATS_WIDGETS];
}

export type ProductLike = {
  name: string;
  category: string;
  priceHistory: Array<{
    unitPrice: number;
    qty?: number;
    unit?: string;
    amount?: number | null;
    date?: string;
    packQty?: number | null;
    packUnit?: string | null;
  }>;
};

export type IdealLine = {
  name: string;
  category: string;
  qty: number;
  unit: string;
  amount: number;
  buysPerMonth: number;
  monthsPresent?: number;
  windowMonths?: number;
};

export function tripLineTotal(trip: TripLike | null) {
  return (trip?.items || []).reduce((s, i) => s + (Number(i.amount) || 0), 0);
}

export function tripTicketTotal(trip: TripLike | null) {
  const ticket = Number(trip?.receipt?.ticketTotal);
  return Number.isFinite(ticket) && ticket > 0 ? ticket : null;
}

/** Gasto pagado: ticket si existe; si no, suma de líneas. El hueco no se reparte. */
export function tripPaidTotal(trip: TripLike | null) {
  return tripTicketTotal(trip) ?? tripLineTotal(trip);
}

export function tripReconcile(trip: TripLike | null) {
  const cart = tripLineTotal(trip);
  const ticket = tripTicketTotal(trip);
  const paid = ticket ?? cart;
  const gap = ticket == null ? 0 : ticket - cart;
  return { cart, ticket, paid, gap };
}

export function isStatsTrip(trip: TripLike | null) {
  if (!trip) return false;
  if (trip.status && trip.status !== 'closed') return false;
  if (trip.voided || trip.excludeFromStats) return false;
  return true;
}

export function spentTotal(trips: TripLike[]) {
  return trips.filter(isStatsTrip).reduce((s, t) => s + tripPaidTotal(t), 0);
}

export function unreconciledTotal(trips: TripLike[]) {
  return trips.filter(isStatsTrip).reduce((s, t) => s + Math.abs(tripReconcile(t).gap), 0);
}

export function categoryBreakdown(trip: TripLike | null): Record<string, number> {
  const map: Record<string, number> = {};
  for (const it of trip?.items || []) {
    const k = it.category || 'otros';
    map[k] = (map[k] || 0) + (Number(it.amount) || 0);
  }
  return map;
}

export function aggregateCategories(trips: TripLike[]) {
  const map: Record<string, number> = {};
  for (const t of trips) {
    for (const [k, v] of Object.entries(categoryBreakdown(t))) {
      map[k] = (map[k] || 0) + v;
    }
  }
  return map;
}

export function categoryBars(
  trips: TripLike[],
  catalog: Array<{ id: string; label: string; emoji: string }> = CATEGORIES,
) {
  const totals = aggregateCategories(trips);
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const ids = new Set([...byId.keys(), ...Object.keys(totals)]);
  return [...ids]
    .map((id) => {
      const meta = byId.get(id) || { id, label: id, emoji: '🧺' };
      const amount = totals[id] || 0;
      return {
        id,
        label: meta.label,
        emoji: meta.emoji,
        amount,
        pct: Math.round((amount / sum) * 100),
      };
    })
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export function lastDelta(history: Array<{ unitPrice: number }>) {
  if (!history || history.length < 2) return null;
  return history[history.length - 1].unitPrice - history[history.length - 2].unitPrice;
}

/** Puntos SVG polyline viewBox 0..100 × 0..56 */
export function sparkPoints(history: Array<{ unitPrice: number }>) {
  const vals = history.map((h) => h.unitPrice);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  return vals
    .map((v, i) => {
      const x = (i / Math.max(vals.length - 1, 1)) * 100;
      const y = 50 - ((v - min) / span) * 42;
      return `${x},${y}`;
    })
    .join(' ');
}

function comparableUnitPrice(point: ProductLike['priceHistory'][number]) {
  const unit = point.unit || 'und';
  const qty = Number(point.qty) || 0;
  const amount = point.amount != null ? Number(point.amount) : Number(point.unitPrice) * qty;
  if (!Number.isFinite(amount) || amount <= 0 || qty <= 0) return null;
  const packQty = Number(point.packQty);
  const packUnit = point.packUnit || '';
  const discrete = unit === 'und' || unit === 'paq' || unit === 'bolsa' || unit === 'cubeta' || unit === 'botella' || unit === 'lata';
  if (discrete && packQty > 0 && packUnit) {
    const content = qty * packQty;
    if (packUnit === 'kg' || packUnit === 'g' || packUnit === 'lb') {
      const kg = convertQty(content, packUnit, 'kg');
      if (kg && kg > 0) return { unit: 'kg', price: roundCop(amount / kg) };
    }
    if (packUnit === 'lt' || packUnit === 'ml') {
      const lt = convertQty(content, packUnit, 'lt');
      if (lt && lt > 0) return { unit: 'lt', price: roundCop(amount / lt) };
    }
  }
  if (unit === 'kg' || unit === 'lb' || unit === 'g') {
    const kg = convertQty(qty, unit, 'kg');
    if (kg && kg > 0) return { unit: 'kg', price: roundCop(amount / kg) };
  }
  if (unit === 'lt' || unit === 'ml') {
    const lt = convertQty(qty, unit, 'lt');
    if (lt && lt > 0) return { unit: 'lt', price: roundCop(amount / lt) };
  }
  return { unit, price: roundCop(amount / qty) };
}

export function priceChangePct(from: number, to: number) {
  if (!Number.isFinite(from) || from === 0 || !Number.isFinite(to)) return null;
  return Math.round(((to - from) / from) * 10000) / 100;
}

/** Agrupa presentaciones del mismo producto: “cafe 500 g” y “cafe 1 kg”. Conserva “x30”. */
export function productFamilyKey(name: string) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+\d+(?:[.,]\d+)?\s*(kg|g|ml|lt|lb)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function productsWithSparks(products: Record<string, ProductLike>, limit = 8) {
  const groups = new Map<string, ProductLike>();
  for (const p of Object.values(products)) {
    const key = productFamilyKey(p.name) || p.name;
    const prev = groups.get(key);
    if (!prev) {
      groups.set(key, { ...p, name: key, priceHistory: [...(p.priceHistory || [])] });
      continue;
    }
    prev.priceHistory.push(...(p.priceHistory || []));
  }
  return [...groups.values()]
    .map((p) => {
      const ordered = [...(p.priceHistory || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      const series = ordered
        .map((h) => {
          const point = comparableUnitPrice(h);
          return point ? { ...point, date: h.date } : null;
        })
        .filter((x): x is { unit: string; price: number; date: string | undefined } => x != null);
      if (series.length < 2) return null;
      const unit = series[series.length - 1].unit;
      const same = series.filter((s) => s.unit === unit);
      if (same.length < 2) return null;
      const history = same.map((s) => ({ unitPrice: s.price, date: s.date }));
      const steps = same.slice(1).map((point, i) => ({
        from: same[i].price,
        to: point.price,
        pct: priceChangePct(same[i].price, point.price),
      }));
      return {
        name: p.name,
        category: p.category,
        unit,
        unitPrice: same[same.length - 1].price,
        previousPrice: same[same.length - 2].price,
        delta: lastDelta(history),
        deltaPct: priceChangePct(same[same.length - 2].price, same[same.length - 1].price),
        overallPct: priceChangePct(same[0].price, same[same.length - 1].price),
        history,
        steps,
      };
    })
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, limit);
}

export type ShareBlurb = {
  /** Categoría #1 por gasto */
  topId: string;
  topAmount: number;
  /** Categoría #2 (si hay) */
  secondId: string | null;
  secondAmount: number;
};

/** Blurb dinámico: compara las 2 categorías con más plata (no fijo proteína/harinas). */
export function shareBlurb(catTotals: Record<string, number>): ShareBlurb | null {
  const rows = Object.entries(catTotals)
    .map(([id, amount]) => ({ id, amount: Number(amount) || 0 }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  if (!rows.length) return null;
  return {
    topId: rows[0].id,
    topAmount: rows[0].amount,
    secondId: rows[1]?.id ?? null,
    secondAmount: rows[1]?.amount ?? 0,
  };
}

function tripMonthKey(trip: TripLike) {
  return monthKeyBogota(trip.closedAt || trip.createdAt || undefined);
}

/** Gasto por mes (últimos `limit` meses con datos), orden cronológico. */
export function monthlySpendSeries(trips: TripLike[], limit = 6) {
  const map = new Map<string, number>();
  for (const t of trips) {
    const mk = tripMonthKey(t);
    if (!mk) continue;
    map.set(mk, (map.get(mk) || 0) + spentTotal([t]));
  }
  const keys = [...map.keys()].sort();
  const sliced = keys.slice(-limit);
  return sliced.map((key) => {
    const [y, m] = key.split('-').map(Number);
    const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('es-CO', {
      month: 'short',
      timeZone: 'America/Bogota',
    });
    return { key, label: label.replace('.', ''), value: map.get(key) || 0 };
  });
}

function monthKey(iso?: string) {
  return monthKeyBogota(iso);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || 0;
}

function completeMonthWindow(now: Date) {
  const keys: string[] = [];
  let key = previousMonthKey(monthKeyBogota(now) || '');
  while (key && keys.length < 3) {
    keys.unshift(key);
    key = previousMonthKey(key);
  }
  return keys;
}

function basketPoint(point: ProductLike['priceHistory'][number]) {
  const unit = point.unit || 'und';
  const qty = Number(point.qty) || 0;
  const amount = point.amount != null ? Number(point.amount) : Number(point.unitPrice) * qty;
  if (!Number.isFinite(amount) || amount <= 0 || qty <= 0) return null;
  if (unit === 'g' || unit === 'kg' || unit === 'lb') {
    const kg = convertQty(qty, unit, 'kg');
    if (!kg) return null;
    return { qty: kg, unit: 'kg', price: roundCop(amount / kg) };
  }
  if (unit === 'ml' || unit === 'lt') {
    const lt = convertQty(qty, unit, 'lt');
    if (!lt) return null;
    return { qty: lt, unit: 'lt', price: roundCop(amount / lt) };
  }
  return { qty, unit, price: roundCop(amount / qty) };
}

/**
 * Canasta habitual: últimos 3 meses completos.
 * Recurrente si aparece en al menos 2. Cantidad = mediana mensual, con ceros.
 * Precio = último unitario comparable de la unidad de venta.
 */
export function idealMonthlyMarket(
  products: Record<string, ProductLike>,
  limit = 12,
  now: Date = new Date(),
): { items: IdealLine[]; total: number; monthsSampled: number; productCount: number; ready: boolean; limited: boolean } {
  const window = completeMonthWindow(now);
  const bought = new Set<string>();
  const rows: IdealLine[] = [];

  const families = new Map<string, ProductLike>();
  for (const p of Object.values(products)) {
    const key = productFamilyKey(p.name) || p.name;
    const prev = families.get(key);
    if (!prev) families.set(key, { ...p, name: key, priceHistory: [...(p.priceHistory || [])] });
    else prev.priceHistory.push(...(p.priceHistory || []));
  }

  for (const p of families.values()) {
    const hist = [...(p.priceHistory || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const monthly = new Map<string, { qty: number; unit: string }>();
    let last: { qty: number; unit: string; price: number } | null = null;
    for (const h of hist) {
      const mk = monthKey(h.date);
      const point = basketPoint(h);
      if (!mk || !point || !window.includes(mk)) continue;
      bought.add(mk);
      const prev = monthly.get(mk);
      if (!prev) monthly.set(mk, { qty: point.qty, unit: point.unit });
      else if (prev.unit === point.unit) prev.qty += point.qty;
      last = point;
    }
    const present = window.filter((mk) => monthly.has(mk)).length;
    if (present < 2 || !last) continue;
    const quantities = window.map((mk) => monthly.get(mk)?.qty || 0);
    const qty = Math.round(median(quantities) * 1000) / 1000;
    if (qty <= 0 || last.price <= 0) continue;
    rows.push({
      name: p.name,
      category: p.category || 'otros',
      qty,
      unit: last.unit,
      amount: roundCop(qty * last.price),
      buysPerMonth: present,
      monthsPresent: present,
      windowMonths: window.length,
    });
  }

  rows.sort((a, b) => b.amount - a.amount);
  const monthsSampled = bought.size;
  const ready = monthsSampled >= 3;
  const items = ready ? rows.slice(0, limit) : [];
  return {
    items,
    total: items.reduce((s, i) => s + i.amount, 0),
    monthsSampled,
    productCount: items.length,
    ready,
    limited: monthsSampled > 0 && monthsSampled < 3,
  };
}

export function monthlySpendSummary(
  trips: TripLike[],
  monthlyBudget: number,
  monthKeyValue: string,
  now: Date = new Date(),
) {
  const rows = trips.filter((t) => isStatsTrip(t) && tripMonthKey(t) === monthKeyValue);
  const paid = rows.reduce((s, t) => s + tripPaidTotal(t), 0);
  const cart = rows.reduce((s, t) => s + tripLineTotal(t), 0);
  const gap = rows.reduce((s, t) => s + Math.abs(tripReconcile(t).gap), 0);
  const budget = Number(monthlyBudget) || 0;
  return {
    monthKey: monthKeyValue,
    purchases: rows.length,
    paid,
    cart,
    gap,
    budget,
    available: budget - paid,
    incomplete: isCurrentMonthBogota(monthKeyValue, now),
  };
}

export function monthOverMonth(trips: TripLike[], monthKeyValue: string, now: Date = new Date()) {
  const current = monthlySpendSummary(trips, 0, monthKeyValue, now);
  const prevKey = previousMonthKey(monthKeyValue);
  if (!prevKey) return null;
  const prev = monthlySpendSummary(trips, 0, prevKey, now);
  if (!prev.purchases && !current.purchases) return null;
  const diff = current.paid - prev.paid;
  const pct = prev.paid ? Math.round((diff / prev.paid) * 10000) / 100 : null;
  return {
    current,
    previous: prev,
    diff,
    pct,
    comparable: !current.incomplete && !prev.incomplete,
  };
}
