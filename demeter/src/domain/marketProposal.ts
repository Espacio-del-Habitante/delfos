import {
  convertFoodQty,
  FOOD_GROUPS,
  foldFood,
  foodCategory,
  foodGroup,
  foodKey,
  hasFoodWord,
  historicalEstimate,
  isRealClosedTrip,
  normalizeUnit,
  normalizedPurchase,
  positiveNumber,
  type FoodGroup,
} from './food';
import { defaultFoodProfile, foodConflict, validateProfile, type FoodProfile, type ProposalItem } from './planning';
import type { TripLike } from './stats';

/** Cantidades orientativas por persona y semana. c: económico, e: fácil, p: proteína. */
const CATALOG: Array<[string, number, string, string, string]> = [
  ['Huevos', 6, 'und', 'proteina', 'cep'],
  ['Arroz', 0.5, 'kg', 'granos', 'ce'],
  ['Papa', 1, 'kg', 'verduras', 'c'],
  ['Leche', 1, 'lt', 'lacteos', 'cep'],
  ['Lentejas', 0.25, 'kg', 'granos', 'cp'],
  ['Banano', 5, 'und', 'frutas', 'ce'],
  ['Pechuga de pollo', 0.5, 'kg', 'proteina', 'ep'],
  ['Tomate', 0.5, 'kg', 'verduras', 'ce'],
  ['Cebolla', 0.4, 'kg', 'verduras', 'c'],
  ['Aceite de oliva', 0.15, 'lt', 'otros', 'e'],
  ['Zanahoria', 0.4, 'kg', 'verduras', 'c'],
  ['Yogur', 0.5, 'lt', 'lacteos', 'ep'],
  ['Avena', 0.25, 'kg', 'granos', 'cep'],
  ['Frijoles', 0.25, 'kg', 'granos', 'cp'],
  ['Tofu', 0.3, 'kg', 'otros', 'ep'],
  ['Manzana', 4, 'und', 'frutas', 'e'],
  ['Queso campesino', 0.25, 'kg', 'lacteos', 'ep'],
  ['Atún', 2, 'lata', 'proteina', 'cep'],
  ['Tilapia', 0.4, 'kg', 'proteina', 'ep'],
  ['Harina de maíz', 0.5, 'kg', 'harinas', 'ce'],
  ['Garbanzos', 0.25, 'kg', 'granos', 'cp'],
  ['Bebida de soya', 1, 'lt', 'bebidas', 'ep'],
  ['Pasta', 0.5, 'kg', 'harinas', 'ce'],
  ['Pan', 1, 'paq', 'harinas', 'ce'],
  ['Naranja', 4, 'und', 'frutas', 'ce'],
  ['Plátano', 3, 'und', 'verduras', 'c'],
  ['Espinaca', 0.25, 'kg', 'verduras', 'e'],
  ['Carne molida', 0.4, 'kg', 'proteina', 'ep'],
  ['Aguacate', 2, 'und', 'frutas', 'e'],
  ['Brócoli', 0.3, 'kg', 'verduras', ''],
  ['Quinua', 0.25, 'kg', 'granos', 'ep'],
  ['Lechuga', 1, 'und', 'verduras', 'e'],
  ['Pimentón', 2, 'und', 'verduras', ''],
  ['Ajo', 1, 'und', 'verduras', 'c'],
  ['Limón', 4, 'und', 'frutas', 'ce'],
  ['Fresas', 0.25, 'kg', 'frutas', 'e'],
  ['Papaya', 1, 'und', 'frutas', 'e'],
  ['Pepino', 2, 'und', 'verduras', 'e'],
  ['Yuca', 0.5, 'kg', 'verduras', 'c'],
  ['Champiñones', 0.25, 'kg', 'verduras', 'e'],
  ['Salmón', 0.3, 'kg', 'proteina', 'p'],
  ['Maíz', 0.3, 'kg', 'granos', 'ce'],
  ['Café', 0.1, 'kg', 'bebidas', 'ce'],
  ['Sal', 0.05, 'kg', 'otros', 'ce'],
  ['Almendras', 0.1, 'kg', 'snacks', 'ep'],
  ['Maní', 0.1, 'kg', 'snacks', 'cep'],
  ['Miel', 0.1, 'kg', 'otros', 'e'],
  ['Chocolate', 0.1, 'kg', 'snacks', ''],
];

export type MarketFood = {
  name: string;
  qty: number;
  unit: string;
  category: string;
  tags: string;
  frequency: number;
  known: boolean;
};

const DISCRETE = new Set(['und', 'paq', 'lata', 'bolsa', 'cubeta', 'botella']);

function singulars(term: string): string[] {
  const t = foldFood(term);
  const out = new Set([t, foodKey(t)]);
  if (t.endsWith('ces')) out.add(`${t.slice(0, -3)}z`);
  if (t.endsWith('es')) out.add(t.slice(0, -2));
  if (t.endsWith('s')) out.add(t.slice(0, -1));
  return [...out].filter(Boolean).map(foodKey);
}

const CATALOG_KEYS = new Map(CATALOG.map((f) => [foodKey(f[0]), f]));

export function proposalKey(name: string): string {
  const key = foodKey(name);
  if (CATALOG_KEYS.has(key)) return key;
  for (const v of singulars(key)) if (CATALOG_KEYS.has(v)) return v;
  return key;
}

export function proposalGroup(item: Pick<ProposalItem, 'name' | 'category'>): FoodGroup {
  const group = foodGroup(item.category);
  if (group === 'otros' && ['aceite de oliva', 'sal', 'miel', 'azucar', 'panela', 'vinagre', 'aceite vegetal'].includes(proposalKey(item.name))) {
    return 'despensa';
  }
  return group;
}

export function initialMarketProfile(shopProfile?: string): FoodProfile {
  const profile = defaultFoodProfile();
  if (shopProfile === 'fitness') profile.diet = 'proteina';
  return profile;
}

function restrictionTerms(term: string): string[] {
  let t = foldFood(term)
    .replace(/^(?:alergia|alergico|alergica|intolerancia|intolerante)\s+(?:a\s+(?:la|los|las|el)\s+|a\s+|al\s+)/, '')
    .replace(/^(?:el|la|los|las)\s+/, '');
  if (['leche de vaca', 'proteina de la leche', 'proteina lactea', 'proteinas de la leche'].includes(t)) t = 'leche';
  if (['nueces de arbol', 'frutos secos de arbol'].includes(t)) t = 'frutos secos';
  if (t === 'frutos de mar') t = 'mariscos';
  const variants = singulars(t);
  // Conserva el término original y añade su forma singular para cubrir plurales.
  return [...new Set([foldFood(term), ...variants])].filter(Boolean);
}

function customRules(profile: FoodProfile) {
  if (profile.diet !== 'personalizada') return { excluded: [] as string[], preferred: '' };
  const text = foldFood(profile.customDiet);
  const excluded: string[] = [];
  const preferred = text.replace(
    /(?:^|[^a-z])(?:sin|evitar|evito|no como|no consumo|no me gustan|no me gusta|alergia a|alergia al|alergico a|alergica a|alergico al|alergica al)\s+([^,;.\n]+)/g,
    (_match, phrase: string) => {
      for (const part of phrase.split(/\s+(?:y|ni|e)\s+/)) {
        const p = part.trim();
        if (p) excluded.push(p);
      }
      return ' ';
    },
  );
  return { excluded, preferred };
}

export function marketFoodConflict(profile: FoodProfile | null | undefined, name: string) {
  if (!profile) return null;
  const key = proposalKey(name);
  const custom = customRules(profile);
  const expand = (terms: string[]) => [...new Set(terms.flatMap(restrictionTerms))];
  const declared = profile.restrictions === 'declared';
  const normalized: FoodProfile = {
    ...profile,
    restrictions: declared || custom.excluded.length ? 'declared' : profile.restrictions,
    allergies: declared ? expand(profile.allergies) : [],
    intolerances: declared ? expand(profile.intolerances) : [],
    avoids: expand([...(declared ? profile.avoids : []), ...custom.excluded]),
    dislikes: declared ? expand(profile.dislikes) : [],
  };
  return foodConflict(normalized, [name, key]);
}

function closedHistory(trips: TripLike[]) {
  return trips
    .filter(isRealClosedTrip)
    .sort((a, b) => String(b.closedAt || b.createdAt || '').localeCompare(String(a.closedAt || a.createdAt || '')));
}

export function availableMarketFoods(profile: FoodProfile, trips: TripLike[]): MarketFood[] {
  const factor = (profile.people * profile.days) / 7;
  const foods = new Map<string, MarketFood>();
  for (const [name, qty, unit, category, tags] of CATALOG) {
    foods.set(proposalKey(name), {
      name,
      qty: scaleQuantity(qty * factor, unit),
      unit,
      category,
      tags,
      frequency: 0,
      known: true,
    });
  }

  const strict =
    (profile.restrictions === 'declared' && (profile.allergies.length > 0 || profile.intolerances.length > 0)) ||
    profile.diet === 'vegana' ||
    profile.diet === 'vegetariana' ||
    (profile.diet === 'personalizada' && /vegan|vegetarian/.test(foldFood(profile.customDiet)));

  for (const trip of closedHistory(trips)) {
    const seen = new Set<string>();
    for (const item of trip.items || []) {
      const name = String(item.name || '').trim();
      if (!name || name.length > 100 || item.category === 'aseo') continue;
      const key = proposalKey(name);
      if (!key) continue;
      const existing = foods.get(key);
      if (existing) {
        if (!seen.has(key)) existing.frequency++;
        seen.add(key);
        continue;
      }
      // ponytail: sin composición conocida, los productos históricos ajenos al catálogo se omiten ante restricciones estrictas.
      if (strict) continue;
      const normalized = normalizedPurchase(item);
      if (!normalized) continue;
      const category = foodCategory(name, item.category);
      if (category === 'aseo') continue;
      foods.set(key, {
        name,
        qty: scaleQuantity(normalized.qty * (profile.days / 7), normalized.unit),
        unit: normalized.unit,
        category,
        tags: '',
        frequency: 1,
        known: false,
      });
      seen.add(key);
    }
  }
  return [...foods.values()].filter((f) => !marketFoodConflict(profile, f.name));
}

function scaleQuantity(value: number, unit: string) {
  const n = Math.min(100000, value);
  if (DISCRETE.has(unit)) return Math.max(1, Math.ceil(n - 1e-9));
  if (unit === 'g' || unit === 'ml') return Math.max(1, Math.round(n));
  return Math.max(0.01, Math.round(n * 100) / 100);
}

export function validProposalQuantity(qty: unknown, unit: unknown): qty is number {
  const u = normalizeUnit(unit);
  if (!u || positiveNumber(qty, 100000) == null) return false;
  return !DISCRETE.has(u) || Number.isInteger(qty);
}

function makeItem(food: MarketFood, qty = food.qty, unit = food.unit): ProposalItem {
  return {
    id: `p_${proposalKey(food.name).replace(/[^a-z0-9]+/g, '-')}`,
    name: food.name,
    qty,
    unit,
    category: food.category,
  };
}

/** Precio calculado únicamente desde compras reales comparables. */
export function proposalEstimate(trips: TripLike[], item: Pick<ProposalItem, 'name' | 'qty' | 'unit'>): number | null {
  const key = proposalKey(item.name);
  const comparable = trips.map((trip) => ({
    ...trip,
    items: (trip.items || []).map((i) => ({ ...i, name: proposalKey(i.name || '') })),
  }));
  return historicalEstimate(comparable, key, item.qty, item.unit);
}

export function proposalTotals(items: ProposalItem[], trips: TripLike[]) {
  let known = 0;
  let pending = 0;
  for (const item of items) {
    const price = proposalEstimate(trips, item);
    if (price == null) pending++;
    else known += price;
  }
  return { known, pending };
}

export function adjustProposalToBudget(items: ProposalItem[], budget: number | null, trips: TripLike[]): ProposalItem[] {
  if (budget == null) return items.map((i) => ({ ...i }));
  const total = proposalTotals(items, trips).known;
  if (total <= budget) return items.map((i) => ({ ...i }));
  const ratio = budget / total;
  const out: ProposalItem[] = [];
  for (const item of items) {
    if (proposalEstimate(trips, item) == null) {
      out.push({ ...item });
      continue;
    }
    const precision = DISCRETE.has(item.unit) || item.unit === 'g' || item.unit === 'ml' ? 1 : 1000;
    const qty = Math.floor(item.qty * ratio * precision + 1e-9) / precision;
    if (qty > 0) out.push({ ...item, qty });
  }
  // El redondeo de precios puede dejar una diferencia; retira desde el final.
  for (let i = out.length - 1; i >= 0 && proposalTotals(out, trips).known > budget; i--) {
    if (proposalEstimate(trips, out[i]) != null) out.splice(i, 1);
  }
  return out;
}

export function localMarketProposal(profile: FoodProfile, trips: TripLike[]): ProposalItem[] {
  if (profile.style === 'habitual' && !availableMarketFoods(profile, trips).some((f) => f.frequency > 0)) {
    return localMarketProposal({ ...profile, style: 'economico' }, trips);
  }
  const available = availableMarketFoods(profile, trips);
  const { preferred } = customRules(profile);
  const easy = profile.diet === 'facil' || profile.style === 'facil';
  const score = (f: MarketFood) => {
    let s = 0;
    if (preferred && singulars(f.name).some((n) => hasFoodWord(preferred, n))) s += 100;
    if (profile.style === 'habitual' && f.frequency > 0) s += 50 + Math.min(f.frequency, 20);
    if (profile.diet === 'proteina' && f.tags.includes('p')) s += 12;
    if (easy && f.tags.includes('e')) s += 10;
    if (profile.style === 'economico' && f.tags.includes('c')) s += 10;
    return s;
  };
  const ranked = available
    .map((f, index) => ({ f, index, score: score(f) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.f);

  const limit = profile.style === 'economico' ? 9 : profile.style === 'variado' ? 15 : 12;
  const chosen: MarketFood[] = [];
  const add = (f: MarketFood) => {
    if (chosen.length < limit && !chosen.includes(f)) chosen.push(f);
  };

  if (profile.style === 'habitual') {
    for (const f of ranked) if (f.frequency > 0) add(f);
  }
  for (const f of ranked) if (score(f) >= 100) add(f);

  const cycle: FoodGroup[] = ['carnes', 'granos', 'frutas', 'frutas', 'lacteos', 'frutas', 'despensa'];
  while (chosen.length < limit && chosen.length < ranked.length) {
    const before = chosen.length;
    for (const group of cycle) {
      const next = ranked.find((f) => proposalGroup(f) === group && !chosen.includes(f));
      if (next) add(next);
    }
    if (chosen.length === before) {
      for (const f of ranked) add(f);
      break;
    }
  }
  return adjustProposalToBudget(chosen.map((f) => makeItem(f)), profile.budget, trips);
}

function categoryValid(value: unknown, food: MarketFood): boolean {
  if (typeof value !== 'string') return false;
  const c = foldFood(value);
  if (c === food.category) return true;
  const group = proposalGroup(food);
  const display = FOOD_GROUPS.find((g) => foldFood(g.id) === c || foldFood(g.label) === c);
  if (display) return display.id === group;
  return false;
}

/** Rechaza toda la respuesta si un producto incumple el contrato. */
export function parseMarketProposal(raw: string, profile: FoodProfile, trips: TripLike[]): ProposalItem[] | null {
  let data: unknown;
  try {
    const text = String(raw || '').trim();
    const fence = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    data = JSON.parse(fence ? fence[1] : text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const items = (data as Record<string, unknown>).items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) return null;

  const available = new Map(availableMarketFoods(profile, trips).map((f) => [proposalKey(f.name), f]));
  const seen = new Set<string>();
  const out: ProposalItem[] = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
    const item = rawItem as Record<string, unknown>;
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100) return null;
    const key = proposalKey(item.name);
    if (marketFoodConflict(profile, item.name)) return null;
    const food = available.get(key);
    if (!food) return null;
    if (seen.has(key)) return null;
    if (typeof item.unit !== 'string') return null;
    const unit = normalizeUnit(item.unit);
    if (!unit || !validProposalQuantity(item.qty, unit)) return null;
    const converted = convertFoodQty(item.qty, unit, food.unit);
    if (converted == null || (DISCRETE.has(food.unit) && !Number.isInteger(converted))) return null;
    const minimum = DISCRETE.has(food.unit) ? 1 : food.unit === 'g' || food.unit === 'ml' ? 1 : 0.001;
    const maximum = Math.max(
      food.qty * 4,
      DISCRETE.has(food.unit) ? 6 : food.unit === 'g' || food.unit === 'ml' ? 500 : 1,
    );
    if (converted < minimum || converted > maximum) return null;
    if (!categoryValid(item.category, food)) return null;
    if (marketFoodConflict(profile, food.name)) return null;
    seen.add(key);
    // Solo copia campos permitidos: cualquier precio del modelo se descarta.
    out.push(makeItem(food, item.qty, unit));
  }
  return out;
}

export function validMarketProfile(value: unknown): FoodProfile | null {
  const profile = validateProfile(value);
  if (!profile) return null;
  if (profile.budget != null && profile.budget < 1) return null;
  if (profile.diet !== 'personalizada') profile.customDiet = '';
  return profile;
}
