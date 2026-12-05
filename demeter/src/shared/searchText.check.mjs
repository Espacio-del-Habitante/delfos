import assert from 'node:assert/strict';

function normalizeSearch(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
}

function textMatches(haystack, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  return normalizeSearch(haystack).includes(q);
}

function tripMatchesSearch(trip, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  if (textMatches(trip.storeName || '', q)) return true;
  return (trip.items || []).some((it) => textMatches(it.name || '', q));
}

assert.equal(textMatches('Pechuga de pollo', 'pechuga'), true);
assert.equal(textMatches('Pechuga de pollo', 'res'), false);
assert.equal(
  tripMatchesSearch(
    { storeName: 'MercApp', items: [{ name: 'Lomo cerdo' }] },
    'lomo',
  ),
  true,
);
assert.equal(tripMatchesSearch({ storeName: 'Éxito', items: [] }, 'exito'), true);

console.log('searchText.check ok');
