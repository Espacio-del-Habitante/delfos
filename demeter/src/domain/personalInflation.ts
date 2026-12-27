import { monthKeyBogota, nextMonthKey, previousMonthKey } from './dates';
import { foldFood, foodKey, isRealClosedTrip, normalizedPurchase, normalizeUnit, type FoodItem } from './food';
import { productFamilyKey, type TripLike } from './stats';

export type InflationTrip = Omit<TripLike, 'items'> & {
  id?: string;
  storeName?: string;
  items?: FoodItem[];
};

export type InflationPurchase = {
  key: string;
  name: string;
  originalName: string;
  date: string;
  month: string;
  storeName: string;
  qty: number;
  unit: string;
  amount: number;
  price: number;
};

type Aggregate = {
  key: string;
  name: string;
  originalName: string;
  unit: string;
  qty: number;
  amount: number;
  recordedAmount: number;
};

type Month = {
  key: string;
  products: Map<string, Aggregate>;
  invalidLines: number;
  recordedAmount: number;
};

export type InflationProduct = {
  key: string;
  name: string;
  originalName: string;
  unit: string;
  qty: number;
  basePrice: number;
  currentPrice: number;
  baseCost: number;
  currentCost: number;
  difference: number;
  pct: number;
};

export type ExcludedInflationProduct = {
  key: string;
  name: string;
  originalName: string;
  unit: string;
  reason: 'base' | 'current' | 'both';
};

export type InflationComparison = {
  baseMonth: string;
  month: string;
  incomplete: boolean;
  status: 'ready' | 'base' | 'insufficient';
  products: InflationProduct[];
  excluded: ExcludedInflationProduct[];
  comparedCount: number;
  totalCount: number;
  coveragePct: number;
  baseCoveragePct: number | null;
  invalidLines: number;
  baseCost: number | null;
  currentCost: number | null;
  difference: number | null;
  pct: number | null;
};

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

const SIZE_SUFFIX = /\s+(\d+(?:[.,]\d+)?)\s*(kg|g|ml|lt|lb)\s*$/i;

function normalizeItem(item: FoodItem) {
  const unit = normalizeUnit(item.unit || 'und');
  if (!unit || !positive(item.qty)) return null;
  let input = item;
  if (!['kg', 'g', 'lb', 'lt', 'ml'].includes(unit)) {
    if (item.packQty != null) {
      // Mercado muestra el contenido sin unidad como unidades.
      const packUnit = item.packUnit || 'und';
      if (!positive(item.packQty) || !normalizeUnit(packUnit)) return null;
      input = { ...item, packUnit };
    } else {
      // foodKey elimina el tamaño del nombre; se usa para no comparar presentaciones distintas.
      const match = foldFood(item.name).match(SIZE_SUFFIX);
      if (match) {
        const packQty = Number(match[1].replace(',', '.'));
        if (!positive(packQty)) return null;
        input = { ...item, packQty, packUnit: match[2] };
      }
    }
  }
  const normalized = normalizedPurchase(input);
  return normalized && positive(normalized.qty) ? normalized : null;
}

function valid(product: Aggregate | undefined): product is Aggregate {
  return Boolean(product && product.qty > 0 && product.amount > 0);
}

function compare(base: Month, current: Month, nowMonth: string): InflationComparison {
  const products: InflationProduct[] = [];
  const excluded: ExcludedInflationProduct[] = [];
  const keys = new Set([...base.products.keys(), ...current.products.keys()]);

  for (const key of keys) {
    const a = base.products.get(key);
    const b = current.products.get(key);
    if (valid(a) && valid(b)) {
      const basePrice = a.amount / a.qty;
      const currentPrice = b.amount / b.qty;
      const baseCost = a.qty * basePrice;
      const currentCost = a.qty * currentPrice;
      products.push({
        key,
        name: a.name,
        originalName: a.originalName,
        unit: a.unit,
        qty: a.qty,
        basePrice,
        currentPrice,
        baseCost,
        currentCost,
        difference: currentCost - baseCost,
        pct: ((currentPrice - basePrice) / basePrice) * 100,
      });
    } else {
      const p = (a || b)!;
      excluded.push({
        key,
        name: p.name,
        originalName: p.originalName,
        unit: p.unit,
        reason: !valid(a) && !valid(b) ? 'both' : !valid(a) ? 'base' : 'current',
      });
    }
  }

  products.sort((a, b) => b.difference - a.difference || a.name.localeCompare(b.name, 'es'));
  const isBase = base.key === current.key;
  const sumBase = products.reduce((sum, p) => sum + p.baseCost, 0);
  const sumCurrent = products.reduce((sum, p) => sum + p.currentCost, 0);
  const ready = !isBase && products.length > 0 && sumBase > 0 && Number.isFinite(sumBase) && Number.isFinite(sumCurrent);

  return {
    baseMonth: base.key,
    month: current.key,
    incomplete: current.key === nowMonth || base.key === nowMonth,
    status: isBase ? 'base' : ready ? 'ready' : 'insufficient',
    products: isBase ? [] : products,
    excluded: isBase ? [] : excluded,
    comparedCount: isBase ? 0 : products.length,
    totalCount: keys.size,
    coveragePct: !isBase && keys.size ? (products.length / keys.size) * 100 : 0,
    baseCoveragePct: !isBase && base.recordedAmount > 0 ? (sumBase / base.recordedAmount) * 100 : null,
    invalidLines: base.invalidLines + (isBase ? 0 : current.invalidLines),
    baseCost: ready ? sumBase : null,
    currentCost: ready ? sumCurrent : null,
    difference: ready ? sumCurrent - sumBase : null,
    pct: ready ? ((sumCurrent - sumBase) / sumBase) * 100 : null,
  };
}

/** Índice personal de canasta fija. Los precios mensuales son promedios ponderados por cantidad. */
export function personalInflation(
  trips: InflationTrip[],
  options: { baseMonth?: string | null; month?: string | null; range?: 1 | 3 | 6 | 'all'; now?: Date } = {},
) {
  const nowMonth = monthKeyBogota(options.now || new Date()) || '';
  const months = new Map<string, Month>();
  const history: InflationPurchase[] = [];

  const ordered = trips
    .filter((trip) => trip && isRealClosedTrip(trip))
    .map((trip) => ({ trip, date: trip.closedAt || trip.createdAt || '' }))
    .filter(({ date }) => {
      const month = monthKeyBogota(date);
      return Boolean(month && month <= nowMonth);
    })
    .sort((a, b) => {
      const time = (date: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00-05:00` : date).getTime();
      return time(a.date) - time(b.date);
    });

  for (const { trip, date } of ordered) {
    const monthKey = monthKeyBogota(date)!;
    let month = months.get(monthKey);
    if (!month) {
      month = { key: monthKey, products: new Map(), invalidLines: 0, recordedAmount: 0 };
      months.set(monthKey, month);
    }
    for (const item of trip.items || []) {
      if (!item) continue;
      const originalName = String(item.name || '').trim();
      const family = foodKey(originalName);
      const normalized = normalizeItem(item);
      const unit = normalized?.unit || normalizeUnit(item.unit || 'und') || String(item.unit || 'und');
      const key = JSON.stringify([family, unit]);
      const name = originalName.replace(SIZE_SUFFIX, '').trim() || originalName;
      let product = month.products.get(key);
      if (!product) {
        product = { key, name, originalName, unit, qty: 0, amount: 0, recordedAmount: 0 };
        month.products.set(key, product);
      }
      if (positive(item.amount)) {
        product.recordedAmount += item.amount;
        month.recordedAmount += item.amount;
      }
      if (!family || !normalized || !positive(item.amount) || item.needsReview) {
        month.invalidLines += 1;
        continue;
      }
      product.qty += normalized.qty;
      product.amount += item.amount;
      history.push({
        key,
        name,
        originalName,
        date,
        month: monthKey,
        storeName: trip.storeName || '',
        qty: normalized.qty,
        unit,
        amount: item.amount,
        price: item.amount / normalized.qty,
      });
    }
  }

  const keys = [...months.keys()].sort();
  let start = '';
  const last = keys.at(-1);
  if (last && options.range && options.range !== 'all') {
    start = last;
    for (let i = 0; i < options.range; i++) start = previousMonthKey(start) || start;
  }
  const candidates = keys.filter((key) => key >= start);
  const defaultBase =
    candidates.find((key) => [...months.get(key)!.products.values()].some(valid)) ||
    candidates[0] ||
    null;
  const baseKey =
    options.baseMonth && months.has(options.baseMonth) && options.baseMonth !== keys.at(-1)
      ? options.baseMonth
      : defaultBase;
  const base = baseKey ? months.get(baseKey)! : null;
  const series: InflationComparison[] = [];
  if (base && last) {
    for (let key: string | null = base.key; key && key <= last; key = nextMonthKey(key)) {
      const month = months.get(key) || { key, products: new Map<string, Aggregate>(), invalidLines: 0, recordedAmount: 0 };
      series.push(compare(base, month, nowMonth));
    }
  }
  const comparisons = series.filter((point) => point.month !== baseKey);
  const selected =
    comparisons.find((point) => point.month === options.month) ||
    comparisons.at(-1) ||
    null;

  return {
    periods: keys.map((key) => ({ key, incomplete: key === nowMonth })),
    baseMonth: baseKey,
    baseIncomplete: baseKey === nowMonth,
    selected,
    series,
    history,
  };
}

/** Busca el nombre exacto que StatsScreen usa para abrir su historial. */
export function statsHistoryName(
  rows: Array<{ name: string; unit: string }>,
  product: { originalName: string; unit: string },
) {
  const family = productFamilyKey(product.originalName);
  return rows.find((row) => row.name === family && row.unit === product.unit)?.name || null;
}
