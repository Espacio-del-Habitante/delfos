import assert from 'node:assert/strict';
import { defaultFoodProfile } from './planning.ts';
import {
  adjustProposalToBudget,
  availableMarketFoods,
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
assert.equal(initialMarketProfile('fitness').diet, 'proteina');
assert.equal(initialMarketProfile('divertido').diet, 'variada');
assert.equal(initialMarketProfile('excentrico').diet, 'variada');

const one = localMarketProposal(base, []);
assert.ok(one.length >= 6);
assert.equal(new Set(one.map((i) => proposalKey(i.name))).size, one.length);
assert.ok(one.every((i) => FOOD_GROUPS.some((g) => g.id === proposalGroup(i))));
assert.ok(one.every((i) => proposalEstimate([], i) === null));
assert.deepEqual(proposalTotals(one, []), { known: 0, pending: one.length });

const two = localMarketProposal({ ...base, people: 2, days: 14 }, []);
assert.equal(two.find((i) => i.name === 'Arroz')?.qty ?? 2, 2);
const riceOne = availableMarketFoods(base, []).find((i) => i.name === 'Arroz');
const riceTwo = availableMarketFoods({ ...base, people: 2, days: 14 }, []).find((i) => i.name === 'Arroz');
assert.equal(riceTwo.qty, riceOne.qty * 4);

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
assert.ok(habitual.some((i) => i.name === 'Kimchi'));
assert.ok(!availableMarketFoods(vegan, trips).some((i) => i.name === 'Kimchi'));
assert.deepEqual(localMarketProposal({ ...base, style: 'habitual' }, []), localMarketProposal({ ...base, style: 'economico' }, []));

const rice = { name: 'Arroz', qty: 1, unit: 'kg', category: 'granos' };
const eggs = { name: 'Huevos', qty: 6, unit: 'und', category: 'proteina' };
const parse = (items, profile = base) => parseMarketProposal(JSON.stringify({ items }), profile, trips);
const valid = parse([{ ...rice, price: 1, amount: 1, estimatedAmount: 1 }, eggs]);
assert.equal(valid.length, 2);
assert.deepEqual(Object.keys(valid[0]).sort(), ['category', 'id', 'name', 'qty', 'unit']);
assert.equal(proposalEstimate(trips, valid[0]), 4000);
assert.equal(parse([{ ...rice, name: 'arroz blanco', qty: 500, unit: 'g' }])[0].name, 'Arroz');

for (const bad of [
  { ...rice, qty: 0 },
  { ...rice, qty: -1 },
  { ...rice, qty: '1' },
  { ...rice, qty: 1000 },
  { ...rice, unit: 'lt' },
  { ...rice, unit: 'cucharada' },
  { ...rice, category: 'lacteos' },
  { ...rice, category: 'inventada' },
  { ...rice, name: 'Producto desconocido' },
  { ...eggs, qty: 1.5 },
]) assert.equal(parse([bad]), null, JSON.stringify(bad));

assert.equal(parse([rice, { ...rice, name: 'Arroz blanco' }]), null);
assert.equal(parse([eggs], vegan), null);
assert.equal(parse([]), null);
assert.equal(parseMarketProposal('no es json', base, trips), null);
assert.equal(parseMarketProposal('[]', base, trips), null);

const unknown = { id: 'p_papa', name: 'Papa', qty: 1, unit: 'kg', category: 'verduras' };
const adjusted = adjustProposalToBudget([...valid, unknown], 5000, trips);
assert.deepEqual(adjusted, adjustProposalToBudget([...valid, unknown], 5000, trips));
assert.ok(proposalTotals(adjusted, trips).known <= 5000);
assert.deepEqual(adjusted.find((i) => i.name === 'Papa'), unknown);
assert.equal(proposalTotals(adjusted, trips).pending, 1);
assert.deepEqual(adjustProposalToBudget(valid, 100000, trips), valid);
assert.deepEqual(adjustProposalToBudget([...valid, unknown], 1, trips), [unknown]);

assert.equal(validMarketProfile({ ...base, people: 0 }), null);
assert.equal(validMarketProfile({ ...base, budget: -5 }), null);
console.log('marketProposal domain ok');
