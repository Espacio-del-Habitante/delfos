import assert from 'node:assert/strict';
import { defaultFoodProfile } from './planning.ts';
import {
  availableFoodNames,
  buildMarketProposal,
  initialMarketProfile,
  localMarketProposal,
  marketFoodConflict,
  parseMarketProposal,
  proposalEstimate,
  proposalGroup,
  proposalKey,
  proposalTotals,
  validMarketProfile,
} from './marketProposal.ts';
import { FOOD_GROUPS } from './food.ts';

const base = defaultFoodProfile();
assert.equal(initialMarketProfile().diet, 'variada');

const one = localMarketProposal(base, []);
assert.ok(one.length >= 6);
assert.equal(new Set(one.map((i) => proposalKey(i.name))).size, one.length);
assert.ok(one.every((i) => FOOD_GROUPS.some((g) => g.id === proposalGroup(i))));
assert.ok(one.every((i) => proposalEstimate([], i) === null));
const empty = proposalTotals(one, []);
assert.deepEqual([empty.known, empty.pending, empty.total], [0, one.length, null]);

const two = localMarketProposal({ ...base, people: 2, days: 14 }, []);
const riceOne = one.find((i) => i.name === 'Arroz');
const riceTwo = two.find((i) => i.name === 'Arroz');
assert.ok(riceTwo && riceOne && riceTwo.usage.need > riceOne.usage.need * 2);
const ricePair = localMarketProposal({ ...base, people: 2 }, []).find((i) => i.name === 'Arroz');
assert.ok(ricePair && Math.abs(ricePair.usage.need - riceOne.usage.need * 2) < 0.05);

const vegan = { ...base, diet: 'vegana', restrictions: 'declared', allergies: ['Maní', 'Almendras'], intolerances: ['Soya'], avoids: ['Cilantro'], dislikes: ['Tomates'] };
for (const name of ['Pechuga de pollo', 'Huevos', 'Leche', 'Miel', 'Maní', 'Almendras', 'Tofu', 'Tomate']) {
  assert.ok(marketFoodConflict(vegan, name), `${name} debe excluirse`);
}
assert.equal(marketFoodConflict(vegan, 'Maní').kind, 'allergy');
assert.equal(marketFoodConflict(vegan, 'Tomate').kind, 'dislike');
const safe = localMarketProposal(vegan, []);
assert.ok(safe.length > 0);
assert.ok(safe.every((i) => !marketFoodConflict(vegan, i.name)));

const custom = { ...base, diet: 'personalizada', customDiet: 'Me gusta el salmón, sin cebolla ni ajo' };
assert.ok(marketFoodConflict(custom, 'Cebolla'));
assert.ok(marketFoodConflict(custom, 'Ajo'));
assert.ok(localMarketProposal(custom, []).some((i) => i.name === 'Salmón'));

const trip = (items, extra = {}) => ({
  status: 'closed', createdAt: '2026-12-01', closedAt: '2026-12-01', items, ...extra,
});
const trips = [
  trip([
    { name: 'Arroz', qty: 1, unit: 'kg', amount: 4000, category: 'granos' },
    { name: 'Huevos', qty: 12, unit: 'und', amount: 12000, category: 'proteina' },
    { name: 'Manzanas', qty: 4, unit: 'und', amount: 8000, category: 'frutas' },
    { name: 'Kimchi', qty: 1, unit: 'paq', amount: 10000, category: 'verduras' },
  ]),
  trip([{ name: 'Arroz', qty: 1, unit: 'kg', amount: 99999 }], { status: 'open' }),
  trip([{ name: 'Arroz', qty: 1, unit: 'kg', amount: 88888 }], { voided: true }),
];
assert.equal(proposalEstimate(trips, { name: 'Arroz', qty: 500, unit: 'g' }), 2000);
assert.equal(proposalEstimate(trips, { name: 'Manzana', qty: 2, unit: 'und' }), 4000);
assert.equal(proposalEstimate(trips, { name: 'Arroz', qty: 1, unit: 'und' }), null);
assert.equal(proposalEstimate(trips, { name: 'Papa', qty: 1, unit: 'kg' }), null);

const habitual = localMarketProposal({ ...base, style: 'habitual' }, trips);
assert.ok(habitual.some((i) => i.name === 'Arroz'));
assert.ok(!habitual.some((i) => i.name === 'Kimchi'), 'solo entran ingredientes usados en comidas');
assert.ok(!availableFoodNames(vegan).includes('Huevos'));
assert.deepEqual(localMarketProposal({ ...base, style: 'habitual' }, [], { variety: 'baja' }), localMarketProposal({ ...base, style: 'economico' }, [], { variety: 'baja' }));

const lunch = { slots: ['almuerzo'] };
const rice = { slot: 'almuerzo', title: 'Arroz de la casa', ingredients: ['Arroz', 'Huevos'] };
const parse = (meals, profile = base) => parseMarketProposal(JSON.stringify({ meals }), profile, lunch, { trips });
const valid = parse([{ ...rice, price: 1, amount: 1, estimatedAmount: 1, qty: 500 }]);
const riceItem = valid.items.find((i) => i.name === 'Arroz');
assert.deepEqual(Object.keys(riceItem).sort(), ['category', 'id', 'name', 'qty', 'unit', 'usage']);
assert.equal(proposalEstimate(trips, riceItem), (riceItem.qty * riceItem.usage.size * 4));
assert.ok(parse([{ ...rice, ingredients: ['arroz blanco'] }]).items.some((i) => i.name === 'Arroz'));

for (const bad of [
  { ...rice, title: '' },
  { ...rice, ingredients: [] },
  { ...rice, ingredients: 'Arroz' },
  { ...rice, ingredients: ['Producto desconocido'] },
  { ...rice, ingredients: ['Arroz', 'Arroz blanco'] },
  { ...rice, slot: 'cena' },
  { slot: 'almuerzo', id: 'inventada' },
]) assert.equal(parse([bad]), null, JSON.stringify(bad));

assert.equal(parse([rice, rice]), null);
assert.equal(parse([rice], vegan), null);
const filtered = parse([rice, { slot: 'almuerzo', title: 'Arroz con maní', ingredients: ['Arroz', 'maní'] }, { slot: 'almuerzo', title: 'Arroz solo', ingredients: ['Arroz'] }], vegan);
assert.equal(filtered.plan.meals[0].title, 'Arroz solo');
assert.equal(parse([]), null);
assert.equal(parseMarketProposal('no es json', base, lunch, { trips }), null);
assert.equal(parseMarketProposal('[]', base, lunch, { trips }), null);

const items = buildMarketProposal(base, {}, { trips }).items;
assert.deepEqual(buildMarketProposal({ ...base, budget: 1 }, {}, { trips }).items, items);
assert.equal(proposalTotals(items, trips, 1).budget, 'over');

assert.equal(validMarketProfile({ ...base, people: 0 }), null);
assert.equal(validMarketProfile({ ...base, budget: -5 }), null);
console.log('marketProposal domain ok');
