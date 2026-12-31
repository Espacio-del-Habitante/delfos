import assert from 'node:assert/strict';
import { defaultFoodProfile } from './planning.ts';
import {
  buildMarketProposal,
  historyReady,
  horizonQty,
  mealRepeatCap,
  proposalBudgetRef,
  proposalTotals,
  purchaseHabits,
  priceBook,
  withQuantity,
} from './marketProposal.ts';

const now = new Date('2026-12-31T12:00:00-05:00');
const base = { ...defaultFoodProfile(), restrictions: 'none' };
const slots = ['desayuno', 'almuerzo', 'cena'];
const build = (p = {}, o = {}, trips = []) => buildMarketProposal({ ...base, ...p }, { slots, ...o }, { trips, now });

function trip(id, date, items) {
  return { id, status: 'closed', createdAt: date, closedAt: date, items };
}
function line(name, qty, unit, amount, pack) {
  return { id: name, name, qty, unit, amount, category: 'granos', ...(pack || {}) };
}

// Antes: 3 personas, 30 días, estilo económico, sin historial → 24 latas.
const beforeLike = build({ people: 3, days: 30, style: 'economico' }, { slots: ['almuerzo', 'cena'], variety: 'media' });
const tuna = beforeLike.items.find((i) => i.name === 'Atún');
if (tuna) {
  assert.ok(tuna.qty < 24, `el plan ya no concentra el atún: ${tuna.qty}`);
  const times = beforeLike.plan.meals.filter((m) => m.ingredients.some((i) => i.name === 'Atún')).reduce((s, m) => s + m.times, 0);
  assert.ok(times <= mealRepeatCap(30), `las veces del atún salen del plan: ${times}`);
  assert.ok(tuna.qty <= 3 * mealRepeatCap(30), `latas acordes al plan: ${tuna.qty}`);
  assert.equal(tuna.usage.need, tuna.usage.uses.reduce((s, u) => s + u.qty, 0));
  assert.equal(tuna.usage.need, tuna.usage.uses.reduce((s, u) => s + u.qty, 0));
}
for (const meal of beforeLike.plan.meals) assert.ok(meal.times <= mealRepeatCap(30), meal.title);

// Hogares y horizontes, sin historial: cantidades estimadas, sin precio inventado.
for (const people of [1, 2, 3, 4]) {
  for (const days of [7, 14, 30]) {
    const d = build({ people, days });
    assert.ok(d.items.length > 0, `${people}x${days}`);
    assert.ok(d.items.every((i) => i.usage?.estimated), 'sin historial la cantidad es estimación');
    const totals = proposalTotals(d.items, []);
    assert.equal(totals.known, 0);
    assert.equal(totals.pending, d.items.length);
    assert.equal(totals.total, null);
    for (const slot of slots) {
      assert.equal(d.plan.meals.filter((m) => m.slot === slot).reduce((s, m) => s + m.times, 0), days);
    }
    for (const item of d.items) {
      const need = d.plan.meals.reduce((s, m) => s + m.ingredients.filter((x) => x.name === item.name).reduce((t, x) => t + x.qty * m.times * people, 0), 0);
      assert.ok(Math.abs(need - item.usage.need) < 0.05, item.name);
    }
  }
}

// Una compra no alcanza. Dos compras con tres productos recurrentes sí, sin pedir tres meses.
const once = [trip('a', '2026-12-20T15:00:00.000Z', [line('Arroz', 1, 'kg', 4000), line('Leche', 1, 'lt', 3500), line('Huevos', 1, 'cubeta', 16000, { packQty: 30, packUnit: 'und' })])];
assert.equal(historyReady(once), false);
const twice = [
  trip('a', '2026-12-06T15:00:00.000Z', [line('Arroz', 1, 'kg', 4000), line('Leche', 1, 'lt', 3500), line('Huevos', 1, 'cubeta', 16000, { packQty: 30, packUnit: 'und' }), line('Atún', 2, 'lata', 9000, { packQty: 100, packUnit: 'g' })]),
  trip('b', '2026-12-20T15:00:00.000Z', [line('Arroz', 1, 'kg', 4200), line('Leche', 1, 'lt', 3600), line('Huevos', 1, 'cubeta', 16500, { packQty: 30, packUnit: 'und' }), line('Atún', 40, 'lata', 160000, { packQty: 100, packUnit: 'g' })]),
];
assert.equal(historyReady(twice), true);
const habits = purchaseHabits(priceBook(twice, now));
const rice = habits.find((h) => h.key === 'arroz');
assert.equal(rice.recurrent, true);
assert.equal(rice.medianQty, 1);
assert.ok(rice.intervalDays >= 13 && rice.intervalDays <= 15);
assert.equal(rice.priceLow, 4000);
assert.equal(rice.priceHigh, 4200);
assert.equal(rice.lastPrice, 4200);
assert.equal(rice.lastDate.slice(0, 10), '2026-12-20');
assert.ok(rice.qtyHigh >= rice.qtyLow);
const tunaHabit = habits.find((h) => h.key === 'atun');
assert.equal(tunaHabit.medianQty, 2, 'la compra atípica de 40 latas no mueve la mediana');
assert.ok(horizonQty(rice, 14) > 0.8 && horizonQty(rice, 14) < 1.3);

const planned = build({ people: 2, days: 14 }, {}, twice);
assert.ok(planned.items.every((i) => !i.usage?.estimated));
const habitual = build({ people: 2, days: 14 }, { mode: 'habitual' }, twice);
assert.equal(habitual.plan.mode, 'habitual');
assert.equal(habitual.plan.meals.length, 0);
assert.ok(habitual.items.some((i) => i.name === 'Arroz'));
assert.ok(habitual.items.every((i) => i.usage.purchases >= 2));
const fallback = build({ people: 1, days: 7 }, { mode: 'habitual' }, []);
assert.equal(fallback.plan.mode, 'habitual');
assert.ok(fallback.plan.meals.length > 0);
assert.ok(fallback.items.every((i) => i.usage.estimated));
assert.equal(proposalTotals(fallback.items, []).known, 0);

// Historial con techo: el plan no compra muy por encima de la cantidad habitual.
const capped = build({ people: 3, days: 30, style: 'economico' }, { slots: ['almuerzo', 'cena'] }, twice);
const cappedTuna = capped.items.find((i) => i.name === 'Atún');
if (cappedTuna) assert.ok(cappedTuna.qty <= horizonQty(tunaHabit, 30) * 1.25 + 1, `atún ${cappedTuna.qty}`);

// Preferencias, presupuesto y edición manual.
const veg = build({ diet: 'vegetariana', people: 2, days: 7 });
assert.ok(veg.items.every((i) => !/pollo|carne|atún|cerdo/i.test(i.name)));
const allergic = build({ restrictions: 'declared', allergies: ['Huevo'], people: 1, days: 7 });
assert.ok(allergic.items.every((i) => i.name !== 'Huevos'));
assert.equal(proposalBudgetRef({ budget: null, days: 30 }, 300000), 300000);
assert.equal(proposalBudgetRef({ budget: 120000, days: 30 }, 300000), 120000);
assert.equal(proposalBudgetRef({ budget: null, days: 7 }, 300000), null);
const edited = withQuantity(veg.items[0], veg.items[0].qty + 1);
assert.equal(edited.usage.edited, true);
assert.equal(edited.qty, veg.items[0].qty + 1);

// El presupuesto no cambia la lista.
const a = build({ people: 2, days: 7, budget: 1000 });
const b = build({ people: 2, days: 7, budget: 900000 });
assert.deepEqual(a.items.map((i) => [i.name, i.qty]), b.items.map((i) => [i.name, i.qty]));

console.log('proposalEngine ok');
