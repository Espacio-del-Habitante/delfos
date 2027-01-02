import { buildStructuredRecipesPrompt } from '../domain/aiPrompts';
import { foodCategory } from '../domain/food';
import {
  LOCAL_RECIPES,
  availableFoods,
  buildMealPlan,
  mealAllowed,
  mealToday,
  parseStructuredRecipes,
  planMissing,
  rankRecipes,
  recipeMissing,
  scaleRecipe,
  shoppingName,
  usesFood,
  type ConsolidatedIngredient,
} from '../domain/meals';
import {
  foodConflict,
  profileForAi,
  validDateOnly,
  validateRecipe,
  type MealSlot,
  type StructuredRecipe,
} from '../domain/planning';
import { uid } from '../shared/format';
import { uiCopy } from '../shared/uiCopy';
import { aiReady, completeJson } from './aiComplete';
import {
  addPlannedItems,
  getActiveTrip,
  getAiSettings,
  getPlanning,
  getState,
  initStore,
  subscribe,
  updatePlanning,
} from './store';

export { initStore as initMeals, subscribe as subscribeMeals };

export function getMealContext() {
  const state = getState();
  const planning = getPlanning();
  const available = availableFoods(state.trips, state.activeTripId, mealToday());
  const profile = planning.profile;
  const saved = new Map(planning.savedRecipes.map((r) => [r.id, r]));
  const all = [
    ...planning.savedRecipes,
    ...LOCAL_RECIPES.filter((r) => !saved.has(r.id)),
  ];
  return {
    planning,
    profile,
    available,
    all,
    recipes: rankRecipes(all, profile, available),
    cart: getActiveTrip()?.status !== 'closed' ? getActiveTrip()?.items || [] : [],
  };
}

function checkedRecipe(recipe: StructuredRecipe) {
  const valid = validateRecipe(recipe);
  if (!valid) throw new Error(uiCopy.meals.invalidRecipe);
  if (!mealAllowed(getPlanning().profile, valid)) throw new Error(uiCopy.meals.incompatible);
  return valid;
}

export async function saveMealRecipe(recipe: StructuredRecipe) {
  const valid = checkedRecipe(recipe);
  await updatePlanning((p) => ({
    ...p,
    savedRecipes: p.savedRecipes.some((r) => r.id === valid.id)
      ? p.savedRecipes.map((r) => (r.id === valid.id ? valid : r))
      : [valid, ...p.savedRecipes],
  }));
}

export async function deleteSavedMealRecipe(id: string) {
  await updatePlanning((p) => ({
    ...p,
    savedRecipes: p.savedRecipes.filter((r) => r.id !== id),
  }));
}

export async function setPlannedMeal(input: {
  date: string;
  slot: MealSlot;
  recipe: StructuredRecipe;
  mealId?: string;
}) {
  const recipe = checkedRecipe(input.recipe);
  if (!validDateOnly(input.date)) throw new Error(uiCopy.meals.invalidDate);
  await updatePlanning((p) => {
    if (input.mealId) {
      if (!p.meals.some((m) => m.id === input.mealId)) throw new Error(uiCopy.meals.mealGone);
      return {
        ...p,
        meals: p.meals.map((m) => (m.id === input.mealId ? { ...m, recipe } : m)),
      };
    }
    const existing = input.slot === 'adicional'
      ? undefined
      : p.meals.find((m) => m.date === input.date && m.slot === input.slot);
    if (existing) {
      return {
        ...p,
        meals: p.meals.map((m) => (m.id === existing.id ? { ...m, recipe } : m)),
      };
    }
    return {
      ...p,
      meals: [...p.meals, { id: uid('meal'), date: input.date, slot: input.slot, recipe }],
    };
  });
}

export async function removePlannedMeal(id: string) {
  await updatePlanning((p) => ({ ...p, meals: p.meals.filter((m) => m.id !== id) }));
}

export async function createMealPlan(input: {
  dates: string[];
  slots: MealSlot[];
  servings: number;
  generated?: StructuredRecipe[];
}) {
  const ctx = getMealContext();
  const ids = new Set(ctx.all.map((r) => r.id));
  const recipes = rankRecipes(
    [...(input.generated || []).filter((r) => !ids.has(r.id)), ...ctx.all],
    ctx.profile,
    ctx.available,
  );
  let count = 0;
  await updatePlanning((p) => {
    const added = buildMealPlan({
      dates: input.dates,
      recipes,
      existing: p.meals,
      profile: p.profile,
      servings: input.servings,
      additional: input.slots.includes('adicional'),
      slots: input.slots,
      makeId: () => uid('meal'),
    });
    count = added.length;
    return { ...p, meals: [...p.meals, ...added] };
  });
  return count;
}

export async function generateMealRecipes(input: {
  servings: number;
  focus?: string | null;
}): Promise<{ recipes: StructuredRecipe[]; source: 'ai' | 'local'; notice?: string }> {
  const ctx = getMealContext();
  const focus = input.focus || null;
  try {
    const ai = getAiSettings();
    if (!aiReady(ai)) throw new Error('AI unavailable');
    const prompt = buildStructuredRecipesPrompt({
      profile: profileForAi(ctx.profile),
      available: ctx.available
        .filter((a) => !foodConflict(ctx.profile, [a.name]))
        .slice(0, 60)
        .map(({ name, qty, unit }) => ({ name, qty, unit })),
      servings: input.servings,
      focus,
    });
    const raw = await completeJson(ai, prompt, undefined, { feature: 'recetas' });
    const current = getPlanning().profile;
    const parsed = parseStructuredRecipes(raw, current, input.servings, () => uid('recipe'), focus);
    if (!parsed.recipes.length) throw new Error('No valid recipes');
    return {
      recipes: parsed.recipes,
      source: 'ai',
      notice: parsed.rejected ? uiCopy.meals.rejected(parsed.rejected) : undefined,
    };
  } catch {
    const current = getMealContext();
    const recipes: StructuredRecipe[] = [];
    for (const r of rankRecipes(current.all, current.profile, current.available, focus)) {
      if (focus && !usesFood(r, focus)) continue;
      try {
        recipes.push(scaleRecipe(r, input.servings));
      } catch {
        continue;
      }
      if (recipes.length === 3) break;
    }
    return { recipes, source: 'local', notice: uiCopy.meals.fallback };
  }
}

export type ShoppingSource =
  | { kind: 'recipe'; recipe: StructuredRecipe; date?: string }
  | { kind: 'plan'; dates: string[] };

export function currentMissing(source: ShoppingSource) {
  const ctx = getMealContext();
  if (source.kind === 'recipe') {
    if (!mealAllowed(ctx.profile, source.recipe)) return [];
    return recipeMissing(source.recipe, ctx.available, source.date);
  }
  return planMissing(
    ctx.planning.meals.filter(
      (m) => source.dates.includes(m.date) && mealAllowed(ctx.profile, m.recipe),
    ),
    ctx.available,
  );
}

let adding = false;

export async function addMealIngredients(
  source: ShoppingSource,
  selected: ConsolidatedIngredient[],
  authorized: boolean,
) {
  if (!authorized) throw new Error(uiCopy.meals.authorization);
  if (!selected.length) return { added: 0, skipped: [] as string[] };
  if (adding) throw new Error(uiCopy.meals.saving);
  adding = true;
  try {
    const current = currentMissing(source);
    const items = selected.map((s) => {
      const found = current.find((c) => c.key === s.key);
      if (!found || Math.abs(found.qty - s.qty) > 1e-6) {
        throw new Error(uiCopy.meals.changedMissing);
      }
      return {
        name: shoppingName(found),
        qty: found.qty,
        unit: found.unit,
        category: foodCategory(found.name),
      };
    });
    // La cantidad faltante ya descuenta el carrito; el usuario autoriza agregar solo la diferencia.
    return await addPlannedItems(items, { checkDiet: true, skipDuplicates: false });
  } finally {
    adding = false;
  }
}
