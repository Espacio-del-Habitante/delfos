import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initStore, getActiveTrip, getState, exportBackupObject } from './store.ts';
import { analyzeProductPhoto, addComparedProductsToCart, CompareError } from './compareProducts.ts';
import { buildProductPhotoPrompt } from '../domain/aiPrompts.ts';
import { DEFAULT_AI } from './aiSettings.ts';
import { extractionToDraft, validateCompareDraft } from '../domain/compareProducts.ts';

await initStore();
const image = 'data:image/jpeg;base64,AAAA';
const valid = {
  name: 'Café', brand: 'Marca visible', price: 22400, content: 425,
  unit: 'g', contentBasis: 'per_unit', packCount: 1, ambiguousPromotion: false,
};
const originalFetch = globalThis.fetch;
let response = JSON.stringify(valid);
let calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, body: JSON.parse(options.body) });
  if (typeof response === 'function') return response();
  return {
    ok: true,
    json: async () => ({ message: { content: response } }),
  };
};

const snapshot = async () => JSON.stringify({
  state: { ...exportBackupObject(), exportedAt: null },
  stored: await AsyncStorage.getItem('demeter_mercado_v1'),
});
const rejects = (code) => (e) => e instanceof CompareError && e.code === code;

try {
  const before = await snapshot();
  assert.deepEqual(await analyzeProductPhoto(image, DEFAULT_AI), valid);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.messages[1].content, buildProductPhotoPrompt());
  assert.deepEqual(calls[0].body.messages[1].images, ['AAAA']);

  // E08
  response = JSON.stringify({ ...valid, price: null });
  const noPrice = await analyzeProductPhoto(image, DEFAULT_AI);
  assert.equal(noPrice.price, null);
  assert.equal(validateCompareDraft('a', extractionToDraft(noPrice)).issues.price, 'missing');

  response = JSON.stringify({ ...valid, ambiguousPromotion: true });
  const promo = await analyzeProductPhoto(image, DEFAULT_AI);
  assert.equal(extractionToDraft(promo).promotionPending, true);

  // E29
  const invalid = [
    '', 'no es json', 'null', '[]', '{}',
    ...[
      { price: '22400' }, { price: -1 }, { price: 0 }, { content: -5 },
      { unit: 'galón desconocido' }, { packCount: 0 }, { packCount: 2.5 },
      { name: 42 }, { brand: {} }, { contentBasis: 'otro' },
      { ambiguousPromotion: 'false' },
    ].map((patch) => JSON.stringify({ ...valid, ...patch })),
  ];
  const incomplete = { ...valid };
  delete incomplete.price;
  invalid.push(JSON.stringify(incomplete));
  for (const raw of invalid) {
    response = raw;
    await assert.rejects(analyzeProductPhoto(image, DEFAULT_AI), rejects('invalid_response'));
  }

  response = () => new Promise(() => {});
  await assert.rejects(analyzeProductPhoto(image, DEFAULT_AI, 20), rejects('timeout'));

  response = () => { throw new Error('timeout'); };
  await assert.rejects(analyzeProductPhoto(image, DEFAULT_AI), rejects('timeout'));

  response = () => ({ ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(analyzeProductPhoto(image, DEFAULT_AI), rejects('unavailable'));

  const count = calls.length;
  await assert.rejects(
    analyzeProductPhoto(image, { ...DEFAULT_AI, cloud_enabled: true, provider: 'gemini', api_key: '' }),
    rejects('unavailable'),
  );
  await assert.rejects(analyzeProductPhoto('no-image', DEFAULT_AI), rejects('unavailable'));
  assert.equal(calls.length, count);
  assert.equal(await snapshot(), before);
  assert.equal(getActiveTrip(), null);

  const p = validateCompareDraft('a', extractionToDraft(valid)).product;
  const pack = validateCompareDraft('b', extractionToDraft({
    ...valid, name: 'Agua', brand: null, price: 6000, content: 300,
    unit: 'ml', contentBasis: 'per_unit', packCount: 6,
  })).product;
  await assert.rejects(addComparedProductsToCart([p, { ...pack, price: -1 }]), rejects('invalid_product'));
  assert.equal(getActiveTrip(), null);

  assert.deepEqual(await addComparedProductsToCart([p, pack]), { added: 2, skipped: [] });
  const items = getActiveTrip().items;
  assert.equal(items.length, 2);
  assert.equal(items[0].amount, 22400);
  assert.equal(items[0].brand, 'Marca visible');
  assert.equal(items[0].qty, 1);
  assert.equal(items[0].packQty, 425);
  assert.equal(items[0].packUnit, 'g');
  assert.equal(items[0].estimatedAmount, undefined);
  assert.equal(items[1].unit, 'paq');
  assert.equal(items[1].packQty, 1800);
  assert.equal(items[1].packUnit, 'ml');

  const duplicate = await addComparedProductsToCart([p]);
  assert.equal(duplicate.added, 0);
  assert.deepEqual(duplicate.skipped, ['Café']);
  assert.equal(getActiveTrip().items.length, 2);
  assert.equal((await addComparedProductsToCart([p], { allowDuplicate: true })).added, 1);
  assert.equal(getActiveTrip().items.length, 3);

  const saved = await snapshot();
  response = '{}';
  await assert.rejects(analyzeProductPhoto(image, DEFAULT_AI), rejects('invalid_response'));
  assert.equal(await snapshot(), saved);
  assert.equal(getState().trips.length, 1);
} finally {
  globalThis.fetch = originalFetch;
}

console.log('compareProducts service.check ok');
