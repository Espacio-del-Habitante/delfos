import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  initStore,
  startTrip,
  addItem,
  updateItem,
  removeItem,
  setCheckout,
  closeTrip,
  tripTotal,
  getActiveTrip,
  exportBackupObject,
  restoreFromBackupObject,
  listTrips,
  getState,
} from './store.ts';
import { tripLineTotal } from '../domain/stats.ts';

await initStore();
await startTrip({ budget: 100000 });

const lines = [
  ['Cubeta de huevos x30', 2, 33000, 'proteina'],
  ['Tocineta 135 g', 1, 10950, 'proteina'],
  ['Chorizo 300 g', 1, 12250, 'proteina'],
  ['Salchicha 240 g', 1, 10750, 'proteina'],
  ['Mozzarella 500 g', 1, 13950, 'lacteos'],
  ['Lomo de cerdo', 1.055, 26776, 'proteina'],
];
for (const [name, qty, amount, category] of lines) {
  await addItem({ name, qty, unit: name.startsWith('Lomo') ? 'kg' : 'und', amount, category });
}
assert.equal(tripTotal(getActiveTrip()), 107676);

const eggs = getActiveTrip().items.find((i) => i.name.startsWith('Cubeta'));
await updateItem(eggs.id, { qty: 3, amount: 49500 });
assert.equal(tripTotal(getActiveTrip()), 124176);
const bacon = getActiveTrip().items.find((i) => i.name.startsWith('Tocineta'));
await removeItem(bacon.id);
assert.equal(tripTotal(getActiveTrip()), 113226);

const saved = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
const open = saved.trips.find((t) => t.id === saved.activeTripId);
assert.equal(open.items.reduce((s, i) => s + i.amount, 0), 113226);

await assert.rejects(() => addItem({ name: 'malo', qty: 0, amount: 1000, category: 'otros' }), /cantidad/);
await assert.rejects(() => addItem({ name: 'malo', qty: 1, amount: -5, category: 'otros' }), /precio/);
await assert.rejects(() => addItem({ name: 'malo', qty: 1, amount: 0, category: 'otros' }), /precio/);

await setCheckout({ ticketTotal: 110000 });
const closed = await closeTrip();
assert.equal(closed.status, 'closed');
assert.equal(closed.receipt.ticketTotal, 110000);
const again = await closeTrip().catch((e) => e);
assert.ok(again instanceof Error || again.status === 'closed');
assert.equal(listTrips().filter((t) => t.status === 'closed').length, 1);
const hist = getState().products['cubeta de huevos x30']?.priceHistory || [];
assert.equal(hist.filter((h) => h.tripId === closed.id).length, 1);

const backup = exportBackupObject();
assert.equal(backup.state.trips.filter((t) => t.status === 'closed')[0].items.length, 5);
await restoreFromBackupObject(backup);
assert.equal(
  listTrips().find((t) => t.id === closed.id).items.reduce((s, i) => s + Number(i.amount || 0), 0),
  113226,
);

const reconstruction = JSON.parse(
  readFileSync(new URL('../../fixtures/mercapp-backup-2026-12-05.reconstruction.json', import.meta.url), 'utf8'),
);
await restoreFromBackupObject(reconstruction);
const histTrip = listTrips().find((t) => t.status === 'closed' && t.items.length === 35);
assert.ok(histTrip);
assert.equal(histTrip.receipt.ticketTotal, 651960);
assert.equal(tripLineTotal(histTrip), 532673);
assert.equal(histTrip.items.find((i) => i.name === 'carne molida').qty, 1530);
await restoreFromBackupObject(reconstruction);
assert.equal(listTrips().filter((t) => t.items.length === 35).length, 1);

await assert.rejects(() => restoreFromBackupObject(null), /vacío|datos|backup/i);
await assert.rejects(() => restoreFromBackupObject({ app: 'otra', state: {} }), /MercApp/);

console.log('store.integration check ok');

{
  const { deleteAppData, updateSettings, updatePlanning, getPlanning } = await import('./store.ts');
  const { writeAiApiKey, readAiApiKey } = await import('./secureSecrets.ts');
  const { defaultFoodProfile } = await import('../domain/planning.ts');

  await restoreFromBackupObject(backup);
  await updateSettings({ budgetDefault: 321000, monthlyBudget: 900000 });
  await updatePlanning((p) => ({ ...p, profile: defaultFoodProfile() }));
  await startTrip({ budget: 50000 });
  await addItem({ name: 'leche', qty: 1, amount: 5000, category: 'lacteos' });
  await writeAiApiKey('test-key');
  await AsyncStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
  await AsyncStorage.setItem('demeter_expiry_reminders_v1', '{}');

  const before = structuredClone(getState());
  const setItem = AsyncStorage.setItem;
  AsyncStorage.setItem = async () => { throw new Error('storage failure'); };
  await assert.rejects(() => deleteAppData('markets'), /storage failure/);
  AsyncStorage.setItem = setItem;
  assert.deepEqual(getState(), before);

  await deleteAppData('markets');
  assert.equal(listTrips().length, 0);
  assert.equal(getActiveTrip(), null);
  assert.deepEqual(getState().products, {});
  assert.deepEqual(getState().settings, before.settings);
  assert.deepEqual(getPlanning(), before.planning);
  assert.deepEqual(JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1')).trips, []);
  assert.equal(await AsyncStorage.getItem('@tour_guide:mercapp-welcome-v3'), 'completed');

  await deleteAppData('all');
  assert.deepEqual(await AsyncStorage.getAllKeys(), []);
  assert.equal(await readAiApiKey(), '');
  assert.equal(getState().settings.budgetDefault, 200000);
  assert.equal(getPlanning().profile, null);
  assert.equal(listTrips().length, 0);

  await startTrip({ budget: 10000 });
  assert.equal(listTrips().length, 1);
  console.log('delete data check ok');
}

// Aceptación del respaldo de referencia: septiembre a diciembre de 2026.
{
  const stats = await import('../domain/stats.ts');
  const { personalInflation } = await import('../domain/personalInflation.ts');
  const { formatCopInput } = await import('../shared/format.ts');
  const { budgetStatus } = await import('../domain/money.ts');
  const { ticketGapRisky } = await import('../domain/checkoutGuard.ts');
  const { tripMatchesSearch } = await import('../shared/searchText.ts');
  const store = await import('./store.ts');

  const reference = JSON.parse(
    readFileSync(new URL('../../fixtures/mercapp-backup-pruebas-sep-dic-2026.json', import.meta.url), 'utf8'),
  );
  const now = new Date('2026-12-27T17:00:00-05:00');
  const rounded = (value) => Math.round(value * 100) / 100;

  await restoreFromBackupObject(reference);
  assert.deepEqual(exportBackupObject().state.trips, reference.state.trips);
  assert.deepEqual(JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1')).trips, reference.state.trips);

  const closed = store.listClosedTrips();
  const trips = store.listStatsTrips();
  assert.equal(closed.length, 5);
  const total = stats.spentTotal(trips);
  assert.equal(total, 634600);
  assert.equal(total / closed.length, 126920);

  const monthly = stats.monthlySpendPoints(trips, 12, now);
  assert.deepEqual(
    monthly.map(({ key, value, incomplete }) => [key, value, incomplete]),
    [
      ['2026-09', 53000, false],
      ['2026-10', 57600, false],
      ['2026-11', 61000, false],
      ['2026-12', 463000, true],
    ],
  );
  assert.equal(stats.monthlySpendSummary(trips, getState().settings.monthlyBudget, '2026-12', now).incomplete, true);

  const comparison = stats.equivalentMonthComparison(trips, '2026-12', now);
  assert.equal(comparison.comparable, true);
  assert.equal(comparison.partial, true);
  assert.equal(rounded(comparison.pct), 659.02);
  assert.equal(stats.unreconciledTotal(trips), 2200);
  assert.equal(stats.idealMonthlyMarket(store.getProducts(), 12, now).total, 61000);

  const prices = stats.priceChangeRows(store.getProducts());
  for (const [name, expected] of [['huevos x30', 14.29], ['carne molida', -6.25], ['papa', 0]]) {
    const row = prices.find((item) => item.name === name);
    assert.ok(row, name);
    assert.equal(row.deltaPct, expected, name);
  }
  const insufficient = stats.filterPriceRows(prices, 'insufficient', 'name');
  assert.ok(insufficient.length > 0);
  assert.ok(insufficient.every((row) => row.status === 'insufficient'));
  assert.equal(insufficient.length, prices.filter((row) => row.status === 'insufficient').length);

  const inflation = personalInflation(trips, { range: 'all', now }).selected;
  assert.equal(inflation.baseMonth, '2026-09');
  assert.equal(inflation.month, '2026-12');
  assert.equal(inflation.status, 'ready');
  assert.equal(inflation.incomplete, true);
  assert.equal(rounded(inflation.pct), 15.47);
  assert.equal(inflation.difference, 8200);
  assert.equal(rounded(inflation.coveragePct), 42.86);
  assert.equal(inflation.baseCost, 53000);
  assert.equal(inflation.currentCost, 61200);

  // El establecimiento es opcional y se conserva en respaldos; la diferencia pequeña queda registrada.
  await addItem({ name: 'arroz', qty: 1, amount: 17500, category: 'granos' });
  await setCheckout({ ticketTotal: 17504, storeName: '  Tienda   Éxito  ' });
  const named = await closeTrip();
  assert.equal(named.storeName, 'Tienda Éxito');
  assert.equal('storeName' in named.receipt, false);
  assert.equal(stats.tripReconcile(named).gap, 4);
  assert.equal(tripMatchesSearch(named, 'exito'), true);
  await restoreFromBackupObject(exportBackupObject());
  assert.equal(listTrips().find((trip) => trip.id === named.id).storeName, 'Tienda Éxito');

  await startTrip({ budget: 100000 });
  await addItem({ name: 'pan', qty: 1, amount: 5000, category: 'harinas' });
  await setCheckout({ ticketTotal: null, storeName: '   ' });
  const unnamed = await closeTrip();
  assert.equal(unnamed.storeName, 'MercApp');
  assert.equal(stats.tripPaidTotal(unnamed), 5000);

  assert.equal(formatCopInput(''), '');
  assert.equal(formatCopInput('17504'), '$17.504');
  assert.equal(formatCopInput('$17.5040', '$17.504'), '$175.040');
  assert.equal(formatCopInput('$17504', '$17.504'), '$1.504');
  assert.equal(formatCopInput('$17.50', '$17.504'), '$1.750');
  assert.equal(ticketGapRisky(17504, 17500), false);
  assert.equal(ticketGapRisky(19000, 17500), true);
  assert.deepEqual([0, 79.99, 80, 100, 100.01].map(budgetStatus), ['available', 'available', 'near', 'near', 'over']);

  await restoreFromBackupObject(reference);
  console.log('reference backup acceptance check ok');
}
