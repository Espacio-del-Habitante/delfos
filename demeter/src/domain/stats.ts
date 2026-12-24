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

/** Paleta verde MercApp + acentos legibles en charts. */
export const CHART_PALETTE = [
  '#1b7a4a',
  '#3d9b6c',
  '#86efac',
  '#14532d',
  '#0f766e',
  '#65a30d',
  '#15803d',
  '#4ade80',
  '#166534',
  '#a3e635',
];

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

export function productsWithSparks(products: Record<string, ProductLike>, limit = 8) {
  return Object.values(products)
    .map((p) => {
      const series = (p.priceHistory || [])
        .map((h) => comparableUnitPrice(h))
        .filter((x): x is { unit: string; price: number } => Boolean(x));
      if (series.length < 2) return null;
      const unit = series[series.length - 1].unit;
      const same = series.filter((s) => s.unit === unit);
      if (same.length < 2) return null;
      const history = same.map((s) => ({ unitPrice: s.price }));
      return {
        name: p.name,
        category: p.category,
        unit,
        unitPrice: same[same.length - 1].price,
        delta: lastDelta(history),
        deltaPct: priceChangePct(same[same.length - 2].price, same[same.length - 1].price),
        history,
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

function modeQtyUnit(hist: ProductLike['priceHistory']) {
  const counts = new Map<string, { n: number; qty: number; unit: string }>();
  for (const h of hist) {
    const qty = Number(h.qty) || 1;
    const unit = h.unit || 'und';
    const k = `${qty}|${unit}`;
    const prev = counts.get(k);
    if (prev) prev.n += 1;
    else counts.set(k, { n: 1, qty, unit });
  }
  let best = { n: 0, qty: 1, unit: 'und' };
  for (const row of counts.values()) {
    if (row.n >= best.n) best = row;
  }
  return { qty: best.qty, unit: best.unit };
}

function lastUnitPrice(hist: ProductLike['priceHistory']) {
  for (let i = hist.length - 1; i >= 0; i--) {
    const p = Number(hist[i].unitPrice);
    if (Number.isFinite(p) && p > 0) return p;
    const amt = Number(hist[i].amount);
    const qty = Number(hist[i].qty) || 1;
    if (Number.isFinite(amt) && amt > 0 && qty > 0) return amt / qty;
  }
  return 0;
}

function roundQty(q: number, unit: string) {
  if (!Number.isFinite(q) || q <= 0) return 0;
  const discrete = unit === 'und' || unit === 'paq' || unit === 'lata' || unit === 'bolsa';
  if (discrete) return Math.max(1, Math.round(q));
  return Math.round(q * 10) / 10;
}

/**
 * Mercado ideal mensual a partir del historial de productos.
 * Frecuencia = compras / meses distintos observados (mín. 1).
 * Cantidad típica = moda de qty+unidad; precio = último unitario > 0.
 */
export function idealMonthlyMarket(
  products: Record<string, ProductLike>,
  limit = 12,
): { items: IdealLine[]; total: number; monthsSampled: number; productCount: number; ready: boolean } {
  const rows: IdealLine[] = [];
  const allMonths = new Set<string>();

  for (const p of Object.values(products)) {
    const hist = p.priceHistory || [];
    if (!hist.length) continue;
    for (const h of hist) {
      const mk = monthKey(h.date);
      if (mk) allMonths.add(mk);
    }
    const months = Math.max(
      1,
      new Set(hist.map((h) => monthKey(h.date)).filter(Boolean)).size,
    );
    const buysPerMonth = hist.length / months;
    const { qty, unit } = modeQtyUnit(hist);
    const unitPrice = lastUnitPrice(hist);
    const monthlyQty = roundQty(qty * buysPerMonth, unit);
    if (monthlyQty <= 0 || unitPrice <= 0) continue;
    const amount = Math.round(unitPrice * monthlyQty);
    rows.push({
      name: p.name,
      category: p.category || 'otros',
      qty: monthlyQty,
      unit,
      amount,
      buysPerMonth: Math.round(buysPerMonth * 10) / 10,
    });
  }

  rows.sort((a, b) => b.amount - a.amount);
  const monthsSampled = allMonths.size;
  if (monthsSampled < 3) {
    return { items: [], total: 0, monthsSampled, productCount: 0, ready: false };
  }
  const items = rows.slice(0, limit);
  const total = items.reduce((s, i) => s + i.amount, 0);
  return {
    items,
    total,
    monthsSampled,
    productCount: rows.length,
    ready: true,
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
