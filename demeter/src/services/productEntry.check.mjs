import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as store from './store.ts';
import { submitEntry, resolvePending, savedPending, reinterpretWithAi, saveEditedItem, discardPending } from './productEntry.ts';

const items = () => store.getActiveTrip().items;
await store.initStore();
await store.startTrip({ budget: 500000, storeName: '  D1  La Flora ' });
assert.equal(store.getActiveTrip().storeName, 'D1 La Flora');

// Completar un producto pendiente sin duplicarlo.
await submitEntry('Una bolsa de arroz por 5000 g, llevo 2', 'dictado');
assert.deepEqual([items().length, items()[0].qty, items()[0].amount], [1, 2, null]);
await submitEntry('Cada una a 20700', 'dictado');
assert.deepEqual([items().length, items()[0].amount, items()[0].priceSource], [1, 41400, 'dictado']);
assert.equal((await submitEntry('Cada una a 20700')).tone, 'warn');
assert.equal(items().length, 1);

// El catálogo no recibe productos hasta cerrar.
assert.deepEqual(store.getProducts(), {});

// Precio ambiguo: borrador persistido y recuperable.
let r = await submitEntry('2 kilos de papa por 8 mil');
assert.equal(r.pending.kind, 'price');
assert.equal(items().length, 1);
assert.ok(JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1')).draft);
await resolvePending(savedPending(), 'each');
assert.equal(items()[1].amount, 16000);
assert.equal(savedPending(), null);

// Cantidad dudosa.
r = await submitEntry('bocadillo veintiún leño 5150 en total');
assert.equal(r.pending.kind, 'review');
await discardPending();
assert.equal(items().length, 2);

// Sugerencia de marca aprendida.
r = await submitEntry('queso colamta 9000');
assert.equal(r.pending.kind, 'brand');
await resolvePending(r.pending, 'accept');
assert.equal(items()[2].name, 'queso colanta');
assert.deepEqual(store.getVocabulary()[0].heard, ['colamta']);

// Presentaciones distintas no se fusionan.
await submitEntry('1 bolsa de arroz de 1 kg 5000');
assert.equal(items().length, 4);
await submitEntry('1 bolsa de arroz de 5 kg 20700');
assert.deepEqual([items().length, items()[0].qty, items()[0].amount], [4, 3, 62100]);

// Corrección por número y por nombre.
await submitEntry('cambia el número 2 a 3 kilos');
assert.deepEqual([items()[1].qty, items()[1].amount], [3, 24000]);
await submitEntry('#3 a 9500');
assert.equal(items()[2].amount, 9500);
await submitEntry('cambia el 3 a 2');
assert.equal(items()[1].qty, 3);
assert.equal(items()[2].qty, 2);
await submitEntry('cambia la papa a 20000');
assert.equal(items()[1].amount, 20000);
await submitEntry('quita el 4');
assert.equal(items().length, 3);
assert.equal((await submitEntry('quita el 9')).tone, 'warn');

// Vencimiento en la misma frase.
await submitEntry('yogur 6000 vence el 2027-05-10');
assert.equal(items()[3].expiryBatches[0].date, '2027-05-10');
assert.equal(items()[3].ref, 4);

// Editar recalcula categoría y aprende.
await store.addItem({ name: 'kfe molido', qty: 1, unit: 'und', amount: 10000, category: 'otros' });
const learned = await saveEditedItem({ ...items()[4] }, { name: 'cafe molido', category: 'otros' });
assert.equal(items()[4].category, 'bebidas');
assert.equal(learned.word, 'cafe');

// Respaldo con IA solo a pedido y con revisión.
await store.updateAiSettings({ cloud_enabled: true, provider: 'gemini', api_key: 'test', base_url: 'https://llm.test' });
r = await submitEntry('yogur griego de 500 por 19850');
assert.equal(r.pending.canUseAi, true);
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"name":"yogur griego","qty":1,"unit":"und","packQty":500,"packUnit":"g","total":19850}' }] } }] }));
const ai = await reinterpretWithAi(r.pending);
globalThis.fetch = realFetch;
assert.equal(items().length, 5);
await resolvePending(ai.pending, 'accept');
assert.deepEqual([items()[5].packQty, items()[5].priceSource], [500, 'ia']);

await store.closeTrip();
assert.ok(store.getProducts().arroz);

// Precio inusual frente al historial y sin reutilizar precios incompatibles.
await store.startTrip();
r = await submitEntry('yogur 30000');
assert.equal(r.pending.kind, 'review');
await discardPending();
await submitEntry('500 g de papa');
assert.equal(items()[0].amount, 3333);
await submitEntry('2 bolsas de papa de 1 kg');
assert.equal(items()[1].amount, null);

// Carrito extenso y respaldo.
for (let i = 1; i <= 55; i++) await submitEntry(`producto ${i} por ${1000 + i}`);
assert.equal(items().length, 57);
assert.equal(new Set(items().map((i) => i.ref)).size, 57);
const backup = store.exportBackupObject();
await store.restoreFromBackupObject(backup);
const { planning: _p, ...restored } = store.exportBackupObject().state;
assert.deepEqual(restored, backup.state);

const real = JSON.parse(readFileSync(new URL('../../fixtures/field/real-backup-2026-12-29.json', import.meta.url), 'utf8'));
await store.restoreFromBackupObject(real);
assert.deepEqual(store.listStatsTrips().map((t) => store.tripTotal(t)).sort((a, b) => a - b), [165740, 635653]);
assert.equal(store.suggestFromHistory('azucar').category, 'despensa');
await store.startTrip();
await store.addItem({ name: 'yogurt', qty: 1, unit: 'und', amount: 5000, category: 'lacteos' });
await store.closeTrip();
await store.startTrip();
await submitEntry('yogurt 5000');
assert.equal(items()[0].name, 'yogurt');
await submitEntry('galletas osorio');
assert.equal(items()[1].name, 'galletas oreo');
console.log('productEntry check ok');
