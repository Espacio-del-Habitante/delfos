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

console.log('planning.integration check ok');
