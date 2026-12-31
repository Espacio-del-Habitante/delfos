import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  initStore, getPlanning, getState, getActiveTrip, startTrip, addItem, closeTrip,
  setShopProfile, updatePlanning, tripTotal, updateAiSettings,
} from './store.ts';
import {
  addMarketProposalToCart, cancelMarketProposal, deleteMarketProfile,
  editMarketProposalQuantity, generateMarketProposal,
} from './marketProposal.ts';
import { defaultFoodProfile } from '../domain/planning.ts';

await initStore();
await setShopProfile('divertido');
await startTrip();
await addItem({ name: 'Arroz', qty: 1, unit: 'kg', amount: 4000, category: 'granos' });
await closeTrip();

const originalFetch = globalThis.fetch;
let calls = 0;
let lastPrompt = '';
function respond(content) {
  globalThis.fetch = async (_url, options) => {
    calls++;
    lastPrompt = JSON.parse(options.body).messages.at(-1).content;
    return new Response(JSON.stringify({ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
}

const items = [
  { slot: 'desayuno', title: 'Banano con avena', ingredients: ['Banano', 'Avena'], price: 1, amount: 1 },
  { slot: 'almuerzo', title: 'Arroz con lentejas', ingredients: ['Arroz', 'Lentejas'], qty: 99 },
  { slot: 'cena', title: 'Papa con zanahoria', ingredients: ['Papa', 'Zanahoria'], price: 2000 },
];
const profile = { ...defaultFoodProfile(), diet: 'vegana', restrictions: 'declared', allergies: ['Maní'] };
respond({ meals: items });
assert.deepEqual(await generateMarketProposal(profile), { ok: true });
assert.match(lastPrompt, /Maní/);
assert.match(lastPrompt, /vegana/);
assert.equal(getPlanning().profile.diet, 'vegana');
assert.equal(getPlanning().proposal.source, 'ai');
assert.equal(getState().settings.shopProfile, 'divertido');
assert.equal(getActiveTrip(), null, 'generar no crea un carrito');

const stored = JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1'));
assert.deepEqual(stored.planning.profile.allergies, ['Maní']);
assert.ok(stored.planning.proposal.items.every((i) => !('price' in i) && !('amount' in i) && !('estimatedAmount' in i)));

let proposal = getPlanning().proposal;
const rice = proposal.items.find((i) => i.name === 'Arroz');
await editMarketProposalQuantity(rice.id, 1, proposal.createdAt);
assert.equal(getPlanning().proposal.items.find((i) => i.id === rice.id).qty, 1);

const three = ['Arroz', 'Papa', 'Banano'].map((n) => proposal.items.find((i) => i.name === n)).map((i) => ({ id: i.id, qty: i.id === rice.id ? 1 : i.qty }));
const results = await Promise.all([
  addMarketProposalToCart(three, proposal.createdAt),
  addMarketProposalToCart(three, proposal.createdAt),
]);
assert.equal(results[0].added, 3);
assert.equal(results[1].added, 0);
assert.equal(getActiveTrip().items.length, 3);
const cartRice = getActiveTrip().items.find((i) => i.name === 'Arroz');
assert.equal(cartRice.qty, 1);
assert.equal(cartRice.amount, null);
assert.equal(cartRice.estimatedAmount, rice.usage.size * 4);
assert.ok(cartRice.packQty > 0 && cartRice.packUnit);
const potato = getActiveTrip().items.find((i) => i.name === 'Papa');
assert.equal(potato.amount, null);
assert.equal(potato.estimatedAmount ?? null, null);
assert.equal(tripTotal(getActiveTrip()), 0);

const before = JSON.stringify(getPlanning());
async function expectFailure(error, options) {
  const result = await generateMarketProposal({ ...profile, people: 2 }, options);
  assert.equal(result.ok, false);
  assert.equal(result.error, error);
  assert.ok(result.local.length > 0);
  assert.equal(JSON.stringify(getPlanning()), before);
  assert.equal(JSON.stringify(JSON.parse(await AsyncStorage.getItem('demeter_mercado_v1')).planning), before);
}

respond({ meals: [{ slot: 'desayuno', title: 'Maní tostado', ingredients: ['Maní'] }] });
await expectFailure('invalid');
respond({ meals: items.slice(0, 1) });
await expectFailure('invalid');
respond('respuesta inválida');
await expectFailure('invalid');

globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
await expectFailure('offline');

globalThis.fetch = async () => new Response('', { status: 401 });
await expectFailure('failed');

globalThis.fetch = () => new Promise(() => {});
await expectFailure('timeout', { timeoutMs: 20 });

await updateAiSettings({ cloud_enabled: true, provider: 'gemini', api_key: 'test-key' });
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
calls = 0;
respond({ meals: items });
await expectFailure('offline');
assert.equal(calls, 0);
if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
else delete globalThis.navigator;
await updateAiSettings({ cloud_enabled: false, provider: 'local', api_key: '' });

const local = await generateMarketProposal({ ...profile, people: 2, budget: 3000 }, { localOnly: true });
assert.equal(local.ok, true);
calls = 0;
const habitual = await generateMarketProposal({ ...profile, people: 2 }, { plan: { mode: 'habitual' } });
assert.equal(habitual.ok, true);
assert.equal(calls, 0, 'el mercado habitual no llama a la IA');
assert.equal(getPlanning().proposal.plan.mode, 'habitual');
assert.equal(getPlanning().proposal.source, 'local');
assert.equal(getPlanning().profile.people, 2);

const saved = JSON.stringify(getPlanning());
globalThis.fetch = () => new Promise(() => {});
const pending = generateMarketProposal(profile, { timeoutMs: 20 });
cancelMarketProposal();
assert.equal((await pending).error, 'cancelled');
assert.equal(JSON.stringify(getPlanning()), saved);

await updatePlanning((current) => ({ ...current, reminders: { enabled: true, daysBefore: 3 } }));
await deleteMarketProfile();
assert.equal(getPlanning().profile, null);
assert.equal(getPlanning().proposal, null);
assert.equal(getPlanning().reminders.enabled, true);
assert.equal(getActiveTrip().items.length, 3);
assert.equal(getState().settings.shopProfile, 'divertido');

globalThis.fetch = originalFetch;
console.log('marketProposal service ok');
