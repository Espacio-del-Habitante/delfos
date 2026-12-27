import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  initStore, getPlanning, updatePlanning, startTrip, addItem, closeTrip,
  getActiveTrip, getState, updateAiSettings,
} from './store.ts';
import {
  addMealIngredients, createMealPlan, currentMissing, deleteSavedMealRecipe,
  generateMealRecipes, getMealContext, removePlannedMeal, saveMealRecipe, setPlannedMeal,
} from './meals.ts';
import { LOCAL_RECIPES, mealToday, scaleRecipe } from '../domain/meals.ts';
import { defaultFoodProfile } from '../domain/planning.ts';

await initStore();
const today = mealToday();
const profile = { ...defaultFoodProfile(), people: 2, diet: 'vegana', restrictions: 'declared', allergies: ['mani'] };
await updatePlanning((p) => ({ ...p, profile }));
await updateAiSettings({ cloud_enabled: false, provider: 'local', base_url: 'http://localhost:11434' });

const originalFetch = globalThis.fetch;
let response = null;
let calls = 0;
let lastPrompt = '';
globalThis.fetch = async (_url, options) => {
  calls++;
  lastPrompt = JSON.parse(options.body).messages.at(-1).content;
  if (response instanceof Error) throw new Error('HTTP 400');
  return {
    ok: true,
    json: async () => ({ message: { content: typeof response === 'string' ? response : JSON.stringify(response) } }),
  };
};

try {
  await startTrip({ budget: 100000 });
  await addItem({ name: 'Arroz', qty: 100, unit: 'g', amount: null, category: 'granos' });
  await closeTrip();

  response = {
    recipes: [
      { ...LOCAL_RECIPES.find((r) => r.id === 'local-lentejas-arroz'), calories: 1 },
      LOCAL_RECIPES.find((r) => r.id === 'local-pollo-arroz'),
      LOCAL_RECIPES.find((r) => r.id === 'local-banano-mani'),
    ],
  };
  const generated = await generateMealRecipes({ servings: 2 });
  assert.equal(generated.source, 'ai');
  assert.equal(generated.recipes.length, 1);
  assert.ok(generated.notice);
  assert.match(lastPrompt, /vegana/);
  assert.match(lastPrompt, /mani/);
  assert.match(lastPrompt, /Arroz/);
  assert.equal(getPlanning().savedRecipes.length, 0);
  assert.equal(getActiveTrip(), null);

  response = { recipes: [LOCAL_RECIPES[0]] };
  const focused = await generateMealRecipes({ servings: 2, focus: 'banano' });
  assert.equal(focused.source, 'ai');
  assert.match(lastPrompt, /"focus":"banano"/);

  response = 'respuesta inválida';
  const invalid = await generateMealRecipes({ servings: 2 });
  assert.equal(invalid.source, 'local');
  assert.ok(invalid.notice);
  assert.ok(invalid.recipes.length > 0);

  response = new Error('offline');
  const failed = await generateMealRecipes({ servings: 2, focus: 'banano' });
  assert.equal(failed.source, 'local');
  assert.ok(failed.notice);
  assert.ok(failed.recipes.every((r) => r.ingredients.some((i) => i.name === 'banano')));

  response = { recipes: [LOCAL_RECIPES.find((r) => r.id === 'local-pollo-arroz')] };
  assert.equal((await generateMealRecipes({ servings: 2 })).source, 'local');

  await updateAiSettings({ cloud_enabled: true, provider: 'gemini', api_key: '' });
  const before = calls;
  assert.equal((await generateMealRecipes({ servings: 2 })).source, 'local');
  assert.equal(calls, before);

  const saved = scaleRecipe(generated.recipes[0], 4);
  await saveMealRecipe(saved);
  assert.deepEqual(getPlanning().savedRecipes[0].ingredients, saved.ingredients);
  let persisted = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
  assert.equal(persisted.planning.savedRecipes[0].id, saved.id);

  const tripsBefore = structuredClone(getState().trips);
  const count = await createMealPlan({
    dates: [today],
    slots: ['desayuno', 'almuerzo', 'cena'],
    servings: 2,
  });
  assert.equal(count, 3);
  assert.equal(await createMealPlan({ dates: [today], slots: ['desayuno', 'almuerzo', 'cena'], servings: 2 }), 0);
  assert.equal(await createMealPlan({ dates: [today], slots: ['adicional'], servings: 2 }), 1);

  const lunch = getPlanning().meals.find((m) => m.slot === 'almuerzo');
  const replacement = LOCAL_RECIPES.find((r) => r.id === 'local-tofu-verduras');
  await setPlannedMeal({ date: today, slot: 'almuerzo', recipe: replacement, mealId: lunch.id });
  assert.equal(getPlanning().meals.find((m) => m.id === lunch.id).recipe.id, replacement.id);
  await assert.rejects(() => setPlannedMeal({
    date: today, slot: 'almuerzo', mealId: lunch.id,
    recipe: LOCAL_RECIPES.find((r) => r.id === 'local-pollo-arroz'),
  }));
  assert.equal(getPlanning().meals.find((m) => m.id === lunch.id).recipe.id, replacement.id);
  assert.deepEqual(getState().trips, tripsBefore);

  const source = { kind: 'plan', dates: [today] };
  const missing = currentMissing(source);
  assert.ok(missing.length > 1);
  await assert.rejects(() => addMealIngredients(source, [missing[0]], false));
  assert.equal(getActiveTrip(), null);

  const result = await addMealIngredients(source, [missing[0]], true);
  assert.equal(result.added, 1);
  assert.equal(getActiveTrip().items.length, 1);
  assert.equal(getActiveTrip().items[0].name, missing[0].name);
  assert.equal(getActiveTrip().items[0].amount, null);
  await assert.rejects(() => addMealIngredients(source, [missing[0]], true));
  assert.equal(getActiveTrip().items.length, 1);

  await updatePlanning((p) => ({
    ...p,
    profile: { ...profile, allergies: ['mani', 'lentejas'] },
  }));
  assert.ok(!getMealContext().recipes.some((r) => r.id === saved.id));
  assert.ok(getPlanning().savedRecipes.some((r) => r.id === saved.id));
  await assert.rejects(() => saveMealRecipe(saved));

  persisted = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
  assert.equal(persisted.planning.meals.length, 4);
  await removePlannedMeal(lunch.id);
  await deleteSavedMealRecipe(saved.id);
  assert.equal(getPlanning().meals.length, 3);
  assert.equal(getPlanning().savedRecipes.length, 0);
} finally {
  globalThis.fetch = originalFetch;
}

console.log('meals service check ok');
