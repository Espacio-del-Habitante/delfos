import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  initStore,
  startTrip,
  addItem,
  updateItem,
  removeItem,
  closeTrip,
  getState,
  getPlanning,
  setItemExpiryBatches,
  exportBackupObject,
  restoreFromBackupObject,
  updatePlanning,
} from './store.ts';
import {
  disableExpiryReminders,
  enableExpiryReminders,
  setExpiryReminderDays,
  setExpiryReminderTestEnvironment,
  startExpiryReminderSync,
  syncExpiryReminders,
} from './expiryReminders.ts';
import { availableExpiryBatches, dueExpiryBatches } from '../domain/expiry.ts';

const scheduled = new Map();
const presented = new Set(['otra-notificacion']);
let granted = false;
let requests = 0;
let scheduleCalls = 0;
let now = new Date('2027-01-01T15:00:00Z');

const adapter = {
  kind: 'native',
  supported: () => true,
  permission: async () => granted,
  requestPermission: async () => {
    requests++;
    return granted;
  },
  scheduled: async () => [...scheduled.keys()],
  schedule: async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    scheduleCalls++;
    scheduled.set(r.id, r);
  },
  cancel: async (id) => {
    scheduled.delete(id);
  },
  presented: async () => [...presented].filter((id) => id.startsWith('mercapp-expiry-')),
  dismiss: async (id) => {
    presented.delete(id);
  },
};

setExpiryReminderTestEnvironment(adapter, () => now, 'America/Bogota');
await initStore();

// E19: comprar sin vencimiento conserva el flujo normal.
await startTrip();
const plain = await addItem({ name: 'Arroz', qty: 1, unit: 'kg', amount: 5000, category: 'granos' });
assert.equal(plain.item.expiryBatches, undefined);
const plainTrip = await closeTrip();
assert.equal(plainTrip.status, 'closed');
assert.equal(await syncExpiryReminders(), 'off');
assert.equal(scheduled.size, 0);
assert.equal(requests, 0);

// E21: dos lotes independientes del mismo producto.
const trip = await startTrip();
const first = { id: 'a', date: '2027-01-13', qty: 1, status: 'available' };
const second = { id: 'b', date: '2027-01-20', qty: 2, status: 'available' };
const { item } = await addItem({
  name: 'Yogur',
  qty: 3,
  unit: 'und',
  amount: 12000,
  category: 'lacteos',
  expiryBatches: [first, second],
});
await syncExpiryReminders();
assert.equal(requests, 0);
assert.equal(scheduled.size, 0);

// E24: denegar permiso mantiene los recordatorios dentro de la app.
const denied = await enableExpiryReminders();
assert.equal(requests, 1);
assert.equal(denied.granted, false);
assert.equal(denied.status, 'denied');
assert.equal(scheduled.size, 0);
assert.deepEqual(
  dueExpiryBatches(getState().trips, getPlanning().reminders.daysBefore, new Date('2027-01-10T15:00:00Z'), 'America/Bogota')
    .map((e) => e.batch.id),
  ['a'],
);

granted = true;
assert.equal((await enableExpiryReminders()).status, 'active');
assert.equal(scheduled.size, 2);
const find = (batchDate) => [...scheduled.values()].find((r) => r.body.includes(batchDate));
const a = find('13/01/2027');
const b = find('20/01/2027');
assert.ok(a && b);
assert.equal(new Date(a.at).toISOString(), '2027-01-10T14:00:00.000Z');
assert.equal(new Date(b.at).toISOString(), '2027-01-17T14:00:00.000Z');

// Cerrar la compra conserva los lotes y no duplica avisos.
await closeTrip();
await Promise.all([syncExpiryReminders(), syncExpiryReminders(), syncExpiryReminders()]);
assert.deepEqual(
  getState().trips.find((t) => t.id === trip.id).items[0].expiryBatches.map((x) => x.date),
  ['2027-01-13', '2027-01-20'],
);
assert.equal(scheduled.size, 2);
assert.equal(scheduleCalls, 2);
const saved = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
assert.equal(saved.trips.find((t) => t.id === trip.id).items[0].expiryBatches.length, 2);

// E23: cambiar la fecha reprograma solo ese lote.
await setItemExpiryBatches(trip.id, item.id, [{ ...first, date: '2027-01-14' }, second]);
await syncExpiryReminders();
assert.equal(scheduled.size, 2);
assert.equal(scheduled.has(a.id), false);
assert.equal(scheduled.has(b.id), true);
const changed = find('14/01/2027');
assert.equal(new Date(changed.at).toISOString(), '2027-01-11T14:00:00.000Z');

// Una fecha inválida no reemplaza los datos guardados.
await assert.rejects(() => setItemExpiryBatches(trip.id, item.id, [{ ...first, date: '31/02/2027' }]));
assert.equal(getState().trips.find((t) => t.id === trip.id).items[0].expiryBatches[0].date, '2027-01-14');

// E22: consumido retira el lote y cancela su recordatorio, incluso si ya se mostró.
presented.add(changed.id);
await setItemExpiryBatches(trip.id, item.id, [
  { ...first, date: '2027-01-14', status: 'consumed' },
  second,
]);
await syncExpiryReminders();
assert.deepEqual([...scheduled.keys()], [b.id]);
assert.equal(presented.has(changed.id), false);
assert.ok(presented.has('otra-notificacion'));
assert.deepEqual(availableExpiryBatches(getState().trips).map((e) => e.batch.id), ['b']);

await setExpiryReminderDays(7);
assert.equal(scheduled.size, 1);
assert.equal(new Date([...scheduled.values()][0].at).toISOString(), '2027-01-13T14:00:00.000Z');

// Eliminar un producto cancela su aviso.
await startTrip();
const milk = await addItem({
  name: 'Leche',
  qty: 1,
  unit: 'lt',
  amount: null,
  category: 'lacteos',
  expiryBatches: [{ id: 'm', date: '2027-01-15', status: 'available' }],
});
await syncExpiryReminders();
assert.equal(scheduled.size, 2);
await removeItem(milk.item.id);
await syncExpiryReminders();
assert.equal(scheduled.size, 1);

// Restaurar un respaldo reconcilia las notificaciones sin pedir permisos.
const backup = exportBackupObject();
const beforeRequests = requests;
const empty = structuredClone(backup);
empty.state.trips = [];
empty.state.activeTripId = null;
await restoreFromBackupObject(empty);
await syncExpiryReminders();
assert.equal(scheduled.size, 0);
await restoreFromBackupObject(backup);
await syncExpiryReminders();
assert.equal(scheduled.size, 1);
assert.equal(requests, beforeRequests);

// Un aviso ya entregado no se vuelve a programar.
now = new Date('2027-01-13T15:00:00Z');
scheduled.clear();
await syncExpiryReminders();
assert.equal(scheduled.size, 0);

// Descartar y dejar de seguir también cancelan.
const active = getState().trips.find((t) => t.id === getState().activeTripId);
const cheese = await addItem({
  name: 'Queso',
  qty: 1,
  unit: 'und',
  amount: null,
  category: 'lacteos',
  expiryBatches: [
    { id: 'q1', date: '2027-01-25', status: 'available' },
    { id: 'q2', date: '2027-01-26', status: 'available' },
  ],
});
await syncExpiryReminders();
assert.equal(scheduled.size, 2);
await updateItem(cheese.item.id, {
  expiryBatches: [
    { id: 'q1', date: '2027-01-25', status: 'discarded' },
    { id: 'q2', date: '2027-01-26', status: 'untracked' },
  ],
});
await syncExpiryReminders();
assert.equal(scheduled.size, 0);
assert.ok(active);

// Registrar dentro de la ventana programa un único aviso alternativo.
const late = await addItem({
  name: 'Pan',
  qty: 1,
  unit: 'und',
  amount: null,
  category: 'harinas',
  expiryBatches: [{ id: 'p', date: '2027-01-15', status: 'available' }],
});
await syncExpiryReminders();
assert.equal(scheduled.size, 1);
assert.equal(new Date([...scheduled.values()][0].at).toISOString(), '2027-01-14T14:00:00.000Z');

await disableExpiryReminders();
assert.equal(scheduled.size, 0);

// Web: muestra cada aviso una sola vez mientras la app está abierta.
const webShown = [];
setExpiryReminderTestEnvironment(
  {
    ...adapter,
    kind: 'web',
    scheduled: async () => [],
    schedule: async (r) => {
      webShown.push(r);
    },
  },
  () => now,
  'America/Bogota',
);
await updatePlanning((p) => ({ ...p, reminders: { enabled: true, daysBefore: 3 } }));
await syncExpiryReminders();
await syncExpiryReminders();
assert.equal(webShown.length, 1);
assert.match(webShown[0].title, /Pan/);
await removeItem(late.item.id);

// La sincronización montada reacciona a cambios del store.
setExpiryReminderTestEnvironment(adapter, () => now, 'America/Bogota');
const stop = startExpiryReminderSync();
const wait = () => new Promise((resolve) => setTimeout(resolve, 120));
await wait();
const auto = await addItem({
  name: 'Tomate',
  qty: 1,
  unit: 'und',
  amount: null,
  category: 'verduras',
  expiryBatches: [{ id: 't', date: '2027-01-30', status: 'available' }],
});
await wait();
assert.equal([...scheduled.values()].filter((r) => r.title.includes('Tomate')).length, 1);
await removeItem(auto.item.id);
await wait();
assert.equal([...scheduled.values()].filter((r) => r.title.includes('Tomate')).length, 0);
stop();

setExpiryReminderTestEnvironment(null);
console.log('expiry reminders: ok');
