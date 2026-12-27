import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';

const fixtures = JSON.parse(readFileSync(new URL('../../fixtures/evolution/states.json', import.meta.url), 'utf8'));
await AsyncStorage.setItem('demeter_mercado_v1', JSON.stringify(fixtures.legacy));

const store = await import('./store.ts');
const { defaultFoodProfile } = await import('../domain/planning.ts');

await store.initStore();
assert.deepEqual(store.getState().trips, fixtures.legacy.trips);
assert.equal(store.getPlanning().profile, null);

const profile = {
  ...defaultFoodProfile(),
  people: 2,
  days: 7,
  restrictions: 'declared',
  allergies: ['maní'],
};
const recipe = {
  id: 'r1', title: 'Arroz con lentejas', servings: 2, minutes: 30,
  ingredients: [{ name: 'arroz', qty: 200, unit: 'g', state: 'crudo' }],
  steps: ['Cocinar el arroz.'], slots: ['almuerzo'], source: 'local',
};
await store.updatePlanning((p) => ({
  ...p,
  profile,
  savedRecipes: [recipe],
  meals: [{ id: 'm1', date: '2027-01-10', slot: 'almuerzo', recipe }],
}));

const result = await store.addPlannedItems([
  { name: 'arroz', qty: 1, unit: 'kg', category: 'granos', estimatedAmount: 4800 },
  { name: 'lentejas', qty: 500, unit: 'g', category: 'granos' },
  { name: 'banano', qty: 3, unit: 'und', category: 'frutas' },
  { name: 'Arroz', qty: 2, unit: 'kg', category: 'granos' },
], { checkDiet: true });
assert.equal(result.added, 3);
assert.deepEqual(result.skipped, ['Arroz']);
const trip = store.getActiveTrip();
assert.equal(trip.items.length, 3);
assert.equal(trip.items[0].amount, null);
assert.equal(trip.items[0].estimatedAmount, 4800);
assert.equal(store.tripTotal(trip), 0);

await assert.rejects(() => store.addPlannedItems([
  { name: 'papa', qty: 1, unit: 'kg', category: 'verduras' },
  { name: 'mantequilla de maní', qty: 1, unit: 'und', category: 'otros' },
], { checkDiet: true }), /compatible/);
assert.equal(store.getActiveTrip().items.length, 3);

const rice = trip.items[0];
await store.setItemExpiryBatches(trip.id, rice.id, [
  { id: 'b1', date: '2027-01-13', status: 'available' },
  { id: 'b2', date: '2027-01-20', status: 'available' },
]);
await assert.rejects(() => store.setItemExpiryBatches(trip.id, rice.id, [
  { id: 'bad', date: '2027-02-30', status: 'available' },
]));
const closed = await store.closeTrip();
assert.equal(closed.items[0].expiryBatches.length, 2);

const backup = store.exportBackupObject();
await store.restoreFromBackupObject({ version: 1, app: 'mercapp', state: fixtures.legacy });
assert.equal(store.getPlanning().profile, null);
assert.deepEqual(store.getState().trips, fixtures.legacy.trips);

await store.restoreFromBackupObject(backup);
assert.deepEqual(store.getPlanning().profile, profile);
assert.equal(store.getPlanning().savedRecipes.length, 1);
assert.equal(store.getPlanning().meals.length, 1);
const restored = store.listTrips().find((t) => t.id === closed.id);
assert.deepEqual(restored.items[0].expiryBatches.map((b) => b.date), ['2027-01-13', '2027-01-20']);
assert.deepEqual(store.listTrips().find((t) => t.id === 'legacy'), fixtures.legacy.trips[0]);

const saved = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
assert.equal(saved.planning.profile.people, 2);
assert.equal(saved.settings.ai.api_key || '', '');


// Cantidades de lotes vinculadas a la compra y compatibilidad con respaldos anteriores.
{
  const eggTrip = await store.startTrip({ budget: 100000 });
  const split = [
    { id: 'egg1', date: '2027-01-13', qty: 1, status: 'available' },
    { id: 'egg2', date: '2027-01-20', qty: 1, status: 'available' },
  ];
  const baseEggs = { name: 'Huevos', qty: 2, unit: 'cubeta', amount: 40000, category: 'proteina', packQty: 30, packUnit: 'und' };
  await assert.rejects(() => store.addItem({ ...baseEggs, expiryBatches: [{ ...split[0], qty: 30 }] }));
  const { item: egg } = await store.addItem({ ...baseEggs, expiryBatches: split });
  assert.equal(egg.unit, 'cubeta');
  assert.equal(egg.packQty, 30);
  await assert.rejects(() => store.setItemExpiryBatches(eggTrip.id, egg.id, [split[0], { ...split[1], qty: 2 }]));
  await assert.rejects(() => store.updateItem(egg.id, { qty: 1 }));
  assert.equal(egg.qty, 2);

  await store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'egg1', 0.5);
  await assert.rejects(() => store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'egg1', 1));
  await assert.rejects(() => store.updateItem(egg.id, {
    expiryBatches: [{ ...egg.expiryBatches[0], qty: 0.25 }, egg.expiryBatches[1]],
  }));
  assert.equal(egg.expiryBatches[0].consumedQty, 0.5);
  const partialBackup = store.exportBackupObject();
  await store.restoreFromBackupObject(partialBackup);
  const restoredEgg = store.getState().trips.find((t) => t.id === eggTrip.id).items.find((i) => i.id === egg.id);
  assert.equal(restoredEgg.expiryBatches[0].consumedQty, 0.5);
  await store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'egg1');
  assert.equal(restoredEgg.expiryBatches[0].status, 'consumed');
  await assert.rejects(() => store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'egg1'));

  const { item: rice2 } = await store.addItem({
    name: 'Arroz conversión', qty: 2, unit: 'kg', amount: null, category: 'granos',
    expiryBatches: [{ id: 'r', date: '2027-02-01', qty: 1.5, status: 'available' }],
  });
  await store.consumeItemExpiryBatch(eggTrip.id, rice2.id, 'r', 0.5);
  await store.updateItem(rice2.id, { qty: 2000, unit: 'g' });
  assert.equal(rice2.expiryBatches[0].qty, 1500);
  assert.equal(rice2.expiryBatches[0].consumedQty, 500);

  const legacyBackup = store.exportBackupObject();
  const legacyEgg = legacyBackup.state.trips.find((t) => t.id === eggTrip.id).items.find((i) => i.id === egg.id);
  legacyEgg.expiryBatches = [
    { id: 'old1', date: '2026-01-13', qty: 30, status: 'available', unit: 'botella' },
    { id: 'old2', date: '2027-01-20', qty: 30, status: 'available' },
  ];
  await store.restoreFromBackupObject(legacyBackup);
  const oldEgg = () => store.getState().trips.find((t) => t.id === eggTrip.id).items.find((i) => i.id === egg.id);
  assert.deepEqual(oldEgg().expiryBatches, legacyEgg.expiryBatches);
  await store.updateItem(egg.id, { amount: 42000 });
  await store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'old1', 1);
  assert.equal(oldEgg().expiryBatches[0].qty, 30);
  assert.equal(oldEgg().expiryBatches[0].unit, 'botella');
  await assert.rejects(() => store.setItemExpiryBatches(eggTrip.id, egg.id, [
    ...oldEgg().expiryBatches,
    { id: 'old3', date: '2027-02-01', qty: 1, status: 'available' },
  ]));
  await store.consumeItemExpiryBatch(eggTrip.id, egg.id, 'old2');
  assert.equal(oldEgg().expiryBatches.length, 2);
  await store.setItemExpiryBatches(eggTrip.id, egg.id, [
    { ...oldEgg().expiryBatches[0], qty: 1 },
    { ...oldEgg().expiryBatches[1], qty: 1 },
  ]);
  assert.deepEqual(oldEgg().expiryBatches.map((b) => b.qty), [1, 1]);
  assert.deepEqual(
    JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1')).trips.find((t) => t.id === eggTrip.id).items.find((i) => i.id === egg.id).expiryBatches,
    oldEgg().expiryBatches,
  );
}

console.log('planning.integration check ok');
