import { availableExpiryBatches, expiryBatchAmounts, localDate, type ExpiryTrip } from './expiry';
import {
  convertFoodQty,
  foldFood,
  foodCategory,
  foodGroup,
  foodKey,
  hasFoodWord,
  isRealClosedTrip,
  normalizeUnit,
  positiveNumber,
  type FoodGroup,
  type FoodItem,
} from './food';
import { LOCAL_RECIPES, ingredientIdentity } from './meals';
import { roundCop } from './money';
import { NUTRITION } from './nutritionData';
import {
  customFoodRules,
  defaultFoodProfile,
  foodConflict,
  foodSingulars,
  validateProfile,
  type ExpiryBatch,
  type FoodConflict,
  type FoodProfile,
  type MealSlot,
  type ProposalItem,
  type StructuredRecipe,
} from './planning';
import { describeProduct, isMeasuredUnit, samePresentation, type ProductLine } from './productModel';
import { EXTRA_MEALS, PROPOSAL_FOODS, SUBSTITUTE_ROLES, type CatalogFood, type Presentation } from './proposalCatalog';
import {
  validateProposalOptions,
  type PantryItem,
  type ProposalMeal,
  type ProposalOptions,
  type HabitConfidence,
  type ProposalMode,
  type ProposalPlan,
  type ProposalUse,
  type Variety,
} from './proposalPlan';
import type { TripLike } from './stats';
import { inferPackFromText } from './units';

export type { Presentation } from './proposalCatalog';

/** Comidas distintas por momento del día. */
export const VARIETY_COUNT: Record<Variety, number> = { baja: 2, media: 4, alta: 6 };
// ponytail: un precio de más de 90 días se trata como estimado; podría depender de la categoría.
export const STALE_PRICE_DAYS = 90;

const DISCRETE = new Set(['und', 'paq', 'lata', 'bolsa', 'cubeta', 'botella']);
const DAY = 86400000;
const round = (n: number) => Math.round(n * 1000) / 1000;
const clean = (name: unknown) => foldFood(name).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Catálogo ----------

const INDEX = new Map<string, CatalogFood>();
const EXACT = new Set<string>();
for (const food of PROPOSAL_FOODS) {
  for (const alias of [food.name, ...food.aliases]) {
    const key = clean(alias);
    if (!INDEX.has(key)) INDEX.set(key, food);
  }
  EXACT.add(clean(food.name));
}
// Sinónimos del mismo producto; los demás alias son variedades o cortes.
for (const s of ['huevo', 'yogurt', 'banana', 'aceite', 'pechuga', 'pechuga pollo', 'pechugas pollo', 'pechugas de pollo', 'arroz blanco', 'lenteja', 'frijol', 'garbanzo', 'quinoa', 'fresa', 'almendra', 'champinon', 'arvejas', 'auyama', 'espagueti', 'espaguetis', 'spaghetti', 'queso fresco', 'arepas de maiz', 'arepa de maiz', 'tortilla de maiz', 'leche de soya', 'leche de arroz', 'maiz']) EXACT.add(s);

function lookupExact(name: string): { food: CatalogFood; key: string } | null {
  const key = clean(name).replace(/\s+(?:crud[oa]s?|sec[oa]s?|cocid[oa]s?)$/, '');
  for (const k of [key, ...foodSingulars(key), key.replace(/^([a-z]+?)e?s /, '$1 '), key.replace(/^([a-z]+?)s /, '$1 ')]) {
    const food = INDEX.get(k);
    if (food) return { food, key: k };
  }
  return null;
}

export function catalogFood(name: string): CatalogFood | null {
  return lookupExact(name)?.food || null;
}

// Productos compuestos o distintos que empiezan igual que un ingrediente.
const OTHER_PRODUCT = /\b(res|cerdo|pollo|condensada|polvo|coco|almendra|crema|parmesano|mozzarella|arbol|bono|chocolate|galleta|salsa|pasta de|chips|frit[ao]s?|congelad[ao]|sabor|bebida|avena|soya|soja|mani|oliva|griego|achocolatad[ao]|infantil|perro|gato|corporal|jabon|shampoo|caldo|sopa|harina|pan|atun|integral|light|sin|tocinetas?|tocino|chicharron|costillas?|salchichas?|chorizo|nuggets|apanad[oa]|alitas|menudencias|higado|caldo|cubos?|sazonador|condimento|vinagre|cafe|te|aromati\w*)\b/;
const PREFIXES = [...INDEX.keys()].filter((k) => k.length > 3 && !['carne', 'pollo', 'pescado', 'col', 'chuleta', 'muchacho', 'posta', 'maiz', 'chocolate'].includes(k))
  .sort((a, b) => b.length - a.length);

/** Reconoce compras con marca o variedad: «café sello rojo», «fríjol calima». */
function matchPurchase(name: string): { food: CatalogFood; exact: boolean } | null {
  const stripped = clean(String(name || '').replace(/(?:x\s*|\*)?\d+(?:[.,]\d+)?\s*(?:kg|kilos?|g|gr|gramos?|lb|libras?|ml|lt|l|litros?|und|unidades)\b/gi, ' '));
  const direct = lookupExact(stripped);
  if (direct) {
    const canonical = clean(direct.food.name);
    return { food: direct.food, exact: EXACT.has(direct.key) || foodSingulars(direct.key).includes(canonical) };
  }
  for (const prefix of PREFIXES) {
    const rest = stripped.startsWith(`${prefix} `) ? stripped.slice(prefix.length) : null;
    if (rest == null) continue;
    const food = INDEX.get(prefix)!;
    const blocked = rest.match(OTHER_PRODUCT);
    if (blocked && !(food.role === 'proteina' && /res|cerdo|pollo/.test(blocked[1]) && clean(food.name).includes(blocked[1]))
      && !(blocked[1] === 'sin' && /sin sal|sin azucar/.test(rest))) return null;
    return { food, exact: false };
  }
  return null;
}

export function proposalKey(name: string): string {
  const food = catalogFood(name);
  return food ? foldFood(food.name) : foodKey(name);
}

export function proposalGroup(item: Pick<ProposalItem, 'name' | 'category'>): FoodGroup {
  const group = foodGroup(item.category);
  if (group === 'otros' && ['aceite de oliva', 'sal', 'miel', 'azucar', 'panela', 'vinagre', 'aceite vegetal'].includes(proposalKey(item.name))) {
    return 'despensa';
  }
  return group;
}

export function initialMarketProfile(): FoodProfile {
  return defaultFoodProfile();
}

export function validMarketProfile(value: unknown): FoodProfile | null {
  const profile = validateProfile(value);
  if (!profile) return null;
  if (profile.budget != null && profile.budget < 1) return null;
  if (profile.diet !== 'personalizada') profile.customDiet = '';
  return profile;
}

/** «sin gluten y lactosa» en preferencias personalizadas también es restricción estricta. */
function strictProfile(profile: FoodProfile): FoodProfile {
  if (!profile.customDiet) return profile;
  const { excluded } = customFoodRules(profile);
  if (!excluded.length) return profile;
  const declared = profile.restrictions === 'declared';
  return {
    ...profile,
    restrictions: 'declared',
    allergies: [...(declared ? profile.allergies : []), ...excluded],
    intolerances: declared ? profile.intolerances : [],
    avoids: declared ? profile.avoids : [],
    dislikes: declared ? profile.dislikes : [],
  };
}

function conflictOf(profile: FoodProfile | null | undefined, texts: string[]): FoodConflict | null {
  if (!profile) return null;
  const direct = foodConflict(profile, texts);
  if (direct || !profile.customDiet) return direct;
  const strict = foodConflict(strictProfile(profile), texts);
  return strict ? { kind: 'avoid', term: strict.term } : null;
}

function foodTexts(name: string) {
  const food = matchPurchase(name)?.food;
  return food ? [name, food.name, ...food.contains] : [name];
}

export function marketFoodConflict(profile: FoodProfile | null | undefined, name: string) {
  return conflictOf(profile, foodTexts(name));
}

export function validProposalQuantity(qty: unknown, unit: unknown): qty is number {
  const u = normalizeUnit(unit);
  if (!u || positiveNumber(qty, 100000) == null) return false;
  return !DISCRETE.has(u) || Number.isInteger(qty);
}

// ---------- Conversión ----------

/** Convierte a la unidad base del ingrediente. `assumed` indica una equivalencia aproximada. */
function toBase(food: CatalogFood, qty: number, unit: string): { qty: number; assumed: boolean } | null {
  const u = normalizeUnit(unit);
  if (!u || !(qty > 0)) return null;
  const direct = convertFoodQty(qty, u, food.base);
  if (direct != null) return { qty: direct, assumed: false };
  if (isMeasuredUnit(u) && food.base !== 'und') {
    // Aceites, yogur y leche: las recetas los pesan y se compran por volumen.
    const other = convertFoodQty(qty, u, food.base === 'ml' ? 'g' : 'ml');
    return other == null ? null : { qty: other, assumed: true };
  }
  if (food.base === 'und' && isMeasuredUnit(u)) {
    const grams = convertFoodQty(qty, u, 'g');
    const each = food.name === 'Huevos' ? 50 : food.name === 'Arepa' ? 90 : 30;
    return grams == null ? null : { qty: grams / each, assumed: true };
  }
  if (u === 'und') {
    const one = food.options.find((o) => o.unit === 'und');
    return one ? { qty: qty * one.size, assumed: true } : null;
  }
  if (u === 'cubeta' && food.name === 'Huevos') return { qty: qty * 30, assumed: true };
  if (u === 'lata' && food.options[0].unit === 'lata') return { qty: qty * food.options[0].size, assumed: true };
  return null;
}

function cookedRatio(name: string) {
  const base = ingredientIdentity({ name, state: 'crudo' });
  const entries = NUTRITION.filter((e) => ingredientIdentity({ name: e.aliases[0].replace(/\s+cocid[oa]s?$/, ''), state: 'crudo' }) === base);
  const raw = entries.find((e) => e.state === 'crudo');
  const cooked = entries.find((e) => e.state === 'cocido');
  // El cambio de peso al cocinar se deduce de la densidad energética USDA.
  return raw && cooked && raw.kcal100g > 0 ? cooked.kcal100g / raw.kcal100g : null;
}

// ---------- Comidas ----------

export type MealOption = Omit<ProposalMeal, 'slot' | 'times'> & { slots: MealSlot[]; steps?: string[]; saved?: boolean };

function mergeIngredients(list: Array<{ name: string; qty: number }>) {
  const out = new Map<string, number>();
  for (const i of list) out.set(i.name, (out.get(i.name) || 0) + i.qty);
  return [...out].map(([name, qty]) => ({ name, qty: round(qty) }));
}

function fromRecipe(r: StructuredRecipe, saved = false): MealOption | null {
  const ingredients: Array<{ name: string; qty: number }> = [];
  for (const i of r.ingredients) {
    if (clean(i.name) === 'agua') continue;
    const food = catalogFood(i.name);
    if (!food) return null;
    const amount = toBase(food, i.qty / r.servings, i.unit);
    if (!amount) return null;
    let qty = amount.qty;
    if (ingredientIdentity(i).endsWith('|cocido')) {
      const ratio = cookedRatio(i.name.replace(/\s+cocid[oa]s?$/i, ''));
      if (ratio == null) return null;
      qty *= ratio;
    }
    if (qty < 0.1 || qty > 1500) return null;
    ingredients.push({ name: food.name, qty });
  }
  if (!ingredients.length) return null;
  // Una preparación de más de una hora no es un desayuno práctico.
  const slots = !saved && r.minutes > 60 && r.slots.length > 1 ? r.slots.filter((x) => x !== 'desayuno') : r.slots;
  return { id: r.id, title: r.title, minutes: r.minutes, slots, ingredients: mergeIngredients(ingredients), steps: [...r.steps, r.description || ''], ...(saved ? { saved } : {}) };
}

const BUILTIN_MEALS: MealOption[] = [
  ...EXTRA_MEALS.map(([id, title, minutes, slots, list]): MealOption => ({
    id: `m-${id}`, title, minutes, slots,
    ingredients: list.split(', ').map((part) => {
      const at = part.lastIndexOf(' ');
      return { name: part.slice(0, at), qty: Number(part.slice(at + 1)) };
    }),
  })),
  ...LOCAL_RECIPES.map((r) => fromRecipe(r)).filter((m): m is MealOption => !!m),
];
// Intercala ambas fuentes para que las recetas de «Planear mis comidas» también entren.
BUILTIN_MEALS.splice(0, BUILTIN_MEALS.length, ...BUILTIN_MEALS
  .map((m, i) => ({ m, k: i < EXTRA_MEALS.length ? i / EXTRA_MEALS.length : (i - EXTRA_MEALS.length) / LOCAL_RECIPES.length + 0.01 }))
  .sort((a, b) => a.k - b.k).map((x) => x.m));

function mealConflict(profile: FoodProfile | null | undefined, meal: { title: string; ingredients: Array<{ name: string }>; steps?: string[] }) {
  return conflictOf(profile, [meal.title, ...meal.ingredients.flatMap((i) => foodTexts(i.name)), ...(meal.steps || [])]);
}

const MAIN_ROLES = ['proteina', 'legumbre', 'queso', 'yogur', 'desayuno', 'cereal', 'tuberculo', 'pan', 'fruta', 'snack', 'verdura'];
function mainFood(meal: { ingredients: Array<{ name: string }> }) {
  const foods = meal.ingredients.map((i) => catalogFood(i.name)).filter((x): x is CatalogFood => !!x);
  for (const role of MAIN_ROLES) {
    const hit = foods.find((x) => x.role === role);
    if (hit) return hit.name;
  }
  return meal.ingredients[0]?.name || '';
}

// ---------- Historial y precios ----------

type Observation = {
  name: string;
  date: string;
  exact: boolean;
  amount: number;
  qty: number;
  unit: string;
  bulk: boolean;
  /** Contenido por empaque en unidad base. */
  size: number | null;
  packQty: number | null;
  packUnit: string | null;
  assumed: boolean;
  /** COP por unidad base. */
  rate: number | null;
};

export type PriceBook = { now: number; byKey: Map<string, Observation[]>; frequency: Map<string, number> };

type HistoryItem = FoodItem & Partial<ProductLine> & { expiryBatches?: ExpiryBatch[] };

function purchaseKey(name: string) {
  const m = matchPurchase(name);
  return m ? foldFood(m.food.name) : foodKey(name);
}

export function priceBook(trips: TripLike[], now: Date = new Date()): PriceBook {
  const book: PriceBook = { now: now.getTime(), byKey: new Map(), frequency: new Map() };
  const ordered = trips.filter(isRealClosedTrip)
    .sort((a, b) => String(b.closedAt || b.createdAt || '').localeCompare(String(a.closedAt || a.createdAt || '')));
  for (const trip of ordered) {
    const seen = new Set<string>();
    for (const item of [...((trip.items || []) as HistoryItem[])].reverse()) {
      const name = String(item.name || '').trim();
      if (!name || item.category === 'aseo') continue;
      const match = matchPurchase(name);
      const key = match ? foldFood(match.food.name) : foodKey(name);
      if (!seen.has(key)) book.frequency.set(key, (book.frequency.get(key) || 0) + 1);
      seen.add(key);
      if (item.needsReview) continue;
      let model = describeProduct({ ...item, name, qty: Number(item.qty) });
      const paid = model.totalPrice;
      if (paid == null || !(Number(item.qty) > 0)) continue;
      let assumed = false;
      if (!model.bulk && model.netContent == null) {
        const inferred = inferPackFromText(name);
        if (inferred) {
          model = describeProduct({ ...item, name, qty: Number(item.qty), packQty: inferred.qty, packUnit: inferred.unit });
          assumed = true;
        }
      }
      const qty = Number(item.qty);
      let size: number | null = null;
      let total: number | null = null;
      if (match) {
        const content = model.totalContent != null && model.totalContentUnit
          ? toBase(match.food, model.totalContent, model.totalContentUnit)
          : toBase(match.food, qty, model.purchaseUnit);
        if (content) {
          total = content.qty;
          assumed ||= content.assumed;
          if (!model.bulk) size = total / qty;
        }
      }
      const obs: Observation = {
        name, date: String(trip.closedAt || trip.createdAt || ''), exact: match ? match.exact : true,
        amount: paid, qty, unit: model.purchaseUnit, bulk: model.bulk, size,
        packQty: model.bulk ? null : model.netContent, packUnit: model.bulk ? null : model.contentUnit,
        assumed, rate: total ? paid / total : null,
      };
      const list = book.byKey.get(key);
      if (list) list.push(obs); else book.byKey.set(key, [obs]);
    }
  }
  return book;
}

export type PurchaseHabit = {
  key: string;
  name: string;
  category: string;
  purchases: number;
  recurrent: boolean;
  medianQty: number;
  unit: string;
  intervalDays: number | null;
  lastDate: string | null;
  lastPrice: number | null;
  qtyLow: number;
  qtyHigh: number;
  priceLow: number | null;
  priceHigh: number | null;
  confidence: HabitConfidence;
};

function medianOf(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Hábitos de compra. La frecuencia no se interpreta como consumo. */
export function purchaseHabits(book: PriceBook): PurchaseHabit[] {
  const out: PurchaseHabit[] = [];
  for (const [key, list] of book.byKey) {
    const rows = list.filter((o) => o.qty > 0);
    if (!rows.length) continue;
    const mid = medianOf(rows.map((o) => o.qty));
    const floor = Math.min(...rows.map((o) => o.qty));
    // Una compra muy por encima del resto no define la cantidad habitual.
    const kept = rows.length === 2 ? rows.filter((o) => o.qty <= floor * 3)
      : rows.length >= 3 ? rows.filter((o) => o.qty <= mid * 3) : rows;
    const use = kept.length ? kept : rows;
    const dates = [...new Set(use.map((o) => o.date.slice(0, 10)))].sort();
    const gaps: number[] = [];
    for (let i = 1; i < dates.length; i++) gaps.push((Date.parse(dates[i]) - Date.parse(dates[i - 1])) / DAY);
    const purchases = book.frequency.get(key) || dates.length;
    const recurrent = purchases >= 2;
    const qtys = use.map((o) => o.qty);
    const medianQty = medianOf(qtys);
    const spread = medianQty > 0 ? (Math.max(...qtys) - Math.min(...qtys)) / medianQty : 0;
    const prices = use.map((o) => o.amount).filter((n) => n > 0);
    const food = catalogFood(rows[0].name) || matchPurchase(rows[0].name)?.food;
    out.push({
      key,
      name: food?.name || rows[0].name,
      category: food?.category || 'otros',
      purchases,
      recurrent,
      medianQty: round(medianQty),
      unit: use[0].unit,
      intervalDays: gaps.length ? round(medianOf(gaps)) : null,
      lastDate: rows[0].date,
      lastPrice: rows[0].amount > 0 ? rows[0].amount : null,
      qtyLow: Math.min(...qtys),
      qtyHigh: Math.max(...qtys),
      priceLow: prices.length ? Math.min(...prices) : null,
      priceHigh: prices.length ? Math.max(...prices) : null,
      confidence: !recurrent ? 'low' : purchases >= 4 && spread <= 0.5 ? 'high' : 'medium',
    });
  }
  return out;
}

export function historyReady(trips: TripLike[], book: PriceBook = priceBook(trips)) {
  const closed = trips.filter(isRealClosedTrip).length;
  return closed >= 2 && purchaseHabits(book).filter((h) => h.recurrent).length >= 3;
}

export function horizonQty(habit: PurchaseHabit, days: number) {
  const span = habit.intervalDays && habit.intervalDays > 0 ? habit.intervalDays : 30;
  return habit.medianQty * (days / span);
}

/** Presupuesto de la propuesta, o el mensual prorrateado si el horizonte es de un mes. */
export function proposalBudgetRef(profile: Pick<FoodProfile, 'budget' | 'days'>, monthlyBudget = 0) {
  if (profile.budget != null && profile.budget > 0) return profile.budget;
  if (monthlyBudget > 0 && profile.days >= 28) return Math.round(monthlyBudget * profile.days / 30);
  return null;
}

export type PriceReason = 'antiguo' | 'presentacion' | 'variedad' | 'equivalencia';
export type ProposalPrice =
  | { kind: 'none'; amount: null }
  | {
    kind: 'historical' | 'estimated';
    amount: number;
    date: string;
    product: string;
    bought: { qty: number; unit: string; packQty: number | null; packUnit: string | null; amount: number };
    reasons: PriceReason[];
    range: [number, number] | null;
  };

const NO_PRICE: ProposalPrice = { kind: 'none', amount: null };

function cartPack(item: Pick<ProposalItem, 'unit' | 'usage'>) {
  const u = item.usage;
  if (!u || !DISCRETE.has(item.unit) || (item.unit === 'und' && u.base === 'und')) return {};
  if (u.base !== 'und' && u.size >= 1000) return { packQty: round(u.size / 1000), packUnit: u.base === 'g' ? 'kg' : 'lt' };
  return { packQty: round(u.size), packUnit: u.base as string };
}

/** Presentación que viaja al carrito. Las piezas sueltas de fruta o verdura van por unidad. */
export function proposalCartPack(item: Pick<ProposalItem, 'unit' | 'usage'>) {
  return item.unit === 'und' ? {} : cartPack(item);
}

function samePack(obs: Observation, item: Pick<ProposalItem, 'unit' | 'usage'>) {
  if (obs.assumed) return false;
  const bulk = isMeasuredUnit(item.unit);
  if (bulk || obs.bulk) return bulk && obs.bulk;
  if (obs.unit === 'und' && item.unit === 'und') return true;
  const pack = cartPack(item);
  return !!pack.packQty && !!obs.packQty && samePresentation(pack, obs);
}

export function proposalPrice(book: PriceBook, item: Pick<ProposalItem, 'name' | 'qty' | 'unit' | 'usage'>): ProposalPrice {
  if (!(item.qty > 0)) return NO_PRICE;
  const list = book.byKey.get(proposalKey(item.name));
  if (!list) return NO_PRICE;
  const priced: Array<{ obs: Observation; amount: number; reasons: PriceReason[] }> = [];
  for (const obs of list) {
    let amount: number | null = null;
    let same = false;
    if (item.usage && obs.rate != null) {
      amount = obs.rate * item.qty * item.usage.size;
      same = samePack(obs, item);
    } else if (!item.usage) {
      const direct = convertFoodQty(item.qty, item.unit, obs.unit);
      if (direct != null) {
        amount = (obs.amount / obs.qty) * direct;
        same = true;
      } else if (obs.packQty && obs.packUnit) {
        const wanted = convertFoodQty(item.qty, item.unit, obs.packUnit);
        if (wanted != null) amount = (obs.amount / (obs.qty * obs.packQty)) * wanted;
      }
    }
    if (amount == null || roundCop(amount) <= 0) continue;
    const reasons: PriceReason[] = [];
    const age = (book.now - Date.parse(obs.date)) / DAY;
    if (!(age <= STALE_PRICE_DAYS)) reasons.push('antiguo');
    if (obs.assumed) reasons.push('equivalencia');
    else if (!same) reasons.push('presentacion');
    if (!obs.exact) reasons.push('variedad');
    priced.push({ obs, amount: roundCop(amount), reasons });
  }
  if (!priced.length) return NO_PRICE;
  const best = priced.find((p) => !p.reasons.length) || priced.find((p) => !p.reasons.includes('antiguo')) || priced[0];
  const recent = priced.filter((p) => !p.reasons.includes('antiguo'));
  const pool = (recent.length ? recent : priced).slice(0, 6).map((p) => p.amount);
  const low = Math.min(...pool);
  const high = Math.max(...pool);
  const { obs } = best;
  return {
    kind: best.reasons.length ? 'estimated' : 'historical',
    amount: best.amount,
    date: obs.date,
    product: obs.name,
    bought: { qty: obs.qty, unit: obs.unit, packQty: obs.packQty, packUnit: obs.packUnit, amount: obs.amount },
    reasons: best.reasons,
    range: best.reasons.length && high > low ? [low, high] : null,
  };
}

const asBook = (source: TripLike[] | PriceBook) => (Array.isArray(source) ? priceBook(source) : source);

export function proposalEstimate(source: TripLike[] | PriceBook, item: Pick<ProposalItem, 'name' | 'qty' | 'unit' | 'usage'>): number | null {
  return proposalPrice(asBook(source), item).amount;
}

export type ProposalTotals = {
  known: number;
  pending: number;
  priced: number;
  estimated: number;
  /** Solo cuando todos los productos tienen precio. */
  total: number | null;
  budget: 'none' | 'within' | 'over' | 'unknown';
  difference: number;
};

export function proposalTotals(items: ProposalItem[], source: TripLike[] | PriceBook, budget: number | null = null): ProposalTotals {
  const book = asBook(source);
  let known = 0, pending = 0, estimated = 0;
  for (const item of items) {
    const price = proposalPrice(book, item);
    if (price.kind === 'none') pending++;
    else {
      known += price.amount;
      if (price.kind === 'estimated') estimated++;
    }
  }
  const total = pending === 0 && items.length ? known : null;
  const status = budget == null ? 'none' : known > budget ? 'over' : total != null ? 'within' : 'unknown';
  return { known, pending, priced: items.length - pending, estimated, total, budget: status, difference: budget == null ? 0 : budget - known };
}

// ---------- Presentaciones ----------

export function presentationsFor(name: string, book?: PriceBook): Presentation[] {
  const food = catalogFood(name);
  if (!food) return [];
  const options = [...food.options];
  for (const obs of book?.byKey.get(foldFood(food.name)) || []) {
    if (obs.bulk || obs.assumed || !obs.size || !obs.packQty || obs.unit === 'und') continue;
    const size = round(obs.size);
    if (size < food.options[0].size / 5 || size > food.options[food.options.length - 1].size * 5) continue;
    if (!options.some((o) => DISCRETE.has(o.unit) && Math.abs(o.size - size) <= size * 0.005)) options.push({ unit: obs.unit, size });
  }
  return options;
}

function stepOf(unit: string, name: string) {
  if (DISCRETE.has(unit)) return 1;
  return catalogFood(name)?.options.find((o) => o.unit === unit)?.step || (unit === 'g' || unit === 'ml' ? 50 : 0.25);
}

/** Unidades de compra necesarias para cubrir `need`. Tolera un faltante de hasta 5 % (máximo un cuarto de paso). */
export function purchaseQty(need: number, option: Presentation) {
  const step = option.step || 1;
  const wanted = need / option.size / step;
  const units = Math.ceil(wanted - Math.min(0.25, wanted * 0.05) - 1e-9);
  return round(Math.min(100000, Math.max(1, units) * step));
}

function choosePresentation(food: CatalogFood, need: number, book: PriceBook, days: number): Presentation {
  const options = presentationsFor(food.name, book);
  const bought = (book.byKey.get(foldFood(food.name)) || []).filter((o) => !o.assumed);
  let best = options[0];
  let bestScore = Infinity;
  options.forEach((o, index) => {
    const qty = purchaseQty(need, o);
    const waste = Math.max(0, qty * o.size - need) / need;
    // ponytail: equilibrio fijo entre sobrante y número de empaques.
    let score = waste * (food.perishable ? 1.5 : 0.6) + (o.step ? (index > 0 ? 0.8 : 0.15) : qty * 0.12) + index * 0.02;
    if (food.perishable && days > 7 && !o.step && o.size > (need / days) * 10) score += 0.5;
    if (bought.some((b) => (o.step ? b.bulk : b.size != null && Math.abs(b.size - o.size) <= o.size * 0.005))) score -= 0.3;
    if (score < bestScore) { best = o; bestScore = score; }
  });
  return best;
}

// ---------- Selección ----------

export type ProposalContext = { trips: TripLike[]; recipes?: StructuredRecipe[]; now?: Date; book?: PriceBook };

function context(ctx: ProposalContext) {
  const now = ctx.now || new Date();
  return { book: ctx.book || priceBook(ctx.trips, now), start: localDate(now) };
}

export function defaultProposalOptions(profile?: Pick<FoodProfile, 'style'> | null): ProposalOptions {
  return validateProposalOptions({ variety: profile?.style === 'economico' ? 'baja' : 'media', mode: 'planificado' });
}

/** Tope de repetición de una misma comida cuando el periodo pasa de una semana. */
export function mealRepeatCap(days: number) {
  return days <= 7 ? days : Math.max(2, Math.ceil(days / 7));
}

function rankedMeals(profile: FoodProfile, options: ProposalOptions, ctx: ProposalContext, book: PriceBook): MealOption[] {
  const saved = (ctx.recipes || []).map((r) => fromRecipe(r, true)).filter((m): m is MealOption => !!m);
  const savedIds = new Set(saved.map((m) => m.id));
  const pool = [...saved, ...BUILTIN_MEALS.filter((m) => !savedIds.has(m.id))].filter((m) => !mealConflict(profile, m));
  const { preferred } = customFoodRules(profile);
  const pantry = new Set(options.pantry.map((p) => proposalKey(p.name)));
  const easy = profile.diet === 'facil' || profile.style === 'facil';
  const hasHistory = PROPOSAL_FOODS.some((x) => book.frequency.has(foldFood(x.name)));
  const cheap = profile.style === 'economico' || (profile.style === 'habitual' && !hasHistory);
  const omnivore = !marketFoodConflict(profile, 'Leche') && !marketFoodConflict(profile, 'Huevos');
  const score = (m: MealOption) => {
    const foods = m.ingredients.map((i) => catalogFood(i.name)!);
    let s = m.saved ? 3 : 0;
    if (omnivore && !m.saved && foods.some((x) => ['Tofu', 'Bebida de soya', 'Bebida de arroz', 'Tortillas de maíz'].includes(x.name))) s -= 4;
    for (const x of foods) {
      const key = foldFood(x.name);
      if (preferred && [x.name, ...x.aliases].some((n) => hasFoodWord(preferred, n))) s += 20;
      if (pantry.has(key)) s += 3;
      if (profile.style === 'habitual') s += Math.min(book.frequency.get(key) || 0, 4);
    }
    if (cheap) s += (foods.filter((x) => x.cheap).length / foods.length) * 8 - foods.length * 0.3;
    if (easy) s -= m.minutes / 8;
    else if (m.minutes > 60) s -= 1;
    if (profile.diet === 'proteina') s += foods.some((x) => x.role === 'proteina') ? 6 : foods.some((x) => x.role === 'legumbre') ? 3 : 0;
    return s;
  };
  return pool.map((m, i) => ({ m, i, s: score(m) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.m);
}

export function availableMeals(profile: FoodProfile, options: ProposalOptions, ctx: ProposalContext) {
  return rankedMeals(profile, options, ctx, context(ctx).book);
}

export function availableFoodNames(profile: FoodProfile) {
  return PROPOSAL_FOODS.filter((x) => !marketFoodConflict(profile, x.name)).map((x) => x.name);
}

/** Desayunos y adicionales rotan menos que almuerzos y cenas. */
function targetCount(options: ProposalOptions, days: number, slot: MealSlot = 'almuerzo') {
  const count = VARIETY_COUNT[options.variety];
  return Math.min(slot === 'desayuno' || slot === 'adicional' ? Math.max(2, Math.ceil(count * 0.6)) : count, days);
}

/** Elige comidas penalizando repetir el ingrediente principal o la misma comida en otro momento. */
function pickMeals(ranked: MealOption[], slot: MealSlot, count: number, used: Map<string, number>, taken: Set<string>, chosen: MealOption[] = [], basket = new Set<string>()) {
  const out = [...chosen];
  const candidates = ranked.filter((m) => m.slots.includes(slot) && !out.some((c) => c.id === m.id));
  const rank = new Map(candidates.map((m, i) => [m.id, i]));
  while (out.length < count && candidates.length) {
    let best = 0;
    let bestScore = Infinity;
    candidates.forEach((m, i) => {
      // Compartir ingredientes aprovecha los empaques y acorta la lista.
      const fresh = m.ingredients.filter((x) => !basket.has(x.name)).length;
      const s = rank.get(m.id)! * 0.5 + fresh * 0.7 + (used.get(mainFood(m)) || 0) * 4 + (taken.has(m.id) ? 20 : 0);
      if (s < bestScore) { best = i; bestScore = s; }
    });
    const [m] = candidates.splice(best, 1);
    out.push(m);
    used.set(mainFood(m), (used.get(mainFood(m)) || 0) + 1);
    taken.add(m.id);
    for (const x of m.ingredients) basket.add(x.name);
  }
  return out;
}

function distribute(meals: MealOption[], slot: MealSlot, days: number): ProposalMeal[] {
  return meals.map((m, i) => ({
    id: m.id, title: m.title, slot, minutes: m.minutes,
    times: Math.floor(days / meals.length) + (i < days % meals.length ? 1 : 0),
    ingredients: m.ingredients.map((x) => ({ ...x })),
  }));
}

function schedule(profile: FoodProfile, options: ProposalOptions, ranked: MealOption[], picks?: Map<MealSlot, MealOption[]>) {
  const used = new Map<string, number>();
  const taken = new Set<string>();
  const basket = new Set<string>();
  const meals: ProposalMeal[] = [];
  // El almuerzo elige primero: es la comida principal.
  const order = [...options.slots].sort((a, b) => Number(b === 'almuerzo') - Number(a === 'almuerzo'));
  for (const slot of order) {
    const count = targetCount(options, profile.days, slot);
    const chosen = (picks?.get(slot) || []).slice(0, count);
    for (const m of chosen) {
      used.set(mainFood(m), (used.get(mainFood(m)) || 0) + 1);
      taken.add(m.id);
      for (const x of m.ingredients) basket.add(x.name);
    }
    meals.push(...distribute(pickMeals(ranked, slot, count, used, taken, chosen, basket), slot, profile.days));
  }
  return capMainFood(spreadRepeats(meals, profile, options, ranked), profile, options, ranked)
    .sort((a, b) => options.slots.indexOf(a.slot) - options.slots.indexOf(b.slot));
}

/** Pasa una vez de una comida a otra del mismo momento. Primero usa una comida ya elegida. */
function shiftOnce(
  meals: ProposalMeal[],
  from: ProposalMeal,
  profile: FoodProfile,
  ranked: MealOption[],
  accept: (meal: { ingredients: Array<{ name: string }> }) => boolean,
  room: (meal: ProposalMeal) => boolean,
) {
  const slotMeals = meals.filter((m) => m.slot === from.slot && m.times > 0);
  const host = slotMeals.filter((m) => m !== from && accept(m) && room(m)).sort((a, b) => a.times - b.times)[0];
  if (host) {
    from.times -= 1;
    host.times += 1;
    return true;
  }
  const used = new Set(slotMeals.map((m) => m.id));
  const alt = ranked.find((m) => m.slots.includes(from.slot) && !used.has(m.id) && !mealConflict(profile, m) && accept(m));
  if (!alt) return false;
  from.times -= 1;
  meals.push({
    id: alt.id, title: alt.title, slot: from.slot, times: 1, minutes: alt.minutes,
    ingredients: alt.ingredients.map((x) => ({ ...x })),
  });
  return true;
}

/** El mismo alimento principal no cubre más veces que el tope del periodo, aunque cambie de comida. */
function capMainFood(meals: ProposalMeal[], profile: FoodProfile, options: ProposalOptions, ranked: MealOption[]) {
  if (profile.days <= 7) return meals;
  const cap = mealRepeatCap(profile.days);
  const next = meals.map((m) => ({ ...m, ingredients: m.ingredients.map((i) => ({ ...i })) }));
  let guard = 0;
  while (guard++ < 80) {
    const counts = new Map<string, number>();
    for (const meal of next) counts.set(mainFood(meal), (counts.get(mainFood(meal)) || 0) + meal.times);
    const over = [...counts.entries()].find(([, n]) => n > cap)?.[0];
    if (!over) break;
    const target = next.filter((m) => mainFood(m) === over && m.times > 0).sort((a, b) => b.times - a.times)[0];
    if (!target) break;
    const moved = shiftOnce(next, target, profile, ranked,
      (m) => mainFood(m) !== over && (counts.get(mainFood(m)) || 0) < cap,
      (m) => m.times < cap);
    if (!moved) break;
  }
  return next.filter((m) => m.times > 0);
}

/**
 * Si una comida se repite más de lo que el periodo permite, pasa esas veces a otra comida.
 * Las cantidades se recalculan después, desde el plan nuevo.
 */
function spreadRepeats(meals: ProposalMeal[], profile: FoodProfile, options: ProposalOptions, ranked: MealOption[]) {
  if (profile.days <= 7) return meals;
  const cap = mealRepeatCap(profile.days);
  const next = meals.map((m) => ({ ...m, ingredients: m.ingredients.map((i) => ({ ...i })) }));
  for (const slot of options.slots) {
    let guard = 0;
    while (guard++ < 80) {
      const heavy = next.find((m) => m.slot === slot && m.times > cap);
      if (!heavy) break;
      const moved = shiftOnce(next, heavy, profile, ranked, (m) => mainFood(m) !== mainFood(heavy), (m) => m.times < cap)
        || shiftOnce(next, heavy, profile, ranked, () => true, (m) => m.times < cap);
      if (!moved) break;
    }
  }
  return next.filter((m) => m.times > 0);
}

// ---------- Consolidación ----------

const itemId = (name: string) => `p_${proposalKey(name).replace(/[^a-z0-9]+/g, '-')}`;

function stockFor(key: string, need: number, plan: ProposalPlan, days: number) {
  let covered = 0;
  const entries = plan.pantry.filter((p) => proposalKey(p.name) === key)
    .sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  for (const entry of entries) {
    // ponytail: consumo parejo; lo que vence solo cubre los días anteriores a su vencimiento.
    const usableDays = entry.expires ? Math.max(0, Math.min(days, Math.round((Date.parse(entry.expires) - Date.parse(plan.start)) / DAY) + 1)) : days;
    const limit = (need * usableDays) / days;
    covered += Math.max(0, Math.min(entry.qty ?? Infinity, limit - covered));
  }
  return round(covered);
}

function makeItem(food: CatalogFood, uses: ProposalUse[], plan: ProposalPlan, days: number, book: PriceBook, previous?: ProposalItem, replaced?: string): ProposalItem | null {
  const need = round(uses.reduce((s, u) => s + u.qty, 0));
  if (need <= 0) return null;
  const stock = stockFor(foldFood(food.name), need, plan, days);
  const missing = round(need - stock);
  if (missing <= 0.001) return null;
  const keep = previous?.usage;
  const option = keep ? { unit: previous!.unit, size: keep.size, ...(DISCRETE.has(previous!.unit) ? {} : { step: stepOf(previous!.unit, food.name) }) }
    : choosePresentation(food, missing, book, days);
  const edited = !!keep?.edited;
  const from = replaced || keep?.replaced;
  return {
    id: itemId(food.name),
    name: food.name,
    qty: edited ? previous!.qty : purchaseQty(missing, option),
    unit: option.unit,
    category: food.category,
    usage: {
      need, base: food.base, size: option.size, uses,
      ...(stock > 0 ? { stock } : {}),
      ...(food.perishable ? { perishable: true } : {}),
      ...(edited ? { edited: true } : {}),
      ...(from ? { replaced: from } : {}),
    },
  };
}

function usesOf(plan: ProposalPlan, people: number) {
  const out = new Map<string, ProposalUse[]>();
  for (const meal of plan.meals) {
    for (const i of meal.ingredients) {
      const list = out.get(i.name) || [];
      const qty = round(i.qty * people * meal.times);
      const same = list.find((u) => u.meal === meal.title);
      if (same) { same.times += meal.times; same.qty = round(same.qty + qty); }
      else list.push({ meal: meal.title, times: meal.times, qty });
      out.set(i.name, list);
    }
  }
  return out;
}

function consolidate(plan: ProposalPlan, profile: FoodProfile, book: PriceBook, previous: ProposalItem[] = []): ProposalItem[] {
  const before = new Map(previous.map((i) => [i.name, i]));
  const items: ProposalItem[] = [];
  for (const [name, uses] of usesOf(plan, profile.people)) {
    const food = catalogFood(name);
    const old = before.get(name);
    if (food) {
      const item = makeItem(food, uses, plan, profile.days, book, old);
      if (item) items.push(item);
    } else if (old?.usage) {
      items.push({ ...old, usage: { ...old.usage, need: round(uses.reduce((s, u) => s + u.qty, 0)), uses } });
    }
  }
  return items;
}

/** Ingredientes que la despensa cubre por completo. */
export function coveredByPantry(plan: ProposalPlan, profile: FoodProfile) {
  return [...usesOf(plan, profile.people)]
    .filter(([name, uses]) => {
      const need = round(uses.reduce((s, u) => s + u.qty, 0));
      return need - stockFor(proposalKey(name), need, plan, profile.days) <= 0.001;
    })
    .map(([name]) => name);
}

export type ProposalDraft = { items: ProposalItem[]; plan: ProposalPlan };

function markEstimated(items: ProposalItem[], estimated: boolean, book: PriceBook): ProposalItem[] {
  const habits = new Map(purchaseHabits(book).map((h) => [h.key, h]));
  return items.map((item) => {
    if (!item.usage) return item;
    const habit = habits.get(proposalKey(item.name));
    return {
      ...item,
      usage: {
        ...item.usage,
        ...(estimated ? { estimated: true } : {}),
        confidence: habit?.confidence || 'none',
        ...(habit ? { purchases: habit.purchases } : {}),
        ...(habit?.lastPrice != null ? { lastPrice: habit.lastPrice } : {}),
        ...(habit?.intervalDays != null ? { intervalDays: habit.intervalDays } : {}),
        ...(habit && habit.qtyHigh > habit.qtyLow ? { qtyLow: habit.qtyLow, qtyHigh: habit.qtyHigh } : {}),
      },
    };
  });
}

export function annotateProposal(items: ProposalItem[], trips: TripLike[], book: PriceBook = priceBook(trips)) {
  return markEstimated(items, !historyReady(trips, book), book);
}

function alignToHistory(plan: ProposalPlan, profile: FoodProfile, book: PriceBook, ranked: MealOption[]): ProposalPlan {
  const habits = purchaseHabits(book).filter((h) => h.recurrent && (h.confidence === 'medium' || h.confidence === 'high'));
  if (!habits.length) return plan;
  let meals = plan.meals.map((m) => ({ ...m, ingredients: m.ingredients.map((i) => ({ ...i })) }));
  for (let n = 0; n < 24; n++) {
    const draftPlan = { ...plan, meals };
    const items = consolidate(draftPlan, profile, book);
    const over = items.find((item) => {
      const habit = habits.find((h) => h.key === proposalKey(item.name));
      if (!habit || item.unit !== habit.unit) return false;
      const ceiling = horizonQty(habit, profile.days) * 1.25;
      return item.qty > ceiling && item.qty - ceiling >= 1;
    });
    if (!over) return { ...plan, meals };
    const target = meals.filter((m) => mainFood(m) === over.name && m.times > 1).sort((a, b) => b.times - a.times)[0];
    if (!target) return { ...plan, meals };
    const moved = shiftOnce(meals, target, profile, ranked, (m) => mainFood(m) !== over.name, () => true);
    if (!moved) return { ...plan, meals };
  }
  return { ...plan, meals };
}

function habitualQty(habit: PurchaseHabit, days: number) {
  const raw = horizonQty(habit, days);
  if (DISCRETE.has(habit.unit)) return Math.max(1, Math.ceil(raw - 1e-9));
  const step = habit.unit === 'kg' || habit.unit === 'lt' || habit.unit === 'lb' ? 0.25 : 1;
  return round(Math.max(step, Math.ceil(raw / step - 1e-9) * step));
}

function buildHabitual(profile: FoodProfile, options: ProposalOptions, ctx: ProposalContext): ProposalDraft {
  const { book, start } = context(ctx);
  if (!historyReady(ctx.trips, book)) {
    const planned = buildMarketProposal(profile, { ...options, mode: 'planificado' }, ctx);
    return { plan: { ...planned.plan, mode: 'habitual' }, items: markEstimated(planned.items, true, book) };
  }
  const items: ProposalItem[] = [];
  for (const habit of purchaseHabits(book)) {
    if (!habit.recurrent || marketFoodConflict(profile, habit.name)) continue;
    const pantry = options.pantry.find((p) => proposalKey(p.name) === habit.key);
    if (pantry && pantry.qty == null) continue;
    const food = catalogFood(habit.name);
    let qty = habitualQty(habit, profile.days);
    if (pantry?.qty) {
      const size = food?.options.find((o) => o.unit === habit.unit)?.size || food?.options[0]?.size || 1;
      qty = Math.max(0, qty - pantry.qty / size);
      qty = DISCRETE.has(habit.unit) ? Math.ceil(qty - 1e-9) : round(qty);
    }
    if (!(qty > 0)) continue;
    const option = food?.options.find((o) => o.unit === habit.unit) || food?.options[0];
    const size = option?.size || 1;
    const unit = option?.unit || habit.unit;
    items.push({
      id: itemId(habit.name),
      name: habit.name,
      qty,
      unit,
      category: habit.category,
      usage: {
        need: round(qty * size),
        base: food?.base || 'und',
        size,
        uses: [{ meal: 'Compra habitual', times: 1, qty: round(qty * size) }],
        confidence: habit.confidence,
        purchases: habit.purchases,
      },
    });
  }
  return { plan: { ...options, mode: 'habitual', start, meals: [] }, items: annotateProposal(items, ctx.trips, book) };
}

/** El presupuesto no interviene: las cantidades salen de personas, días, comidas y despensa. */
export function buildMarketProposal(profile: FoodProfile, input: Partial<ProposalOptions> | null | undefined, ctx: ProposalContext, picks?: Map<MealSlot, MealOption[]>): ProposalDraft {
  const options = validateProposalOptions({ ...defaultProposalOptions(profile), ...(input || {}) });
  if (options.mode === 'habitual') return buildHabitual(profile, options, ctx);
  const { book, start } = context(ctx);
  const ranked = rankedMeals(profile, options, ctx, book);
  let plan: ProposalPlan = { ...options, mode: 'planificado', start, meals: schedule(profile, options, ranked, picks) };
  plan = alignToHistory(plan, profile, book, ranked);
  return { plan, items: annotateProposal(consolidate(plan, profile, book), ctx.trips, book) };
}

export function localMarketProposal(profile: FoodProfile, trips: TripLike[], options?: Partial<ProposalOptions>): ProposalItem[] {
  return buildMarketProposal(profile, options, { trips }).items;
}

// ---------- Perecederos ----------

/** Cantidad para la primera semana cuando el periodo es más largo. */
export function weeklyQty(item: ProposalItem, days: number): number | null {
  if (!item.usage?.perishable || days <= 7) return null;
  const step = stepOf(item.unit, item.name);
  return round(Math.min(item.qty, Math.max(step, Math.ceil((item.qty * 7) / days / step - 1e-9) * step)));
}

// ---------- IA ----------

const RESTRICTIVE = /\b(deficit|perder peso|perdida de peso|bajar de peso|adelgaz\w*|ayuno\w*|dieta restrictiva|hipocaloric\w*|baja en calorias|bajo en calorias|kcal|calorias)\b/;
const SLOT_FACTOR: Record<MealSlot, number> = { desayuno: 0.8, almuerzo: 1, cena: 0.85, adicional: 0.6 };

export function proposalPromptInput(profile: FoodProfile, input: Partial<ProposalOptions> | null | undefined, ctx: ProposalContext) {
  const options = validateProposalOptions({ ...defaultProposalOptions(profile), ...(input || {}) });
  const { book } = context(ctx);
  const ranked = rankedMeals(profile, options, ctx, book).filter((m) => m.slots.some((s) => options.slots.includes(s)));
  const foods = availableFoodNames(profile);
  return {
    slots: options.slots,
    perSlot: targetCount(options, profile.days),
    meals: ranked.slice(0, 40).map((m) => ({ id: m.id, title: m.title, slots: m.slots.filter((s) => options.slots.includes(s)) })),
    ingredients: foods,
    pantry: options.pantry.map((p) => p.name),
    history: foods.filter((n) => book.frequency.has(foldFood(n)))
      .sort((a, b) => book.frequency.get(foldFood(b))! - book.frequency.get(foldFood(a))!).slice(0, 20),
  };
}

function aiMeal(title: string, slot: MealSlot, foods: CatalogFood[]): MealOption {
  const perRole = new Map<string, number>();
  for (const x of foods) perRole.set(x.role, (perRole.get(x.role) || 0) + 1);
  const factor = SLOT_FACTOR[slot];
  return {
    id: `ai-${clean(title).replace(/ /g, '-')}`.slice(0, 100),
    title, minutes: 30, slots: [slot],
    ingredients: foods.map((x) => {
      const fixed = ['aromatico', 'grasa', 'sazon', 'otro'].includes(x.role);
      const share = fixed ? 1 : Math.max(0.5, 1 / perRole.get(x.role)!);
      const qty = x.portion * share * (fixed ? 1 : factor);
      return { name: x.name, qty: x.base === 'und' ? Math.max(1, Math.round(qty)) : Math.max(0.5, Math.round(qty * 2) / 2) };
    }),
  };
}

/**
 * Valida las comidas elegidas o propuestas por el modelo. Ignora cantidades y precios.
 * Rechaza la respuesta si es malformada o deja sin cubrir un momento del día.
 */
export function parseMarketProposal(raw: string, profile: FoodProfile, input: Partial<ProposalOptions> | null | undefined, ctx: ProposalContext): ProposalDraft | null {
  let data: any;
  try {
    const text = String(raw || '').trim();
    const fence = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    data = JSON.parse(fence ? fence[1] : text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (!Array.isArray(data.meals) || !data.meals.length || data.meals.length > 40) return null;

  const options = validateProposalOptions({ ...defaultProposalOptions(profile), ...(input || {}) });
  const { book } = context(ctx);
  const ranked = rankedMeals(profile, options, ctx, book);
  const all = new Map<string, MealOption>(BUILTIN_MEALS.map((m) => [m.id, m]));
  for (const r of ctx.recipes || []) { const m = fromRecipe(r, true); if (m) all.set(m.id, m); }
  const picks = new Map<MealSlot, MealOption[]>();
  const seen = new Set<string>();

  for (const row of data.meals) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    const slot = row.slot as MealSlot;
    if (!options.slots.includes(slot)) return null;
    let meal: MealOption;
    if (row.id != null && row.id !== '') {
      const known = typeof row.id === 'string' ? all.get(row.id) : undefined;
      if (!known || !known.slots.includes(slot)) return null;
      meal = known;
    } else {
      const title = typeof row.title === 'string' ? row.title.replace(/\s+/g, ' ').trim() : '';
      if (title.length < 3 || title.length > 80 || RESTRICTIVE.test(foldFood(title))) return null;
      if (!Array.isArray(row.ingredients) || row.ingredients.length < 1 || row.ingredients.length > 10) return null;
      if (row.ingredients.some((n: unknown) => typeof n !== 'string' || !n.trim() || n.length > 100)) return null;
      const names = row.ingredients as string[];
      if (conflictOf(profile, [title, ...names.flatMap(foodTexts)])) continue;
      const foods = names.map(catalogFood);
      if (foods.some((x) => !x) || new Set(foods).size !== foods.length) return null;
      meal = aiMeal(title, slot, foods as CatalogFood[]);
    }
    const key = `${slot}|${clean(meal.title)}`;
    if (seen.has(key)) return null;
    seen.add(key);
    // Las comidas incompatibles se excluyen; las demás se conservan.
    if (mealConflict(profile, meal)) continue;
    picks.set(slot, [...(picks.get(slot) || []), meal]);
  }
  if (!picks.size) return null;
  if (options.slots.some((s) => !picks.has(s) && ranked.some((m) => m.slots.includes(s)))) return null;
  return buildMarketProposal(profile, options, { ...ctx, book }, picks);
}

// ---------- Despensa ----------

/** Lotes vigentes de vencimientos. Los alimentos agregados a mano allí viven en la compra abierta. */
export function expiryPantry(trips: TripLike[], profile: FoodProfile | null, today = localDate()): PantryItem[] {
  const out: PantryItem[] = [];
  for (const { item, batch } of availableExpiryBatches(trips as unknown as ExpiryTrip[])) {
    if (batch.date < today) continue;
    const match = matchPurchase(item.name);
    if (!match || marketFoodConflict(profile, match.food.name) || conflictOf(profile, [item.name])) continue;
    const line = item as HistoryItem;
    const amounts = expiryBatchAmounts(batch, line, item.expiryBatches);
    if (!amounts || amounts.available <= 0) continue;
    const model = describeProduct({ ...line, name: item.name, qty: amounts.available });
    const content = model.totalContent != null && model.totalContentUnit
      ? toBase(match.food, model.totalContent, model.totalContentUnit)
      : toBase(match.food, amounts.available, model.purchaseUnit);
    // Sin contenido conocido se toma el empaque más pequeño del catálogo.
    const qty = round(content ? content.qty : amounts.available * Math.min(...match.food.options.map((o) => o.size)));
    if (qty > 0) out.push({ name: match.food.name, qty, expires: batch.date });
  }
  return out;
}

export function pantryFood(name: string) {
  const food = catalogFood(name) || matchPurchase(name)?.food;
  return food ? { name: food.name, base: food.base } : null;
}

// ---------- Ediciones ----------

export function withQuantity(item: ProposalItem, qty: number): ProposalItem {
  return item.usage ? { ...item, qty, usage: { ...item.usage, edited: true } } : { ...item, qty };
}

export function withPresentation(item: ProposalItem, option: Presentation): ProposalItem {
  if (!item.usage) return item;
  const { edited: _edited, ...usage } = item.usage;
  return { ...item, unit: option.unit, qty: purchaseQty(usage.need - (usage.stock || 0), option), usage: { ...usage, size: option.size } };
}

export function ingredientAlternatives(profile: FoodProfile | null, name: string): string[] {
  const food = catalogFood(name);
  const roles = food ? SUBSTITUTE_ROLES[food.role] || [] : [];
  return PROPOSAL_FOODS
    .filter((x) => x !== food && roles.includes(x.role) && !marketFoodConflict(profile, x.name))
    .sort((a, b) => Number(b.role === food!.role) - Number(a.role === food!.role))
    .map((x) => x.name);
}

/** Cambia un ingrediente en todas las comidas, conservando las porciones. */
export function replaceIngredient(draft: ProposalDraft, profile: FoodProfile, from: string, to: string, book: PriceBook): ProposalDraft | null {
  const target = to.trim();
  const old = draft.items.find((i) => i.name === from);
  if (!old?.usage || !target || target.length > 100 || marketFoodConflict(profile, target)) return null;
  const source = catalogFood(from);
  const food = catalogFood(target);
  const name = food?.name || target;
  if (proposalKey(name) === proposalKey(from)) return null;
  const ratio = source && food ? food.portion / source.portion : 1;
  const plan: ProposalPlan = {
    ...draft.plan,
    meals: draft.plan.meals.map((m) => ({
      ...m,
      ingredients: mergeIngredients(m.ingredients.map((i) => (i.name === from ? { name, qty: Math.max(0.1, i.qty * ratio) } : i))),
    })),
  };
  let previous = draft.items.filter((i) => i.name !== from);
  const uses = usesOf(plan, profile.people).get(name);
  if (!uses) return null;
  const origin = old.usage.replaced || from;
  if (food) {
    const existing = previous.find((i) => i.name === name);
    const made = makeItem(food, uses, plan, profile.days, book, existing, origin);
    if (made) previous = [...previous.filter((i) => i.name !== name), made];
  } else {
    if (foodCategory(name) === 'aseo' || previous.some((i) => proposalKey(i.name) === proposalKey(name))) return null;
    previous = [...previous, { ...old, id: itemId(name), name, category: foodCategory(name, old.category), usage: { ...old.usage, replaced: origin } }];
  }
  const items = consolidate(plan, profile, book, previous);
  // Conserva el orden de la lista.
  const order = new Map(draft.items.map((i, n) => [i.name === from ? name : i.name, n]));
  return { plan, items: items.sort((a, b) => (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999)) };
}

export function mealAlternatives(draft: ProposalDraft, profile: FoodProfile, index: number, ctx: ProposalContext): MealOption[] {
  const meal = draft.plan.meals[index];
  if (!meal) return [];
  const inSlot = new Set(draft.plan.meals.filter((m) => m.slot === meal.slot).map((m) => m.id));
  return availableMeals(profile, draft.plan, ctx).filter((m) => m.slots.includes(meal.slot) && !inSlot.has(m.id));
}

export function replaceMeal(draft: ProposalDraft, profile: FoodProfile, index: number, next: MealOption, book: PriceBook): ProposalDraft | null {
  const meal = draft.plan.meals[index];
  if (!meal || !next.slots.includes(meal.slot) || mealConflict(profile, next)) return null;
  const meals = draft.plan.meals.map((m, i) => (i === index
    ? { id: next.id, title: next.title, slot: m.slot, times: m.times, minutes: next.minutes, ingredients: next.ingredients.map((x) => ({ ...x })) }
    : m));
  const plan = { ...draft.plan, meals };
  return { plan, items: consolidate(plan, profile, book, draft.items) };
}

export function changeVariety(draft: ProposalDraft, profile: FoodProfile, variety: Variety, ctx: ProposalContext): ProposalDraft {
  const { book } = context(ctx);
  const options = { ...draft.plan, variety };
  const picks = new Map<MealSlot, MealOption[]>();
  for (const m of draft.plan.meals) {
    if (mealConflict(profile, m)) continue;
    picks.set(m.slot, [...(picks.get(m.slot) || []), { ...m, slots: [m.slot] }]);
  }
  const plan: ProposalPlan = { ...options, meals: schedule(profile, options, rankedMeals(profile, options, ctx, book), picks) };
  return { plan, items: consolidate(plan, profile, book, draft.items) };
}

// ---------- Sustituciones por presupuesto ----------

export type Substitution = { kind: 'ingredient' | 'presentation'; from: string; to: string; option?: Presentation; saving: number };

export function budgetSubstitutions(draft: ProposalDraft, profile: FoodProfile, book: PriceBook, limit = 4): Substitution[] {
  const before = proposalTotals(draft.items, book, profile.budget);
  if (before.budget !== 'over') return [];
  const all: Substitution[] = [];
  for (const item of draft.items) {
    if (!item.usage) continue;
    const current = proposalEstimate(book, item);
    if (current == null) continue;
    const offer = (s: Substitution) => { if (s.saving >= Math.max(500, current * 0.05)) all.push(s); };
    for (const option of presentationsFor(item.name, book)) {
      if (option.unit === item.unit && option.size === item.usage.size) continue;
      const price = proposalEstimate(book, withPresentation(item, option));
      if (price != null) offer({ kind: 'presentation', from: item.name, to: item.name, option, saving: current - price });
    }
    for (const to of ingredientAlternatives(profile, item.name)) {
      if (!book.byKey.has(proposalKey(to))) continue;
      const next = replaceIngredient(draft, profile, item.name, to, book);
      if (!next) continue;
      const after = proposalTotals(next.items, book);
      const swapped = next.items.find((i) => i.name === to);
      if (swapped && after.pending <= before.pending && proposalEstimate(book, swapped) != null) offer({ kind: 'ingredient', from: item.name, to, saving: before.known - after.known });
    }
  }
  // Un cambio por producto y destinos distintos para conservar la variedad.
  const out: Substitution[] = [];
  for (const s of all.sort((a, b) => b.saving - a.saving)) {
    if (out.length >= limit) break;
    if (!out.some((o) => o.from === s.from || o.to === s.to)) out.push(s);
  }
  return out;
}

export function applySubstitution(draft: ProposalDraft, profile: FoodProfile, s: Substitution, book: PriceBook): ProposalDraft | null {
  if (s.kind === 'ingredient') return replaceIngredient(draft, profile, s.from, s.to, book);
  if (!s.option) return null;
  return { plan: draft.plan, items: draft.items.map((i) => (i.name === s.from ? withPresentation(i, s.option!) : i)) };
}

export function sameProposalFood(a: string, b: string) {
  return purchaseKey(a) === purchaseKey(b);
}
