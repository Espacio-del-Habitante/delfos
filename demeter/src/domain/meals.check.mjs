import assert from 'node:assert/strict';
import {
  LOCAL_RECIPES,
  addDays,
  availableFoods,
  buildMealPlan,
  consolidateIngredients,
  dayEnergy,
  ingredientCalories,
  mealAllowed,
  parseStructuredRecipes,
  planMissing,
  rankRecipes,
  recipeEnergy,
  recipeMissing,
  scaleRecipe,
  sumCalories,
  usesFood,
} from './meals.ts';
import { defaultFoodProfile, validateRecipe } from './planning.ts';

const profile = (patch = {}) => ({ ...defaultFoodProfile(), people: 2, restrictions: 'none', ...patch });
const recipe = (ingredients, patch = {}) => ({
  id: 'test',
  title: 'Prueba',
  servings: 2,
  minutes: 20,
  ingredients,
  steps: ['Mezclar y servir.'],
  slots: ['almuerzo'],
  source: 'local',
  ...patch,
});
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

const base = recipe([
  { name: 'pollo', qty: 300, unit: 'g', state: 'crudo' },
  { name: 'arroz', qty: 200, unit: 'g', state: 'crudo' },
  { name: 'verduras', qty: 100, unit: 'g', state: 'crudo' },
]);
assert.deepEqual(scaleRecipe(base, 4).ingredients.map((i) => i.qty), [600, 400, 200]);
assert.deepEqual(scaleRecipe(scaleRecipe(base, 4), 2).ingredients, base.ingredients);
assert.equal(base.ingredients[0].qty, 300);
assert.throws(() => scaleRecipe(base, 0));
assert.throws(() => scaleRecipe(base, 1.5));

const rice = (qty, unit = 'g', state = 'crudo') => ({ name: 'arroz', qty, unit, state });
assert.equal(consolidateIngredients([rice(200), rice(300)])[0].qty, 500);
assert.equal(consolidateIngredients([rice(200), rice(0.3, 'kg')])[0].qty, 500);
assert.equal(consolidateIngredients([rice(200), rice(300, 'g', 'cocido')]).length, 2);
assert.equal(consolidateIngredients([rice(200), rice(1, 'paq')]).length, 2);

// E17: fixture exclusivamente aritmético.
assert.deepEqual(sumCalories([450, 650, 500]), { kcal: 1600, known: 3, unknown: [], partial: false });

close(ingredientCalories(rice(100)), 365);
close(ingredientCalories(rice(100, 'g', 'cocido')), 130);
close(ingredientCalories({ name: 'arroz cocido', qty: 100, unit: 'g' }), 130);
assert.equal(ingredientCalories({ name: 'arroz cocido', qty: 100, unit: 'g', state: 'crudo' }), null);
assert.equal(ingredientCalories({ name: 'arroz', qty: 100, unit: 'g' }), null);
assert.equal(ingredientCalories(rice(1, 'paq')), null);
close(ingredientCalories({ name: 'huevos', qty: 2, unit: 'und', state: 'crudo' }), 143);

// E18
const partial = recipe([rice(200), { name: 'ingrediente misterioso', qty: 10, unit: 'g', state: 'natural' }]);
const energy = recipeEnergy(partial);
assert.equal(energy.total.kcal, 730);
assert.equal(energy.perServing.kcal, 365);
assert.equal(energy.total.partial, true);
assert.deepEqual(energy.total.unknown, ['ingrediente misterioso']);
const day = dayEnergy([
  { id: '1', date: '2026-12-27', slot: 'almuerzo', recipe: recipe([rice(200)]) },
  { id: '2', date: '2026-12-27', slot: 'cena', recipe: partial },
]);
assert.equal(day.total.kcal, 1460);
assert.equal(day.perServing.partial, true);

const today = '2026-12-27';
const item = (id, name, qty, unit = 'g', extra = {}) => ({ id, name, qty, unit, ...extra });
const trip = (id, items, extra = {}) => ({
  id, status: 'closed', createdAt: `${today}T12:00:00Z`, closedAt: `${today}T12:00:00Z`, items, ...extra,
});
const trips = [
  trip('active', [item('a', 'Arroz', 100)], { status: 'open', closedAt: null }),
  trip('recent', [
    item('b', 'Arroz', 400, 'g', {
      expiryBatches: [
        { id: '1', date: '2026-12-29', qty: 100, status: 'available' },
        { id: '2', date: '2026-12-29', qty: 100, status: 'consumed' },
        { id: '3', date: '2026-12-29', qty: 100, status: 'discarded' },
        { id: '4', date: '2026-12-26', qty: 100, status: 'available' },
      ],
    }),
    item('c', 'Leche', 1, 'lt', { expiryBatches: [{ id: '5', date: '2026-12-30', status: 'consumed' }] }),
    item('d', 'Huevos', 1, 'cubeta', { packQty: 12, packUnit: 'und' }),
    item('e', 'Jabón', 1, 'und', { category: 'aseo' }),
  ]),
  trip('old', [item('f', 'Papa', 500)], { closedAt: '2026-11-01T12:00:00Z' }),
  trip('void', [item('g', 'Papa', 500)], { voided: true }),
  trip('inactive', [item('h', 'Papa', 500)], { status: 'open' }),
];
const snapshot = structuredClone(trips);
const available = availableFoods(trips, 'active', today);
assert.equal(available.filter((a) => a.name === 'Arroz').reduce((n, a) => n + a.qty, 0), 0.2);
assert.ok(!available.some((a) => ['Leche', 'Papa', 'Jabón'].includes(a.name)));
assert.equal(available.find((a) => a.name === 'Huevos').qty, 12);

const plan = [
  { id: '1', date: today, slot: 'almuerzo', recipe: recipe([rice(200)]) },
  { id: '2', date: today, slot: 'cena', recipe: recipe([rice(300)]) },
];
close(planMissing(plan, available)[0].qty, 300);
close(recipeMissing(recipe([rice(200)]), available, '2026-12-30')[0].qty, 100);
assert.deepEqual(trips, snapshot);

for (const r of LOCAL_RECIPES) {
  assert.ok(validateRecipe(r), r.title);
  assert.equal(recipeEnergy(r).total.partial, false, `${r.title}: ${recipeEnergy(r).total.unknown}`);
}
for (const diet of ['vegetariana', 'vegana']) {
  const p = profile({ diet });
  for (const slot of ['desayuno', 'almuerzo', 'cena', 'adicional']) {
    assert.ok(LOCAL_RECIPES.some((r) => r.slots.includes(slot) && mealAllowed(p, r)), `${diet} ${slot}`);
  }
}
const allergic = profile({ restrictions: 'declared', allergies: ['huevo'], diet: 'vegetariana' });
assert.equal(mealAllowed(allergic, LOCAL_RECIPES.find((r) => r.id === 'local-huevos-tomate')), false);
assert.equal(mealAllowed(allergic, LOCAL_RECIPES.find((r) => r.id === 'local-pollo-arroz')), false);
assert.equal(mealAllowed(profile({ diet: 'personalizada', customDiet: 'Sin gluten' }), LOCAL_RECIPES.find((r) => r.id === 'local-pasta-queso')), false);
assert.ok(usesFood(LOCAL_RECIPES[0], 'bananas'));
assert.ok(usesFood(LOCAL_RECIPES.find((r) => r.id === 'local-pollo-arroz'), 'pollo'));

let seq = 0;
const vegan = profile({ diet: 'vegana' });
const existing = [{ id: 'existing', date: today, slot: 'desayuno', recipe: LOCAL_RECIPES[0] }];
const built = buildMealPlan({
  dates: [today, addDays(today, 1)],
  recipes: rankRecipes(LOCAL_RECIPES, vegan, []),
  existing,
  profile: vegan,
  servings: 3,
  additional: false,
  makeId: () => `m${++seq}`,
});
assert.equal(built.length, 5);
assert.ok(built.every((m) => mealAllowed(vegan, m.recipe) && m.recipe.servings === 3 && m.slot !== 'adicional'));

const validAi = { ...LOCAL_RECIPES[0], calories: 99999 };
const parsed = parseStructuredRecipes(JSON.stringify({
  recipes: [
    validAi,
    { ...LOCAL_RECIPES[1], title: 'Receta incompatible' },
    { ...LOCAL_RECIPES[2], ingredients: [{ name: 'papa', qty: -1, unit: 'g', state: 'crudo' }] },
    { ...LOCAL_RECIPES[4], title: 'Comida para perder peso' },
    { ...LOCAL_RECIPES[6], slots: ['desconocido'] },
    { ...LOCAL_RECIPES[8], ingredients: [{ name: 'papa', qty: 10, unit: 'cucharada', state: 'crudo' }] },
  ],
}), vegan, 4, () => `ai${++seq}`);
assert.equal(parsed.recipes.length, 1);
assert.equal(parsed.rejected, 5);
assert.equal(parsed.recipes[0].servings, 4);
assert.equal(parsed.recipes[0].ingredients[0].qty, 200);
assert.equal('calories' in parsed.recipes[0], false);
assert.equal(parseStructuredRecipes('invalid', vegan, 2, () => 'x').recipes.length, 0);
assert.equal(parseStructuredRecipes('{"recipes":{}}', vegan, 2, () => 'x').recipes.length, 0);

console.log('meals domain check ok');
