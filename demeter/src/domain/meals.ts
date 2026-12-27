import { localDate } from './expiry';
import {
  convertFoodQty,
  foldFood,
  foodCategory,
  foodKey,
  hasFoodWord,
  normalizeUnit,
  normalizedPurchase,
  positiveNumber,
  type FoodItem,
} from './food';
import { NUTRITION, type NutritionEntry } from './nutritionData';
import {
  foodConflict,
  recipeAllowed,
  validDateOnly,
  validateRecipe,
  type ExpiryBatch,
  type FoodProfile,
  type Ingredient,
  type MealSlot,
  type PlannedMeal,
  type StructuredRecipe,
} from './planning';

export const MEAL_SLOTS: MealSlot[] = ['desayuno', 'almuerzo', 'cena', 'adicional'];
export const RECENT_PURCHASE_DAYS = 14;

type State = NonNullable<Ingredient['state']>;
const COOKED = /\s+cocid[oa]s?$/;
const RAW = /\s+crud[oa]s?$/;

const NUTRITION_INDEX = new Map<string, NutritionEntry>();
for (const entry of NUTRITION) {
  for (const alias of entry.aliases) NUTRITION_INDEX.set(alias, entry);
}

function lookup(name: string) {
  return NUTRITION_INDEX.get(foldFood(name)) || NUTRITION_INDEX.get(foodKey(name));
}

function baseName(name: string) {
  const n = foldFood(name).replace(COOKED, '').replace(RAW, '');
  const entry = lookup(n);
  return foodKey(entry ? entry.aliases[0].replace(COOKED, '').replace(RAW, '') : n);
}

function namedState(name: string): State | undefined {
  const n = foldFood(name);
  if (COOKED.test(n)) return 'cocido';
  if (RAW.test(n)) return 'crudo';
  return undefined;
}

function isCooked(i: Pick<Ingredient, 'name' | 'state'>) {
  const named = namedState(i.name);
  if (named) return named === 'cocido';
  if (i.state === 'cocido') {
    const entry = lookup(i.name);
    return entry?.state !== 'cocido';
  }
  return false;
}

export function ingredientIdentity(i: Pick<Ingredient, 'name' | 'state'>) {
  return `${baseName(i.name)}${isCooked(i) ? '|cocido' : ''}`;
}

export function shoppingName(i: Ingredient) {
  return isCooked(i) && namedState(i.name) !== 'cocido' ? `${i.name} cocido` : i.name;
}

function nutritionEntry(i: Ingredient): NutritionEntry | null {
  const named = namedState(i.name);
  if (named && i.state && named !== i.state) return null;
  const direct = lookup(i.name);
  if (!direct) return null;
  const base = baseName(i.name);
  const variants = NUTRITION.filter((e) => baseName(e.aliases[0]) === base);
  const state = i.state || named;
  if (state) {
    if (direct.state === state) return direct;
    return variants.find((e) => e.state === state) || null;
  }
  if (named) return direct;
  return variants.length === 1 ? direct : null;
}

function grams(i: Pick<Ingredient, 'name' | 'qty' | 'unit' | 'state'>): number | null {
  const unit = normalizeUnit(i.unit);
  if (!unit || !Number.isFinite(i.qty) || i.qty < 0) return null;
  const mass = convertFoodQty(i.qty, unit, 'g');
  if (mass != null) return mass;
  const entry = nutritionEntry({ ...i, name: i.name });
  if (!entry) return null;
  const ml = convertFoodQty(i.qty, unit, 'ml');
  if (ml != null && entry.gramsPerMl) return ml * entry.gramsPerMl;
  if (unit === 'und' && entry.gramsPerUnit) return i.qty * entry.gramsPerUnit;
  return null;
}

export function ingredientCalories(i: Ingredient): number | null {
  const entry = nutritionEntry(i);
  const g = grams(i);
  if (!entry || g == null) return null;
  return (g * entry.kcal100g) / 100;
}

export type Energy = {
  kcal: number;
  known: number;
  unknown: string[];
  partial: boolean;
};

export function sumCalories(values: ReadonlyArray<number | null | undefined>): Energy {
  const out: Energy = { kcal: 0, known: 0, unknown: [], partial: false };
  values.forEach((v, index) => {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out.kcal += v;
      out.known += 1;
    } else {
      out.unknown.push(String(index + 1));
      out.partial = true;
    }
  });
  return out;
}

export function combineEnergy(values: Energy[]): Energy {
  const unknown = [...new Set(values.flatMap((v) => v.unknown))];
  return {
    kcal: values.reduce((sum, v) => sum + v.kcal, 0),
    known: values.reduce((sum, v) => sum + v.known, 0),
    unknown,
    partial: values.some((v) => v.partial),
  };
}

export function recipeEnergy(recipe: StructuredRecipe) {
  const values = recipe.ingredients.map(ingredientCalories);
  const total = sumCalories(values);
  total.unknown = recipe.ingredients.filter((_, index) => values[index] == null).map((i) => i.name);
  const perServing: Energy = { ...total, kcal: total.kcal / recipe.servings };
  return { total, perServing, ingredients: values };
}

export function dayEnergy(meals: PlannedMeal[]) {
  const energies = meals.map((m) => recipeEnergy(m.recipe));
  return {
    total: combineEnergy(energies.map((e) => e.total)),
    perServing: combineEnergy(energies.map((e) => e.perServing)),
  };
}

export function validServings(n: number) {
  return Number.isInteger(n) && n >= 1 && n <= 100;
}

export function scaleRecipe(recipe: StructuredRecipe, servings: number): StructuredRecipe {
  if (!validServings(servings) || !positiveNumber(recipe.servings)) {
    throw new Error('Escribe un número entero de porciones entre 1 y 100.');
  }
  const ingredients = recipe.ingredients.map((i) => ({
    ...i,
    qty: (i.qty * servings) / recipe.servings,
  }));
  if (ingredients.some((i) => !positiveNumber(i.qty, 100000))) {
    throw new Error('La cantidad de ingredientes es demasiado grande para esas porciones.');
  }
  return { ...recipe, servings, ingredients, steps: [...recipe.steps], slots: [...recipe.slots] };
}

function convertIngredient(qty: number, from: Ingredient, to: Ingredient): number | null {
  const direct = convertFoodQty(qty, from.unit, to.unit);
  if (direct != null) return direct;
  const a = grams({ ...from, qty: 1 });
  const b = grams({ ...to, qty: 1 });
  if (a != null && b != null && b > 0) return (qty * a) / b;
  return null;
}

export type ConsolidatedIngredient = Ingredient & { key: string };

export function consolidateIngredients(ingredients: Ingredient[]): ConsolidatedIngredient[] {
  const out: ConsolidatedIngredient[] = [];
  for (const i of ingredients) {
    const identity = ingredientIdentity(i);
    const found = out.find(
      (o) => ingredientIdentity(o) === identity && convertIngredient(1, i, o) != null,
    );
    if (found) {
      found.qty += convertIngredient(i.qty, i, found)!;
    } else {
      out.push({
        ...i,
        unit: normalizeUnit(i.unit) || i.unit,
        key: `${identity}|${normalizeUnit(i.unit) || i.unit}`,
      });
    }
  }
  return out;
}

export function addDays(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function mealToday() {
  return localDate(new Date());
}

export function weekDates(start: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export type MealTrip = {
  id: string;
  status: 'open' | 'checkout' | 'closed';
  createdAt: string;
  closedAt: string | null;
  voided?: boolean;
  excludeFromStats?: boolean;
  items: Array<FoodItem & { id: string; name: string; expiryBatches?: ExpiryBatch[] }>;
};

export type AvailableFood = Ingredient & {
  source: 'cart' | 'purchase';
  expires: string | null;
};

export function availableFoods(
  trips: MealTrip[],
  activeTripId: string | null,
  today = mealToday(),
): AvailableFood[] {
  const out: AvailableFood[] = [];
  const cutoff = addDays(today, -RECENT_PURCHASE_DAYS);
  for (const trip of trips) {
    if (trip.voided) continue;
    const active = trip.id === activeTripId && trip.status !== 'closed';
    const closed = trip.status === 'closed' && !trip.excludeFromStats;
    if (!active && !closed) continue;
    const purchaseDate = new Date(trip.closedAt || trip.createdAt);
    const purchased = Number.isNaN(purchaseDate.getTime()) ? null : localDate(purchaseDate);
    const recent = active || (!!purchased && purchased >= cutoff && purchased <= today);
    for (const item of trip.items) {
      if (item.category === 'aseo' || item.needsReview) continue;
      const total = normalizedPurchase(item);
      if (!total) continue;
      const source = active ? 'cart' : 'purchase';
      const push = (fraction: number, expires: string | null) => {
        if (fraction <= 0 || (expires && expires < today)) return;
        out.push({ name: item.name, qty: total.qty * fraction, unit: total.unit, source, expires });
      };
      const batches = item.expiryBatches || [];
      if (!batches.length) {
        if (recent) push(1, null);
        continue;
      }
      let assigned = 0;
      const whole = batches.filter((b) => b.qty == null);
      if (whole.length) {
        // Un lote sin cantidad representa el producto completo.
        const usable = whole.filter(
          (b) => (b.status === 'available' || b.status === 'untracked') && b.date >= today,
        );
        if (usable.length !== whole.length) continue;
        const expiry = whole.map((b) => b.date).sort()[0];
        // Los demás lotes parciales se descuentan de forma conservadora.
        const partial = batches.filter((b) => b.qty != null);
        const blocked = partial
          .reduce((sum, b) => {
            if (b.status === 'consumed' || b.status === 'discarded' || b.date < today) return sum + Number(b.qty);
            return sum + Math.min(Number(b.qty), Math.max(0, Number(b.consumedQty) || 0));
          }, 0);
        push(Math.max(0, 1 - blocked / Number(item.qty)), expiry);
        continue;
      }
      for (const b of batches) {
        const qty = Math.max(0, Number(b.qty) || 0);
        const fraction = Math.min(qty, Math.max(0, Number(item.qty) - assigned)) / Number(item.qty);
        assigned += qty;
        if (b.status === 'available' || b.status === 'untracked') {
          const consumed = Math.min(qty, Math.max(0, Number(b.consumedQty) || 0));
          push(qty > 0 ? fraction * ((qty - consumed) / qty) : fraction, b.date);
        }
      }
      if (recent && assigned < Number(item.qty)) {
        push(1 - assigned / Number(item.qty), null);
      }
    }
  }
  return out.sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
}

export function missingIngredients(
  groups: Array<{ ingredients: Ingredient[]; date?: string }>,
  available: AvailableFood[],
): ConsolidatedIngredient[] {
  const stock = available
    .map((a) => ({ ...a }))
    .sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  const missing: Ingredient[] = [];
  const ordered = [...groups].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  for (const group of ordered) {
    for (const need of consolidateIngredients(group.ingredients)) {
      if (foldFood(need.name) === 'agua') continue;
      let remaining = need.qty;
      for (const food of stock) {
        if (remaining <= 1e-8) break;
        if (food.qty <= 1e-8 || ingredientIdentity(food) !== ingredientIdentity(need)) continue;
        if (group.date && food.expires && food.expires < group.date) continue;
        const usable = convertIngredient(food.qty, food, need);
        if (usable == null) continue;
        const used = Math.min(remaining, usable);
        const consumed = convertIngredient(used, need, food);
        if (consumed == null) continue;
        food.qty = Math.max(0, food.qty - consumed);
        remaining -= used;
      }
      if (remaining > 1e-7) missing.push({ name: need.name, qty: remaining, unit: need.unit, ...(need.state ? { state: need.state } : {}) });
    }
  }
  return consolidateIngredients(missing);
}

export function recipeMissing(recipe: StructuredRecipe, available: AvailableFood[], date?: string) {
  return missingIngredients([{ ingredients: recipe.ingredients, date }], available);
}

export function planMissing(meals: PlannedMeal[], available: AvailableFood[]) {
  return missingIngredients(
    meals.map((m) => ({ ingredients: m.recipe.ingredients, date: m.date })),
    available,
  );
}

export function mealAllowed(profile: FoodProfile | null | undefined, recipe: StructuredRecipe) {
  if (!recipeAllowed(profile, recipe)) return false;
  if (!profile?.customDiet) return true;
  const custom = foldFood(profile.customDiet);
  const terms: string[] = [];
  for (const match of custom.matchAll(/\bsin\s+(gluten|trigo|lactosa|lacteos|leche|huevos?|mani|frutos secos|nueces|soya|soja|mariscos|pescado|carne|sesamo|ajonjoli)\b/g)) {
    terms.push(match[1]);
  }
  if (!terms.length) return true;
  return !foodConflict(
    { ...profile, restrictions: 'declared', allergies: terms, intolerances: [], avoids: [], dislikes: [] },
    [recipe.title, ...recipe.ingredients.map((i) => i.name), ...recipe.steps, recipe.description || ''],
  );
}

export function usesFood(recipe: StructuredRecipe, food: string) {
  const target = baseName(food);
  return recipe.ingredients.some((i) => {
    const current = baseName(i.name);
    if (current === target) return true;
    // "Pollo" permite encontrar pechuga de pollo; evita relacionar derivados como leche de soya.
    if (target === 'pollo' && current === 'pechuga de pollo') return true;
    if (target === 'pechuga de pollo' && current === 'pollo') return true;
    return false;
  }) || recipe.ingredients.some((i) => {
    const current = baseName(i.name);
    return !lookup(food) && !lookup(i.name) && hasFoodWord(current, target);
  });
}

function local(
  id: string,
  title: string,
  minutes: number,
  slots: MealSlot[],
  emoji: string,
  ingredients: Array<[string, number, string?]>,
  steps: string[],
): StructuredRecipe {
  return {
    id: `local-${id}`,
    title,
    servings: 2,
    minutes,
    slots,
    emoji,
    source: 'local',
    ingredients: ingredients.map(([name, qty, unit = 'g']) => ({
      name,
      qty,
      unit,
      state: lookup(name)?.state || namedState(name) || 'crudo',
    })),
    steps,
  };
}

export const LOCAL_RECIPES: StructuredRecipe[] = [
  local('avena-banano', 'Avena con banano y bebida de soya', 15, ['desayuno'], '🥣',
    [['avena', 100], ['bebida de soya', 400, 'ml'], ['banano', 200]],
    ['Calienta la bebida de soya con la avena a fuego medio durante diez minutos, revolviendo.', 'Corta el banano y agrégalo antes de servir.']),
  local('huevos-tomate', 'Huevos pericos con tomate', 15, ['desayuno', 'cena'], '🍳',
    [['huevos', 4, 'und'], ['tomate', 150], ['cebolla', 60], ['aceite vegetal', 10], ['sal', 1]],
    ['Pica el tomate y la cebolla y saltéalos en el aceite durante cinco minutos.', 'Agrega los huevos batidos y la sal; cocina revolviendo hasta que los huevos estén completamente cuajados.']),
  local('arepas-aguacate', 'Arepas de maíz con aguacate', 25, ['desayuno', 'adicional'], '🫓',
    [['harina de maíz', 160], ['aguacate', 150], ['tomate', 100], ['sal', 1]],
    ['Mezcla la harina de maíz con la sal y unos 200 ml de agua. Deja reposar cinco minutos.', 'Forma cuatro arepas y cocínalas en una sartén hasta que estén doradas por ambos lados.', 'Sirve con el aguacate y el tomate en rodajas.']),
  local('yogur-fresas', 'Yogur con fresas y avena', 10, ['desayuno', 'adicional'], '🍓',
    [['yogur', 300], ['fresas', 150], ['avena', 60]],
    ['Lava y corta las fresas.', 'Reparte el yogur en dos tazones y agrega las fresas y la avena.']),
  local('platano-frijoles', 'Plátano maduro con frijoles negros', 100, ['desayuno', 'almuerzo'], '🫘',
    [['plátano', 300], ['frijoles negros', 140], ['cebolla', 60], ['aceite vegetal', 10], ['sal', 1]],
    ['Deja los frijoles en remojo desde la noche anterior, escurre y enjuaga.', 'Cocina los frijoles en agua abundante durante unos 80 minutos, hasta que estén blandos.', 'Corta el plátano y ásalo en una sartén con la mitad del aceite.', 'Saltea la cebolla en el aceite restante, agrega los frijoles y la sal, y sirve con el plátano.']),
  local('pollo-arroz', 'Pollo con arroz y verduras', 40, ['almuerzo', 'cena'], '🍗',
    [['pechuga de pollo', 300], ['arroz', 200], ['zanahoria', 100], ['brócoli', 100], ['aceite vegetal', 10], ['sal', 2]],
    ['Cocina el arroz en agua durante unos 18 minutos, hasta que esté blando.', 'Corta la pechuga y cocínala en el aceite con la sal hasta que esté completamente cocida por dentro.', 'Cocina la zanahoria y el brócoli al vapor y sirve todo junto.']),
  local('lentejas-arroz', 'Lentejas guisadas con arroz', 45, ['almuerzo', 'cena'], '🍲',
    [['lentejas', 160], ['arroz', 160], ['zanahoria', 100], ['tomate', 120], ['cebolla', 60], ['aceite vegetal', 10], ['sal', 2]],
    ['Pica la cebolla, el tomate y la zanahoria; saltéalos en el aceite.', 'Agrega las lentejas lavadas y agua suficiente para cubrirlas. Cocina unos 25 minutos, hasta que estén blandas.', 'Cocina el arroz aparte en agua y sirve con las lentejas sazonadas con la sal.']),
  local('pasta-queso', 'Pasta con tomate y queso campesino', 30, ['almuerzo', 'cena'], '🍝',
    [['pasta', 180], ['tomate', 250], ['queso campesino', 100], ['ajo', 6], ['aceite de oliva', 10], ['espinaca', 80]],
    ['Cocina la pasta en agua hirviendo hasta que esté blanda y escurre.', 'Saltea el ajo picado en el aceite, agrega el tomate y cocina diez minutos.', 'Añade la espinaca y la pasta; sirve con el queso desmenuzado.']),
  local('quinua-garbanzos', 'Quinua con garbanzos y pimentón', 110, ['almuerzo', 'cena'], '🥗',
    [['quinua', 140], ['garbanzos', 120], ['pimentón', 120], ['cebolla', 60], ['limón', 30], ['aceite de oliva', 10]],
    ['Remoja los garbanzos desde la noche anterior y escúrrelos.', 'Cocina los garbanzos en agua durante unos 90 minutos, hasta que estén blandos.', 'Lava la quinua y cocínala en agua durante 15 minutos.', 'Saltea la cebolla y el pimentón en el aceite; mezcla con la quinua, los garbanzos y el jugo del limón.']),
  local('tilapia-papa', 'Tilapia con papa y brócoli', 35, ['almuerzo', 'cena'], '🐟',
    [['tilapia', 300], ['papa', 350], ['brócoli', 150], ['limón', 30], ['aceite vegetal', 10], ['sal', 2]],
    ['Cocina la papa en agua hasta que esté blanda; agrega el brócoli durante los últimos cinco minutos.', 'Sazona la tilapia con la sal y el jugo del limón.', 'Cocina la tilapia en el aceite hasta que se desmenuce fácilmente y sirve con las verduras.']),
  local('tofu-verduras', 'Salteado de tofu con verduras', 30, ['almuerzo', 'cena'], '🥦',
    [['tofu', 300], ['brócoli', 150], ['zanahoria', 100], ['arroz', 140], ['ajo', 6], ['aceite vegetal', 10]],
    ['Cocina el arroz en agua hasta que esté blando.', 'Corta el tofu en cubos y dóralo en el aceite.', 'Agrega el ajo, la zanahoria y el brócoli; saltea hasta que las verduras estén tiernas y sirve con el arroz.']),
  local('crema-papa', 'Crema de papa y espinaca', 35, ['cena'], '🥣',
    [['papa', 400], ['espinaca', 150], ['cebolla', 80], ['aceite de oliva', 10], ['sal', 2]],
    ['Saltea la cebolla picada en el aceite.', 'Agrega la papa en cubos y agua suficiente para cubrirla; cocina hasta que esté blanda.', 'Añade la espinaca y la sal, cocina tres minutos y licúa hasta obtener una crema.']),
  local('sopa-pollo', 'Sopa de pollo con yuca', 45, ['almuerzo', 'cena'], '🍲',
    [['pechuga de pollo', 250], ['yuca', 300], ['zanahoria', 100], ['cebolla', 60], ['cilantro', 5], ['sal', 2]],
    ['Corta la pechuga, la yuca, la zanahoria y la cebolla.', 'Cocina todo en agua durante unos 35 minutos, hasta que la pechuga esté completamente cocida y la yuca blanda.', 'Agrega la sal y el cilantro antes de servir.']),
  local('ensalada-lentejas', 'Ensalada de lentejas cocidas', 15, ['almuerzo', 'cena'], '🥗',
    [['lentejas cocidas', 300], ['tomate', 150], ['pepino', 120], ['lechuga', 80], ['limón', 30], ['aceite de oliva', 10]],
    ['Lava y corta el tomate, el pepino y la lechuga.', 'Mezcla las verduras con las lentejas cocidas, el aceite y el jugo del limón.']),
  local('carne-papa', 'Carne molida con papa y maíz', 40, ['almuerzo', 'cena'], '🍛',
    [['carne molida', 250], ['papa', 350], ['maíz', 100], ['tomate', 120], ['cebolla', 60], ['sal', 2]],
    ['Cocina la papa en cubos hasta que esté blanda.', 'Saltea la cebolla y la carne hasta que la carne esté completamente cocida.', 'Agrega el tomate, el maíz y la sal; cocina diez minutos y sirve con la papa.']),
  local('arroz-salteado', 'Arroz cocido salteado con verduras', 20, ['almuerzo', 'cena'], '🍚',
    [['arroz cocido', 350], ['zanahoria', 100], ['pimentón', 100], ['tofu', 200], ['aceite vegetal', 10]],
    ['Corta las verduras y el tofu en trozos pequeños.', 'Saltea el tofu y las verduras en el aceite hasta que estén tiernos.', 'Agrega el arroz cocido y calienta bien, revolviendo constantemente.']),
  local('champinones-papa', 'Papas con champiñones', 30, ['cena'], '🍄',
    [['papa', 400], ['champiñones', 200], ['ajo', 6], ['espinaca', 80], ['aceite de oliva', 10], ['sal', 1]],
    ['Cocina la papa en cubos hasta que esté blanda.', 'Saltea el ajo y los champiñones en el aceite.', 'Agrega la papa, la espinaca y la sal; cocina hasta que la espinaca se ablande.']),
  local('atun-papa', 'Ensalada de atún con papa', 30, ['almuerzo', 'cena'], '🥗',
    [['atún', 200], ['papa', 300], ['tomate', 120], ['lechuga', 80], ['limón', 30]],
    ['Cocina la papa en cubos hasta que esté blanda y deja enfriar.', 'Lava y corta el tomate y la lechuga.', 'Mezcla con el atún escurrido y el jugo del limón.']),
  local('frutas', 'Ensalada de frutas', 10, ['adicional', 'desayuno'], '🍍',
    [['banano', 120], ['manzana', 150], ['piña', 150], ['fresas', 100]],
    ['Lava y pela las frutas según corresponda.', 'Corta en trozos y mezcla antes de servir.']),
  local('banano-mani', 'Banano con maní', 5, ['adicional'], '🍌',
    [['banano', 240], ['maní', 40]],
    ['Pela y corta los bananos.', 'Reparte en dos porciones y acompaña con el maní.']),
];

export function rankRecipes(
  recipes: StructuredRecipe[],
  profile: FoodProfile | null | undefined,
  available: AvailableFood[],
  focus?: string | null,
) {
  const soon = addDays(mealToday(), 3);
  const score = (r: StructuredRecipe) => {
    let value = 0;
    for (const i of r.ingredients) {
      const matches = available.filter((a) => ingredientIdentity(a) === ingredientIdentity(i));
      if (matches.length) value += 3;
      if (matches.some((a) => a.expires && a.expires <= soon)) value += 4;
    }
    value -= recipeMissing(r, available).length;
    if (focus && usesFood(r, focus)) value += 100;
    if (profile?.diet === 'facil' || profile?.style === 'facil') value -= r.minutes / 20;
    if (profile?.diet === 'proteina') {
      value += r.ingredients.some((i) => ['proteina'].includes(foodCategory(i.name)) || ['lentejas', 'garbanzos', 'tofu', 'frijoles negros'].includes(baseName(i.name))) ? 4 : 0;
    }
    if (profile?.style === 'economico') value -= recipeMissing(r, available).length;
    return value;
  };
  return recipes
    .filter((r) => mealAllowed(profile, r))
    .map((r, index) => ({ r, index, score: score(r) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.r);
}

export function buildMealPlan(input: {
  dates: string[];
  recipes: StructuredRecipe[];
  existing: PlannedMeal[];
  profile: FoodProfile | null;
  servings: number;
  additional: boolean;
  slots?: MealSlot[];
  makeId: () => string;
}): PlannedMeal[] {
  const allowed = input.recipes.filter((r) => mealAllowed(input.profile, r));
  const slots: MealSlot[] = input.slots || (input.additional ? MEAL_SLOTS : ['desayuno', 'almuerzo', 'cena']);
  const added: PlannedMeal[] = [];
  input.dates.forEach((date, day) => {
    if (!validDateOnly(date)) return;
    for (const slot of slots) {
      if (input.existing.some((m) => m.date === date && m.slot === slot)) continue;
      const candidates = allowed.filter((r) => r.slots.includes(slot));
      if (!candidates.length) continue;
      for (let offset = 0; offset < candidates.length; offset++) {
        const candidate = candidates[(day + offset) % candidates.length];
        try {
          added.push({ id: input.makeId(), date, slot, recipe: scaleRecipe(candidate, input.servings) });
          break;
        } catch {
          // Prueba la siguiente receta si las cantidades no admiten esas porciones.
        }
      }
    }
  });
  return added;
}

const RESTRICTIVE = /\b(deficit|perder peso|perdida de peso|bajar de peso|adelgaz\w*|ayuno\w*|dieta restrictiva|hipocaloric\w*|baja en calorias|bajo en calorias|quemar grasa|saltar(?:se)? (?:el |la )?(?:desayuno|almuerzo|cena|comida))\b/;

export function parseStructuredRecipes(
  raw: string,
  profile: FoodProfile | null,
  servings: number,
  makeId: () => string,
  focus?: string | null,
): { recipes: StructuredRecipe[]; rejected: number } {
  let data: unknown;
  try {
    const text = String(raw || '').trim();
    const fence = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    data = JSON.parse(fence ? fence[1] : text);
  } catch {
    return { recipes: [], rejected: 0 };
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as any).recipes)) {
    return { recipes: [], rejected: 0 };
  }
  const rows = (data as { recipes: unknown[] }).recipes;
  const recipes: StructuredRecipe[] = [];
  let rejected = Math.max(0, rows.length - 10);
  for (const row of rows.slice(0, 10)) {
    const r = row as Record<string, any> | null;
    if (
      !r || typeof r !== 'object' ||
      !validServings(r.servings) ||
      !Array.isArray(r.slots) || !r.slots.length ||
      r.slots.some((s: unknown) => !MEAL_SLOTS.includes(s as MealSlot)) ||
      !Array.isArray(r.ingredients) ||
      r.ingredients.some((i: any) => !i || !['crudo', 'cocido', 'natural'].includes(i.state))
    ) {
      rejected++;
      continue;
    }
    const recipe = validateRecipe(r, 'ai');
    if (!recipe) {
      rejected++;
      continue;
    }
    const text = foldFood([recipe.title, recipe.description || '', ...recipe.steps].join(' . '));
    if (
      !mealAllowed(profile, recipe) ||
      RESTRICTIVE.test(text) ||
      /\b(kcal|calorias|calories)\b/.test(text) ||
      (focus && !usesFood(recipe, focus)) ||
      recipes.some((x) => foldFood(x.title) === foldFood(recipe.title))
    ) {
      rejected++;
      continue;
    }
    try {
      recipes.push({ ...scaleRecipe(recipe, servings), id: makeId(), source: 'ai' });
    } catch {
      rejected++;
    }
  }
  return { recipes, rejected };
}
