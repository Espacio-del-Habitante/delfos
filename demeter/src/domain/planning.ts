import { foldFood, foodKey, hasFoodWord, normalizeUnit, positiveNumber } from './food';
import { CATEGORIES } from './categories';
import { validateProposalPlan, validateProposalUsage, type ProposalPlan, type ProposalUsage } from './proposalPlan';

export type DietId = 'variada' | 'vegetariana' | 'vegana' | 'proteina' | 'facil' | 'personalizada';
export type MarketStyle = 'economico' | 'variado' | 'facil' | 'habitual';

export const DIETS: Array<{ id: DietId; label: string; icon: string }> = [
  { id: 'variada', label: 'Alimentación variada', icon: '🍽️' },
  { id: 'vegetariana', label: 'Vegetariana', icon: '🥗' },
  { id: 'vegana', label: 'Vegana', icon: '🌱' },
  { id: 'proteina', label: 'Rica en proteína', icon: '🥚' },
  { id: 'facil', label: 'Comidas fáciles de preparar', icon: '🍳' },
  { id: 'personalizada', label: 'Preferencias personalizadas', icon: '✏️' },
];

export type FoodProfile = {
  people: number;
  days: number;
  diet: DietId;
  customDiet: string;
  restrictions: 'none' | 'declared' | 'undisclosed';
  allergies: string[];
  intolerances: string[];
  avoids: string[];
  dislikes: string[];
  style: MarketStyle;
  budget: number | null;
  updatedAt: string;
};

export type Ingredient = {
  name: string;
  qty: number;
  unit: string;
  state?: 'crudo' | 'cocido' | 'natural';
};

export type MealSlot = 'desayuno' | 'almuerzo' | 'cena' | 'adicional';

export type StructuredRecipe = {
  id: string;
  title: string;
  servings: number;
  minutes: number;
  ingredients: Ingredient[];
  steps: string[];
  slots: MealSlot[];
  description?: string;
  emoji?: string;
  source: 'ai' | 'local' | 'user';
};

export type PlannedMeal = {
  id: string;
  date: string;
  slot: MealSlot;
  recipe: StructuredRecipe;
};

export type ExpiryBatch = {
  id: string;
  date: string;
  qty?: number | null;
  /** Consumo parcial acumulado; qty conserva la cantidad original del lote. */
  consumedQty?: number;
  status: 'available' | 'consumed' | 'discarded' | 'untracked';
};

export type ProposalItem = {
  id: string;
  name: string;
  qty: number;
  unit: string;
  category: string;
  /** Ausente en propuestas guardadas con el formato anterior. */
  usage?: ProposalUsage;
};

export type SavedProposal = { items: ProposalItem[]; source: 'ai' | 'local'; createdAt: string; plan?: ProposalPlan };

export type PlanningData = {
  version: 1;
  profile: FoodProfile | null;
  proposal: SavedProposal | null;
  savedRecipes: StructuredRecipe[];
  meals: PlannedMeal[];
  reminders: { enabled: boolean; daysBefore: 1 | 3 | 7 };
};

export function emptyPlanning(): PlanningData {
  return {
    version: 1,
    profile: null,
    proposal: null,
    savedRecipes: [],
    meals: [],
    reminders: { enabled: false, daysBefore: 3 },
  };
}

export function defaultFoodProfile(): FoodProfile {
  return {
    people: 1,
    days: 7,
    diet: 'variada',
    customDiet: '',
    restrictions: 'undisclosed',
    allergies: [],
    intolerances: [],
    avoids: [],
    dislikes: [],
    style: 'variado',
    budget: null,
    updatedAt: new Date().toISOString(),
  };
}

function obj(v: unknown): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function str(v: unknown, max = 120): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s && s.length <= max ? s : null;
}
function list(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const s = str(x, 80);
    if (s && !out.some((y) => foldFood(y) === foldFood(s))) out.push(s);
  }
  return out.slice(0, 40);
}

export function splitFoodList(text: string) {
  return list(String(text || '').split(/[,;\n]/));
}

export function validDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateProfile(v: unknown): FoodProfile | null {
  if (!obj(v)) return null;
  if (!Number.isInteger(v.people) || v.people < 1 || v.people > 30) return null;
  if (!Number.isInteger(v.days) || v.days < 1 || v.days > 90) return null;
  if (!DIETS.some((d) => d.id === v.diet)) return null;
  if (!['economico', 'variado', 'facil', 'habitual'].includes(v.style)) return null;
  if (!['none', 'declared', 'undisclosed'].includes(v.restrictions)) return null;
  if (v.budget != null && positiveNumber(v.budget) == null) return null;
  const declared = v.restrictions === 'declared';
  return {
    people: v.people,
    days: v.days,
    diet: v.diet,
    customDiet: typeof v.customDiet === 'string' ? v.customDiet.trim().slice(0, 300) : '',
    restrictions: v.restrictions,
    allergies: declared ? list(v.allergies) : [],
    intolerances: declared ? list(v.intolerances) : [],
    avoids: declared ? list(v.avoids) : [],
    dislikes: declared ? list(v.dislikes) : [],
    style: v.style,
    budget: v.budget == null ? null : Math.round(v.budget),
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : new Date().toISOString(),
  };
}

export function validateIngredient(v: unknown): Ingredient | null {
  if (!obj(v)) return null;
  const name = str(v.name, 100);
  const qty = positiveNumber(v.qty, 100000);
  const unit = normalizeUnit(v.unit);
  if (!name || qty == null || !unit) return null;
  const out: Ingredient = { name, qty, unit };
  if (v.state === 'crudo' || v.state === 'cocido' || v.state === 'natural') out.state = v.state;
  return out;
}

export function validateRecipe(v: unknown, fallbackSource: StructuredRecipe['source'] = 'user'): StructuredRecipe | null {
  if (!obj(v)) return null;
  const title = str(v.title, 120);
  const servings = positiveNumber(v.servings, 100);
  const minutes = positiveNumber(v.minutes, 1440);
  if (!title || servings == null || minutes == null) return null;
  if (!Array.isArray(v.ingredients) || !v.ingredients.length || v.ingredients.length > 40) return null;
  const ingredients: Ingredient[] = [];
  for (const raw of v.ingredients) {
    const i = validateIngredient(raw);
    if (!i) return null;
    ingredients.push(i);
  }
  if (!Array.isArray(v.steps) || !v.steps.length || v.steps.length > 30) return null;
  const steps = v.steps.map((s) => str(s, 1000));
  if (steps.some((s) => !s)) return null;
  const slots = Array.isArray(v.slots)
    ? (v.slots.filter((s) => ['desayuno', 'almuerzo', 'cena', 'adicional'].includes(s)) as MealSlot[])
    : [];
  const id = str(v.id, 120) || `recipe_${foldFood(title).replace(/[^a-z0-9]+/g, '-')}`;
  return {
    id,
    title,
    servings,
    minutes,
    ingredients,
    steps: steps as string[],
    slots: slots.length ? [...new Set(slots)] : ['almuerzo', 'cena'],
    description: typeof v.description === 'string' ? v.description.slice(0, 400) : '',
    emoji: typeof v.emoji === 'string' && v.emoji.length <= 8 ? v.emoji : '🍽️',
    source: v.source === 'ai' || v.source === 'local' || v.source === 'user' ? v.source : fallbackSource,
  };
}

export function validateProposalItem(v: unknown): ProposalItem | null {
  const i = validateIngredient(v);
  if (!i || !obj(v)) return null;
  const category = typeof v.category === 'string' && CATEGORIES.some((c) => c.id === v.category) ? v.category : 'otros';
  const usage = validateProposalUsage(v.usage);
  return {
    id: str(v.id, 120) || `p_${foldFood(i.name).replace(/[^a-z0-9]+/g, '-')}`,
    name: i.name,
    qty: i.qty,
    unit: i.unit,
    category,
    ...(usage ? { usage } : {}),
  };
}

/** Datos antiguos sin planificación empiezan vacíos. No toca compras históricas. */
export function normalizePlanning(v: unknown): PlanningData {
  const out = emptyPlanning();
  if (!obj(v)) return out;
  out.profile = validateProfile(v.profile);
  if (obj(v.proposal) && Array.isArray(v.proposal.items)) {
    const plan = validateProposalPlan(v.proposal.plan);
    out.proposal = {
      items: v.proposal.items.map(validateProposalItem).filter((x: ProposalItem | null): x is ProposalItem => !!x),
      source: v.proposal.source === 'ai' ? 'ai' : 'local',
      createdAt: typeof v.proposal.createdAt === 'string' ? v.proposal.createdAt : new Date().toISOString(),
      ...(plan ? { plan } : {}),
    };
  }
  if (Array.isArray(v.savedRecipes)) {
    out.savedRecipes = v.savedRecipes.map((r: unknown) => validateRecipe(r)).filter((x: StructuredRecipe | null): x is StructuredRecipe => !!x);
  }
  if (Array.isArray(v.meals)) {
    for (const m of v.meals) {
      if (!obj(m) || !str(m.id) || !validDateOnly(m.date)) continue;
      if (!['desayuno', 'almuerzo', 'cena', 'adicional'].includes(m.slot)) continue;
      const recipe = validateRecipe(m.recipe);
      if (recipe) out.meals.push({ id: m.id, date: m.date, slot: m.slot, recipe });
    }
  }
  if (obj(v.reminders)) {
    out.reminders = {
      enabled: v.reminders.enabled === true,
      daysBefore: v.reminders.daysBefore === 1 || v.reminders.daysBefore === 7 ? v.reminders.daysBefore : 3,
    };
  }
  return out;
}

const MEAT = ['carne', 'res', 'pollo', 'pechuga', 'cerdo', 'pescado', 'atun', 'salmon', 'tilapia', 'jamon', 'salchicha', 'chorizo', 'mortadela', 'lomo', 'tocineta', 'tocino', 'pavo', 'cordero', 'marisco', 'camaron', 'caldo de pollo', 'caldo de carne', 'gelatina', 'anchova', 'sardina', 'carne molida', 'hamburguesa', 'pepperoni', 'salami'];
const FISH = ['pescado', 'atun', 'salmon', 'tilapia', 'trucha', 'sardina', 'anchova', 'mojarra', 'merluza'];
const SHELLFISH = ['marisco', 'camaron', 'langostino', 'cangrejo', 'langosta', 'almeja', 'mejillon', 'ostra', 'calamar', 'pulpo'];
const DAIRY = ['leche', 'lacteo', 'lactosa', 'yogur', 'yogurt', 'queso', 'mantequilla', 'crema de leche', 'kumis', 'mozzarella', 'suero', 'caseina', 'arequipe', 'helado', 'cuajada', 'ricotta', 'parmesano', 'crema agria'];
const EGGS = ['huevo', 'mayonesa', 'clara', 'yema', 'merengue'];
const GLUTEN = ['gluten', 'trigo', 'pan', 'pasta', 'espagueti', 'harina de trigo', 'harina', 'cebada', 'centeno', 'galleta', 'avena', 'cerveza', 'salsa de soya', 'salsa de soja', 'cuscus', 'wrap', 'nachos', 'miso'];
const PEANUT = ['mani', 'cacahuate', 'cacahuete', 'peanut', 'mantequilla de mani', 'crema de mani', 'satay'];
const NUTS = ['nuez', 'nueces', 'almendra', 'avellana', 'maranon', 'maranon', 'pistacho', 'castana', 'macadamia', 'pecana', 'frutos secos', 'mani', 'cacahuate'];
const SOY = ['soya', 'soja', 'tofu', 'miso', 'edamame', 'tempeh'];
const SESAME = ['sesamo', 'ajonjoli', 'tahini', 'hummus'];

const GROUPS: Array<{ names: string[]; words: string[] }> = [
  { names: ['mani', 'cacahuate', 'cacahuete', 'peanut'], words: PEANUT },
  { names: ['frutos secos', 'nueces', 'nuez', 'frutos de cascara'], words: NUTS },
  { names: ['leche', 'lacteo', 'lacteos', 'lactosa', 'derivados lacteos'], words: DAIRY },
  { names: ['huevo', 'huevos'], words: EGGS },
  { names: ['gluten', 'trigo', 'celiaquia', 'celiaco'], words: GLUTEN },
  { names: ['soya', 'soja'], words: SOY },
  { names: ['marisco', 'mariscos', 'crustaceo', 'crustaceos'], words: SHELLFISH },
  { names: ['pescado', 'pescados'], words: FISH },
  { names: ['sesamo', 'ajonjoli'], words: SESAME },
  { names: ['carne', 'carnes'], words: MEAT },
];

function containsAny(text: string, words: string[]) {
  return words.some((w) => hasFoodWord(text, w));
}

function stripPlantDairy(text: string) {
  return foldFood(text)
    .replace(/\b(leche|bebida) de (coco|almendra|almendras|soya|soja|avena|arroz)\b/g, '$2')
    .replace(/\bmantequilla de mani\b/g, 'mani')
    .replace(/\bmantequilla de mani\b/g, 'mani');
}

export type FoodConflict = { kind: 'allergy' | 'intolerance' | 'diet' | 'avoid' | 'dislike'; term: string };

export function foodSingulars(term: string): string[] {
  const t = foldFood(term);
  const out = new Set([t, foodKey(t)]);
  if (t.endsWith('ces')) out.add(`${t.slice(0, -3)}z`);
  if (t.endsWith('es')) out.add(t.slice(0, -2));
  if (t.endsWith('s')) out.add(t.slice(0, -1));
  return [...out].filter(Boolean).map(foodKey);
}

function restrictionTerms(term: string): string[] {
  let t = foldFood(term)
    .replace(/^(?:alergia|alergico|alergica|intolerancia|intolerante)\s+(?:a\s+(?:la|los|las|el)\s+|a\s+|al\s+)/, '')
    .replace(/^(?:el|la|los|las)\s+/, '');
  if (['leche de vaca', 'proteina de la leche', 'proteina lactea', 'proteinas de la leche'].includes(t)) t = 'leche';
  if (['nueces de arbol', 'frutos secos de arbol'].includes(t)) t = 'frutos secos';
  if (t === 'frutos de mar') t = 'mariscos';
  const variants = foodSingulars(t);
  // Conserva el término original y añade su forma singular para cubrir plurales.
  return [...new Set([foldFood(term), ...variants])].filter(Boolean);
}

export function customFoodRules(profile: FoodProfile) {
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

/** Revisa nombre, ingredientes y, para recetas, instrucciones. */
export function foodConflict(profile: FoodProfile | null | undefined, texts: string[]): FoodConflict | null {
  if (!profile) return null;
  const rules = customFoodRules(profile);
  if (profile.restrictions === 'declared' || rules.excluded.length) {
    const declared = profile.restrictions === 'declared';
    const expand = (terms: string[]) => [...new Set(terms.flatMap(restrictionTerms))];
    profile = {
      ...profile,
      restrictions: 'declared',
      allergies: declared ? expand(profile.allergies) : [],
      intolerances: declared ? expand(profile.intolerances) : [],
      avoids: expand([...(declared ? profile.avoids : []), ...rules.excluded]),
      dislikes: declared ? expand(profile.dislikes) : [],
    };
  }
  const raw = foldFood(texts.filter(Boolean).join(' . '));
  const check = (terms: string[], kind: FoodConflict['kind']): FoodConflict | null => {
    for (const term of terms) {
      const t = foldFood(term);
      if (!t) continue;
      const group = GROUPS.find((g) => g.names.includes(t));
      const isDairy = group?.words === DAIRY;
      const hay = isDairy ? stripPlantDairy(raw) : raw;
      if (containsAny(hay, group ? group.words : [t])) return { kind, term };
    }
    return null;
  };
  if (profile.restrictions === 'declared') {
    const strict = check(profile.allergies, 'allergy') || check(profile.intolerances, 'intolerance');
    if (strict) return strict;
  }
  const custom = foldFood(profile.customDiet);
  const vegan = profile.diet === 'vegana' || /\bvegan[oa]\b/.test(custom);
  const vegetarian = vegan || profile.diet === 'vegetariana' || /\bvegetarian[oa]\b/.test(custom);
  if (vegetarian && containsAny(raw, [...MEAT, ...FISH, ...SHELLFISH])) return { kind: 'diet', term: vegan ? 'vegana' : 'vegetariana' };
  if (vegan && (containsAny(stripPlantDairy(raw), DAIRY) || containsAny(raw, [...EGGS, 'miel']))) return { kind: 'diet', term: 'vegana' };
  if (profile.restrictions === 'declared') {
    return check(profile.avoids, 'avoid') || check(profile.dislikes, 'dislike');
  }
  return null;
}

export function recipeAllowed(profile: FoodProfile | null | undefined, recipe: { title: string; ingredients: Array<{ name: string }>; steps?: string[]; description?: string }) {
  return !foodConflict(profile, [recipe.title, ...recipe.ingredients.map((i) => i.name), ...(recipe.steps || []), recipe.description || '']);
}

/** Solo lo necesario para personalizar; sin identificadores del usuario. */
export function profileForAi(profile: FoodProfile | null | undefined) {
  if (!profile) return null;
  return {
    people: profile.people,
    days: profile.days,
    diet: profile.diet,
    customDiet: profile.customDiet,
    allergies: profile.allergies,
    intolerances: profile.intolerances,
    avoids: profile.avoids,
    dislikes: profile.dislikes,
    style: profile.style,
  };
}
