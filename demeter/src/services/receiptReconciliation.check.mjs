import assert from 'node:assert/strict';
import fs from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as store from './store.ts';
import { DEFAULT_AI } from './aiSettings.ts';
import { closeWithReconciliation, readReceiptPhoto, receiptAiStatus } from './receiptReconciliation.ts';
import { cartSignature, parseReceipt, reconcile, readReconciliation } from '../domain/receiptReconciliation.ts';
import { categoryBreakdown, spentTotal, unreconciledTotal } from '../domain/stats.ts';
import { personalInflation } from '../domain/personalInflation.ts';
import { monthKeyBogota, previousMonthKey } from '../domain/dates.ts';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/field/${f}.json`, import.meta.url), 'utf8'));
const S = load('synthetic-recon');
const image = 'data:image/jpeg;base64,AAAA';
await store.initStore();

// IA
let reply;
let calls = 0;
globalThis.fetch = async () => {
  calls++;
  if (reply instanceof Error) throw reply;
  return { ok: true, json: async () => ({ message: { content: reply } }) };
};
const cloud = { ...DEFAULT_AI, ...S.offline.ai };
reply = new TypeError('fetch failed');
assert.equal(await receiptAiStatus(DEFAULT_AI), 'unavailable');
await assert.rejects(readReceiptPhoto(image, DEFAULT_AI), { code: 'unavailable' });
assert.equal(await receiptAiStatus({ ...cloud, api_key: '' }), 'unavailable');
reply = new Error('timeout');
await assert.rejects(readReceiptPhoto(image, DEFAULT_AI), { code: 'timeout' });
reply = 'no json';
await assert.rejects(readReceiptPhoto(image, DEFAULT_AI), { code: 'invalid' });
reply = JSON.stringify(S.invalid.unreadable[0]);
await assert.rejects(readReceiptPhoto(image, DEFAULT_AI), { code: 'unreadable' });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
calls = 0;
assert.equal(await receiptAiStatus(cloud), 'offline');
await assert.rejects(readReceiptPhoto(image, cloud), { code: 'offline' });
assert.equal(calls, 0);

reply = JSON.stringify(S.closing.receipt);
const data = await readReceiptPhoto(image, DEFAULT_AI);
assert.equal(store.getState().trips.length, 0, 'leer no guarda');

// Respaldo real anterior sigue funcionando.
await store.restoreFromBackupObject(load('real-backup-2026-12-29'));
assert.ok(store.listClosedTrips().length >= 2);

const month = monthKeyBogota(new Date());
const prevDate = `${previousMonthKey(month)}-15T17:00:00Z`;
const prev = { id: 'prev', createdAt: prevDate, closedAt: prevDate, storeName: 'X', budget: 0, status: 'closed', receipt: null, sync: null, items: [{ ...S.closing.previous, id: 'p1', createdAt: prevDate }] };
await store.restoreFromBackupObject({ version: 1, app: 'mercapp', state: { trips: [prev], products: {}, activeTripId: null } });

async function prepare(reconId, d = data, cart = S.closing.cart) {
  const trip = await store.startTrip();
  for (const { id, createdAt, ...it } of cart) await store.addItem(it);
  const rows = reconcile(trip.items, d);
  const decisions = Object.fromEntries(rows.filter((r) => r.status !== 'exact').map((r) => [r.id, { action: 'accept' }]));
  return { tripId: trip.id, reconId, signature: cartSignature(trip.items), data: d, decisions };
}

const input = await prepare('r1');
await assert.rejects(closeWithReconciliation({ ...input, signature: '[]' }), /carrito cambió/);
await assert.rejects(closeWithReconciliation({ ...input, data: { ...data, total: null } }), /total pagado/);

// Rollback
const snapshot = JSON.stringify(store.getState());
const saved = await AsyncStorage.getItem('demeter_mercado_v1');
const setItem = AsyncStorage.setItem;
AsyncStorage.setItem = async () => { throw new Error('disco lleno'); };
await assert.rejects(closeWithReconciliation(input), /disco lleno/);
assert.equal(JSON.stringify(store.getState()), snapshot);
assert.equal(await AsyncStorage.getItem('demeter_mercado_v1'), saved);

let writes = 0;
AsyncStorage.setItem = async (...args) => { writes++; return setItem.apply(AsyncStorage, args); };
const closed = await closeWithReconciliation(input);
assert.equal(writes, 1, 'una sola escritura');
const again = await closeWithReconciliation(input);
assert.equal(writes, 1);
assert.equal(again, closed);
AsyncStorage.setItem = setItem;
await assert.rejects(closeWithReconciliation({ ...input, reconId: 'otra' }), /ya cerró/);

assert.equal(closed.items.length, 3);
assert.equal(closed.receipt.ticketTotal, 78000);
assert.equal(closed.receipt.photoDataUrl, null);
const rec = readReconciliation(closed.receipt.reconciliation);
assert.equal(rec.cartTotal, 145000);
assert.equal(rec.productsTotal, 78000);
assert.equal(rec.unreconciled, 0);
assert.equal(rec.corrections.length, 3);
assert.equal(rec.original, undefined);
assert.ok(closed.items.every((i) => i.priceSource === 'factura'));
assert.equal(closed.items[0].expiryBatches.length, 2);
assert.equal(store.getActiveTrip().items.length, 0);

// Estadísticas, catálogo e inflación con datos corregidos.
assert.equal(store.lastPriceFor('leche entera').unitPrice, 3300);
assert.equal(store.getProducts()['leche entera'].priceHistory.length, 1);
assert.equal(store.lastPriceFor('pechuga').unit, 'kg');
assert.equal(categoryBreakdown(closed).lacteos, 33000);
assert.equal(spentTotal(store.listStatsTrips()), 108000);
assert.equal(unreconciledTotal(store.listStatsTrips()), 0);
const infl = personalInflation(store.listClosedTrips()).selected;
assert.equal(Math.round(infl.pct), 10);

// Conservar factura y dejar diferencia.
const second = await prepare('r2', parseReceipt(S.taxes.receipt).data, S.taxes.cart.map((i) => ({ ...i, amount: 1000 })));
const kept = await closeWithReconciliation({ ...second, decisions: {}, keep: { photoDataUrl: image, original: second.data } });
assert.equal(kept.receipt.photoDataUrl, image);
assert.equal(kept.receipt.reconciliation.original.lines.length, 2);
assert.equal(kept.receipt.reconciliation.conceptsTotal, 6250);
assert.equal(kept.receipt.reconciliation.unreconciled, 28000);
assert.equal(kept.receipt.reconciliation.pending, 2);

const backup = store.exportBackupObject();
await store.restoreFromBackupObject(JSON.parse(JSON.stringify(backup)));
assert.deepEqual(store.getState().trips.find((t) => t.id === kept.id).receipt, kept.receipt);

console.log('services/receiptReconciliation.check ok');
