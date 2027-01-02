import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';

const fixture = JSON.parse(readFileSync(new URL('../../fixtures/field/synthetic-ux.json', import.meta.url), 'utf8'));
assert.equal(fixture.origin, 'synthetic');
await AsyncStorage.setItem('demeter_mercado_v1', JSON.stringify(fixture.state));

const store = await import('./store.ts');
const x = await import('../domain/expiry.ts');
const { availableFoods } = await import('../domain/meals.ts');
await store.initStore();

const [trip, old] = fixture.state.trips;
const [eggs, plain, rice, cheese] = trip.items;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

// Lotes en unidades de contenido; se guardan en la unidad de compra.
assert.equal(x.expiryContentPerPack(eggs), 30);
assert.equal(x.expiryContentPerPack(plain), null);
assert.equal(x.expiryContentPerPack({ ...rice, packQty: 500, packUnit: 'g' }), null);
const scale = x.expiryScale(eggs, eggs.expiryBatches);
assert.equal(scale.format(1), '30 huevos');
assert.equal(scale.unit(1), 'huevo');
assert.equal(scale.store(15), 0.5);
assert.equal(scale.show(scale.store(7)), 7);
assert.equal(x.expiryScale(eggs, [], false).format(2), '2 cubetas');

// Consumir huevo por huevo cierra el lote sin residuos.
let one = [{ id: 'a', date: '2027-01-12', qty: 1, status: 'available' }];
for (let i = 0; i < 30; i++) one = x.consumeExpiryBatch(eggs, one, 'a', Math.min(scale.store(1), x.expiryBatchAmounts(one[0]).available));
assert.equal(one[0].status, 'consumed');

// Comidas y recordatorios siguen leyendo las mismas cantidades.
await store.consumeItemExpiryBatch(trip.id, eggs.id, 'e1', scale.store(6));
const foods = availableFoods(store.getState().trips, trip.id, '2027-01-10');
near(foods.find((f) => f.expires === '2027-01-12').qty, 24);
assert.equal(x.expiryReminders(store.getState().trips, { enabled: true, daysBefore: 3 }, 'America/Bogota').length, 5);

// Lotes antiguos: no se reescriben solos y se pueden releer como contenido.
const legacy = store.getState().trips.find((t) => t.id === old.id).items[0];
assert.deepEqual(legacy.expiryBatches, old.items[0].expiryBatches);
assert.equal(x.expiryScale(legacy, legacy.expiryBatches).content, false);
const fixed = x.legacyContentBatches(legacy, legacy.expiryBatches);
assert.deepEqual(fixed.map((b) => b.qty), [1, 1]);
await store.setItemExpiryBatches(old.id, legacy.id, fixed);
assert.equal(x.legacyContentBatches(legacy, fixed), null);

// Cambios de unidad.
assert.equal(x.expiryUnitFactor(rice, { unit: 'g' }), 1000);
assert.equal(x.expiryUnitFactor(eggs, { ...eggs, unit: 'und' }), 30);
assert.equal(x.expiryUnitFactor({ unit: 'und' }, eggs), 1 / 30);
assert.equal(x.expiryUnitFactor(eggs, { ...eggs, unit: 'botella' }), null);
assert.equal(x.expiryUnitFactor(cheese, { unit: 'kg' }), null);
const row = (id) => store.getActiveTrip().items.find((i) => i.id === id);
await store.updateItem(eggs.id, { qty: 60, unit: 'und', packQty: null, packUnit: null });
assert.equal(row(eggs.id).expiryBatches[0].qty, 30);
near(row(eggs.id).expiryBatches[0].consumedQty, 6);
await store.updateItem(cheese.id, { qty: 1, unit: 'kg' });
assert.equal(row(cheese.id).expiryBatches[0].qty, 0.5);
const { item: more } = await store.addItem({ ...eggs, expiryBatches: eggs.expiryBatches });
await store.updateItem(more.id, { qty: 2, unit: 'und' });
assert.equal(row(more.id).expiryBatches[0].qty, 1);

assert.equal(x.parseExpiryDate('2027-02-29'), null);

console.log('fieldUx ok');
