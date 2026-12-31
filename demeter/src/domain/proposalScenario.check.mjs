import assert from 'node:assert/strict';
import fs from 'node:fs';
import { defaultFoodProfile, foodConflict, normalizePlanning } from './planning.ts';
import { AI_PROMPTS, buildMarketProposalPrompt } from './aiPrompts.ts';
import { PROPOSAL_FOODS, EXTRA_MEALS } from './proposalCatalog.ts';
import { LOCAL_RECIPES } from './meals.ts';
import {
  VARIETY_COUNT, applySubstitution, availableMeals, budgetSubstitutions, buildMarketProposal, catalogFood,
  changeVariety, coveredByPantry, defaultProposalOptions, expiryPantry, ingredientAlternatives,
  marketFoodConflict, mealAlternatives, parseMarketProposal, presentationsFor, priceBook, proposalCartPack,
  proposalPrice, proposalPromptInput, proposalTotals, replaceIngredient, replaceMeal, weeklyQty,
  withPresentation, withQuantity,
} from './marketProposal.ts';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/field/${f}`, import.meta.url), 'utf8'));
const fx = load('synthetic-proposal.json');
const real = load('real-backup-2026-12-29.json').state;
assert.equal(fx.origin, 'synthetic');
const now = new Date(fx.now);
const base = { ...defaultFoodProfile(), restrictions: 'none' };
const full = { trips: fx.fullHistory, now, book: priceBook(fx.fullHistory, now) };
const none = { trips: [], now };
const build = (p = {}, o = {}, ctx = none) => buildMarketProposal({ ...base, ...p }, o, ctx);
const near = (a, b) => Math.abs(a - b) < 0.05;

// Catálogo coherente.
for (const m of availableMeals(base, defaultProposalOptions(), none)) {
  for (const i of m.ingredients) assert.ok(catalogFood(i.name)?.name === i.name && i.qty > 0, `${m.id}: ${i.name}`);
}
assert.equal(availableMeals(base, defaultProposalOptions(), none).length, EXTRA_MEALS.length + LOCAL_RECIPES.length);
assert.equal(catalogFood('Aceite vegetal').category, 'despensa');

function justified(d, p) {
  for (const slot of d.plan.slots) {
    assert.equal(d.plan.meals.filter((m) => m.slot === slot).reduce((s, m) => s + m.times, 0), p.days, slot);
  }
  assert.equal(new Set(d.items.map((i) => i.id)).size, d.items.length);
  for (const i of d.items) {
    const u = i.usage;
    assert.ok(u && u.uses.length > 0, `${i.name} sin justificación`);
    assert.ok(u.uses.every((x) => x.meal && x.times > 0 && x.qty > 0));
    assert.ok(near(u.uses.reduce((s, x) => s + x.qty, 0), u.need), i.name);
    const expected = d.plan.meals.reduce((s, m) => s + m.ingredients.filter((x) => x.name === i.name).reduce((t, x) => t + x.qty * m.times * p.people, 0), 0);
    assert.ok(near(expected, u.need), i.name);
    const bought = i.qty * u.size;
    const missing = u.need - (u.stock || 0);
    assert.ok(bought >= missing * 0.95 - 0.01, `${i.name}: compra ${bought} < ${missing}`);
  }
}

// Escenario C: tamaños de hogar.
const needs = [];
for (const sc of fx.scenarios) {
  const d = build(sc, { slots: ['desayuno', 'almuerzo', 'cena', 'adicional'] });
  justified(d, sc);
  needs.push(d.items.filter((i) => i.usage.base === 'g').reduce((s, i) => s + i.usage.need, 0) / (sc.people * sc.days));
  const tuna = d.items.find((i) => i.name === 'Atún');
  if (tuna) assert.ok(tuna.usage.need / (sc.people * sc.days) < 40, 'el atún depende de las comidas que lo usan');
  for (const i of d.items) {
    const w = weeklyQty(i, sc.days);
    if (sc.days > 7 && i.usage.perishable) assert.ok(w > 0 && w <= i.qty);
    else assert.equal(w, null);
  }
}
for (const n of needs) assert.ok(n > 500 && n < 2000, `gramos por persona y día: ${n}`);
const one = build({ people: 1 });
const two = build({ people: 2 });
one.items.forEach((i, n) => assert.ok(near(two.items[n].usage.need, i.usage.need * 2)));

// Solo las comidas elegidas.
const lunch = build({}, { slots: ['almuerzo'] });
assert.ok(lunch.plan.meals.every((m) => m.slot === 'almuerzo'));
assert.ok(lunch.items.length < one.items.length);

// Variedad configurable.
const count = (d) => d.plan.meals.filter((m) => m.slot === 'almuerzo').length;
const [low, mid, high] = ['baja', 'media', 'alta'].map((variety) => build({}, { variety }));
assert.deepEqual([low, mid, high].map(count), [VARIETY_COUNT.baja, VARIETY_COUNT.media, VARIETY_COUNT.alta]);
assert.equal(count(changeVariety(low, base, 'alta', none)), 6);
assert.equal(count(changeVariety(high, base, 'baja', none)), 2);
assert.equal(count(build({ days: 1 }, { variety: 'alta' })), 1);

// Despensa y vencimientos.
const rice = one.items.find((i) => i.name === 'Arroz');
const withPantry = build({}, { pantry: [{ name: 'Arroz', qty: null }] });
assert.ok(!withPantry.items.some((i) => i.name === 'Arroz'));
assert.ok(coveredByPantry(withPantry.plan, base).includes('Arroz'));
const partial = build({}, { pantry: [{ name: 'Arroz', qty: 100 }] }).items.find((i) => i.name === 'Arroz');
assert.equal(partial.usage.stock, 100);
const expTrips = [{ id: 't', status: 'closed', createdAt: fx.now, closedAt: fx.now, items: [
  { id: 'a', name: 'Arroz', qty: 5, unit: 'kg', amount: 20000, category: 'granos', expiryBatches: [{ id: 'b', date: '2026-12-31', status: 'available' }] },
  { id: 'c', name: 'Leche', qty: 1, unit: 'lt', amount: 4000, category: 'lacteos', expiryBatches: [{ id: 'd', date: '2026-12-01', status: 'available' }] },
] }];
const exp = expiryPantry(expTrips, base, '2026-12-30');
assert.deepEqual(exp, [{ name: 'Arroz', qty: 5000, expires: '2026-12-31' }]);
const expRice = build({}, { pantry: exp }).items.find((i) => i.name === 'Arroz');
assert.ok(near(expRice.usage.stock, (expRice.usage.need * 2) / 7));

// Sin historial.
let t = proposalTotals(one.items, [], 100000);
assert.deepEqual([t.known, t.pending, t.total, t.budget], [0, one.items.length, null, 'unknown']);

// Historial parcial y precios antiguos.
const book = priceBook(fx.partialHistory, now);
const probe = (name, qty, unit, size, b = 'g') => proposalPrice(book, { name, qty, unit, usage: { need: qty * size, base: b, size, uses: [] } });
const hist = probe('Arroz', 2, 'bolsa', 500);
assert.equal(hist.kind, 'historical');
assert.equal(hist.amount, 5000);
assert.ok(hist.date.startsWith('2026-12-20'));
assert.equal(hist.bought.packQty, 500);
assert.deepEqual(probe('Arroz', 1, 'bolsa', 1000).reasons, ['presentacion']);
assert.deepEqual(probe('Leche', 1, 'bolsa', 1000, 'ml').reasons, ['antiguo']);
const chicken = probe('Pechuga de pollo', 1, 'kg', 1000);
assert.equal(chicken.kind, 'estimated');
assert.deepEqual(chicken.range, [17000, 19000]);
assert.equal(probe('Tomate', 1, 'kg', 1000).kind, 'none', 'las estimaciones no son historial');
const mixed = build({}, {}, { trips: fx.partialHistory, now });
t = proposalTotals(mixed.items, book, 10000000);
assert.ok(t.known > 0 && t.pending > 0 && t.total === null && t.budget === 'unknown');

// Presupuesto como techo.
const priced = build({ people: 2 }, {}, full);
const cost = proposalTotals(priced.items, full.book).total;
assert.ok(cost > 0);
for (const budget of [1000, cost, cost * 100]) assert.deepEqual(build({ people: 2, budget }, {}, full), priced);
assert.equal(proposalTotals(priced.items, full.book, cost * 100).budget, 'within');
assert.deepEqual(budgetSubstitutions(priced, { ...base, people: 2, budget: cost * 100 }, full.book), []);
const tight = { ...base, people: 2, budget: Math.round(cost * 0.8) };
assert.equal(proposalTotals(priced.items, full.book, tight.budget).budget, 'over');
const subs = budgetSubstitutions(priced, tight, full.book);
assert.ok(subs.length > 0);
assert.equal(new Set(subs.map((s) => s.to)).size, subs.length);
const cheaper = applySubstitution(priced, tight, subs[0], full.book);
assert.equal(proposalTotals(cheaper.items, full.book).known, cost - subs[0].saving);
justified(cheaper, tight);

// Dieta y alergias, también en sustituciones.
for (const extra of [
  { diet: 'vegetariana' },
  { diet: 'vegana' },
  { restrictions: 'declared', allergies: ['Maní', 'Huevo', 'Leche'], intolerances: ['Gluten'] },
  { diet: 'personalizada', customDiet: 'Me gusta el salmón, sin gluten ni cebolla' },
]) {
  const p = { ...base, ...extra, budget: 1000 };
  const d = buildMarketProposal(p, { slots: ['desayuno', 'almuerzo', 'cena', 'adicional'], variety: 'alta' }, full);
  assert.ok(d.items.length > 5);
  justified(d, p);
  const safe = (n) => assert.ok(!marketFoodConflict(p, n) && !foodConflict(p, [n]), n);
  d.items.forEach((i) => { safe(i.name); ingredientAlternatives(p, i.name).forEach(safe); });
  budgetSubstitutions(d, p, full.book, 50).forEach((s) => safe(s.to));
  mealAlternatives(d, p, 0, full).forEach((m) => m.ingredients.forEach((i) => safe(i.name)));
}
const veg = { ...base, diet: 'vegetariana' };
const vegDraft = buildMarketProposal(veg, {}, none);
assert.ok(vegDraft.items.every((i) => i.category !== 'proteina' || ['Huevos', 'Tofu'].includes(i.name)));
assert.equal(replaceIngredient(vegDraft, veg, vegDraft.items[0].name, 'Pechuga de pollo', priceBook([])), null);
assert.equal(replaceIngredient(vegDraft, veg, vegDraft.items[0].name, 'Chorizo santarrosano', priceBook([])), null);
assert.ok(build({ diet: 'personalizada', customDiet: 'Me gusta el salmón' }).items.some((i) => i.name === 'Salmón'));

// Ediciones.
const opt = presentationsFor('Arroz').find((o) => o.size === 1000);
const big = withPresentation(rice, opt);
assert.equal(big.qty, Math.ceil(rice.usage.need / 1000 - 0.05));
assert.deepEqual(proposalCartPack(big), { packQty: 1, packUnit: 'kg' });
assert.equal(withQuantity(rice, 7).usage.edited, true);
const swapped = replaceIngredient(one, base, 'Arroz', 'Quinua', priceBook([]));
assert.ok(!swapped.items.some((i) => i.name === 'Arroz'));
assert.equal(swapped.items.find((i) => i.name === 'Quinua').usage.replaced, 'Arroz');
justified(swapped, base);
const custom = replaceIngredient(one, base, 'Arroz', 'Cebada perlada', priceBook([]));
assert.ok(custom.items.some((i) => i.name === 'Cebada perlada'));
const alt = mealAlternatives(one, base, 0, none)[0];
const reswapped = replaceMeal(one, base, 0, alt, priceBook([]));
assert.equal(reswapped.plan.meals[0].id, alt.id);
justified(reswapped, base);

// IA.
assert.equal(AI_PROMPTS.marketProposal.version, 2);
const prompt = buildMarketProposalPrompt({ profile: null, ...proposalPromptInput({ ...base, budget: 123456 }, {}, full) });
assert.ok(!prompt.includes('123456'));
const parse = (v, p = base, o = {}) => parseMarketProposal(typeof v === 'string' ? v : JSON.stringify(v), p, o, full);
const ai = parse(fx.ai.valid);
justified(ai, base);
assert.ok(ai.plan.meals.some((m) => m.title === 'Pollo guisado con arroz'));
assert.ok(!/"(price|amount|estimatedAmount)"/.test(JSON.stringify(ai)));
assert.equal(ai.plan.meals.find((m) => m.title === 'Pollo guisado con arroz').ingredients[1].qty, 80);
assert.equal(parse(fx.ai.incomplete), null);
for (const bad of fx.ai.invalid) {
  assert.equal(parse(bad), null);
  assert.equal(parse(bad, base, { slots: ['almuerzo'] }), null, JSON.stringify(bad));
}
const allergic = { ...base, restrictions: 'declared', allergies: ['Maní'] };
const filtered = parse({ meals: [
  { slot: 'adicional', title: 'Fruta con mantequilla de maní', ingredients: ['Banano'] },
  { slot: 'adicional', id: 'local-banano-mani' },
  { slot: 'adicional', id: 'm-papaya-limon' },
] }, allergic, { slots: ['adicional'] });
assert.ok(filtered.items.every((i) => i.name !== 'Maní'));

// Persistencia y compatibilidad.
const stored = normalizePlanning(JSON.parse(JSON.stringify({ profile: base, proposal: { ...priced, source: 'ai', createdAt: fx.now } })));
assert.deepEqual(stored.proposal.plan, priced.plan);
assert.deepEqual(stored.proposal.items, priced.items);
const legacy = normalizePlanning(real.planning);
assert.deepEqual(legacy.proposal, real.planning.proposal);
const realBook = priceBook(real.trips, now);
assert.ok(proposalTotals(legacy.proposal.items, realBook, legacy.profile.budget).pending > 0);
const again = buildMarketProposal(legacy.profile, {}, { trips: real.trips, now, book: realBook });
justified(again, legacy.profile);
assert.ok(again.items.every((i) => i.category !== 'otros'));
assert.ok(!realBook.byKey.has('pepino'), 'pepino de res no es pepino');
assert.ok(realBook.byKey.get('carne de cerdo').every((o) => !/tocineta/.test(o.name)));
assert.ok(PROPOSAL_FOODS.length > 50);
console.log('proposalScenario ok');
