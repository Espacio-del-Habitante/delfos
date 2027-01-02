import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addItem,
  getActiveTrip,
  initStore,
  localStoreKey,
  startTrip,
  switchLocalAccount,
} from './store.ts';

await initStore();
await startTrip({ budget: 50000 });
await addItem({ name: 'Leche invitado', qty: 1, unit: 'und', amount: 4000, category: 'lacteos' });
assert.equal(getActiveTrip().items[0].name, 'Leche invitado');

await switchLocalAccount('user-a');
assert.equal(localStoreKey('user-a'), 'demeter_mercado_v1:user:user-a');
assert.equal(getActiveTrip(), null);
await startTrip({ budget: 80000 });
await addItem({ name: 'Pan cuenta A', qty: 1, unit: 'und', amount: 2500, category: 'panaderia' });

await switchLocalAccount('user-b');
assert.equal(getActiveTrip(), null);
await startTrip({ budget: 30000 });
await addItem({ name: 'Huevos cuenta B', qty: 1, unit: 'und', amount: 12000, category: 'proteina' });

await switchLocalAccount('user-a');
assert.equal(getActiveTrip().items[0].name, 'Pan cuenta A');
assert.equal(getActiveTrip().items.some((item) => item.name === 'Huevos cuenta B'), false);
assert.equal(getActiveTrip().items.some((item) => item.name === 'Leche invitado'), false);

await switchLocalAccount(null);
assert.equal(getActiveTrip().items[0].name, 'Leche invitado');

const guest = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
const accountA = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1:user:user-a'));
const accountB = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1:user:user-b'));
assert.equal(guest.trips[0].items[0].name, 'Leche invitado');
assert.equal(accountA.trips[0].items[0].name, 'Pan cuenta A');
assert.equal(accountB.trips[0].items[0].name, 'Huevos cuenta B');

console.log('store.account check ok');
