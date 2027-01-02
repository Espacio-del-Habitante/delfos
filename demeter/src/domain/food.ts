import { categorizeProduct, CATEGORIES } from './categories';
import { productFamilyKey, type TripLike } from './stats';
import { UNITS } from './units';

export function foldFood(value: unknown) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasFoodWord(text: string, word: string) {
  const t = foldFood(text);
  const w = foldFood(word);
  if (!w) return false;
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${esc}(?:s|es)?(?:$|[^a-z0-9])`).test(t);
}

const ALIASES: Record<string, string> = {
  gr: 'g', gramo: 'g', gramos: 'g',
  kilo: 'kg', kilos: 'kg', kilogramo: 'kg', kilogramos: 'kg',
  libra: 'lb', libras: 'lb',
  l: 'lt', litro: 'lt', litros: 'lt',
  mililitro: 'ml', mililitros: 'ml',
  unidad: 'und', unidades: 'und', u: 'und',
  paquete: 'paq', paquetes: 'paq',
  latas: 'lata', bolsas: 'bolsa', cubetas: 'cubeta', botellas: 'botella',
};

export function normalizeUnit(unit: unknown): string | null {
  const raw = foldFood(unit).replace(/\.$/, '');
  const u = ALIASES[raw] || raw;
  return UNITS.some((x) => x.id === u) ? u : null;
}

const MASS: Record<string, number> = { kg: 1, g: 0.001, lb: 0.45359237 };
const VOLUME: Record<string, number> = { lt: 1, ml: 0.001 };

/** Conversión sin redondeo intermedio. No convierte masa a volumen. */
export function convertFoodQty(qty: number, from: string, to: string): number | null {
  const a = normalizeUnit(from);
  const b = normalizeUnit(to);
  if (!a || !b || !Number.isFinite(qty)) return null;
  if (a === b) return qty;
  if (MASS[a] && MASS[b]) return (qty * MASS[a]) / MASS[b];
  if (VOLUME[a] && VOLUME[b]) return (qty * VOLUME[a]) / VOLUME[b];
  return null;
}

export function baseUnit(unit: string) {
  const u = normalizeUnit(unit);
  if (!u) return null;
  if (MASS[u]) return 'kg';
  if (VOLUME[u]) return 'lt';
  return u;
}

const FOOD_ALIASES: Record<string, string> = {
  yogurt: 'yogur',
  banana: 'banano',
  bananas: 'banano',
  bananos: 'banano',
  huevo: 'huevos',
  'pechuga pollo': 'pechuga de pollo',
  pechuga: 'pechuga de pollo',
  'arroz blanco': 'arroz',
  'arroz crudo': 'arroz',
  tomates: 'tomate',
  papas: 'papa',
  cebollas: 'cebolla',
  zanahorias: 'zanahoria',
  lenteja: 'lentejas',
  garbanzo: 'garbanzos',
  espinacas: 'espinaca',
};

/** Identidad conservadora: no mezcla crudo con cocido ni variedades distintas. */
export function foodKey(name: string) {
  const key = productFamilyKey(foldFood(name));
  return FOOD_ALIASES[key] || key;
}

export const FOOD_GROUPS = [
  { id: 'carnes', label: 'Carnes y huevos' },
  { id: 'frutas', label: 'Frutas y verduras' },
  { id: 'lacteos', label: 'Lácteos' },
  { id: 'granos', label: 'Granos' },
  { id: 'despensa', label: 'Despensa' },
  { id: 'otros', label: 'Otros' },
] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number]['id'];

export function foodGroup(category: string): FoodGroup {
  if (category === 'proteina') return 'carnes';
  if (category === 'frutas' || category === 'verduras') return 'frutas';
  if (category === 'lacteos') return 'lacteos';
  if (category === 'granos') return 'granos';
  if (category === 'harinas' || category === 'bebidas' || category === 'despensa') return 'despensa';
  return 'otros';
}

export function foodCategory(name: string, proposed?: unknown) {
  const known = categorizeProduct(name);
  if (known !== 'otros') return known;
  if (typeof proposed === 'string') {
    const p = foldFood(proposed);
    if (CATEGORIES.some((c) => c.id === p)) return p;
    const groups: Record<string, string> = {
      carnes: 'proteina', 'carnes y huevos': 'proteina',
      'frutas y verduras': 'verduras',
    };
    if (groups[p]) return groups[p];
  }
  return 'otros';
}

export function positiveNumber(value: unknown, max = 100000000): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) return null;
  return value;
}

/** Entrada del usuario: acepta coma decimal. Vacío o inválido => null. */
export function parseDecimal(text: string): number | null {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$|^\.\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Pesos: 22.400, $22.400, 22400 o 22400,50. */
export function parseMoney(text: string): number | null {
  let t = String(text ?? '').trim().replace(/\$|\s|cop/gi, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  return parseDecimal(t);
}

export type FoodItem = {
  name?: string;
  category?: string;
  amount?: number | null;
  qty?: number;
  unit?: string;
  packQty?: number | null;
  packUnit?: string | null;
  estimatedAmount?: number | null;
  needsReview?: boolean;
};

export function normalizedPurchase(item: FoodItem) {
  const qty = Number(item.qty);
  const unit = normalizeUnit(item.unit || 'und');
  if (!unit || !Number.isFinite(qty) || qty <= 0) return null;
  const packQty = Number(item.packQty);
  const packUnit = normalizeUnit(item.packUnit);
  if (packQty > 0 && packUnit && !MASS[unit] && !VOLUME[unit]) {
    const b = baseUnit(packUnit)!;
    return { qty: convertFoodQty(qty * packQty, packUnit, b)!, unit: b };
  }
  const b = baseUnit(unit)!;
  return { qty: convertFoodQty(qty, unit, b)!, unit: b };
}

export function isRealClosedTrip(trip: TripLike) {
  return trip.status === 'closed' && !trip.voided && !trip.excludeFromStats;
}

/** Último precio real comparable de compras finalizadas. Ignora estimaciones. */
export function historicalEstimate(trips: TripLike[], name: string, qty: number, unit: string): number | null {
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const key = foodKey(name);
  const ordered = trips
    .filter(isRealClosedTrip)
    .sort((a, b) => String(b.closedAt || b.createdAt || '').localeCompare(String(a.closedAt || a.createdAt || '')));
  for (const trip of ordered) {
    const items = [...(trip.items || [])].reverse() as FoodItem[];
    for (const item of items) {
      if (foodKey(item.name || '') !== key || item.needsReview) continue;
      const amount = Number(item.amount);
      if (item.amount == null || !Number.isFinite(amount) || amount <= 0) continue;
      const direct = convertFoodQty(qty, unit, item.unit || 'und');
      if (direct != null && Number(item.qty) > 0) {
        const estimate = Math.round((amount / Number(item.qty)) * direct);
        return estimate > 0 ? estimate : null;
      }
      const bought = normalizedPurchase(item);
      if (!bought) continue;
      const wanted = convertFoodQty(qty, unit, bought.unit);
      if (wanted == null || bought.qty <= 0) continue;
      const estimate = Math.round((amount / bought.qty) * wanted);
      return estimate > 0 ? estimate : null;
    }
  }
  return null;
}
