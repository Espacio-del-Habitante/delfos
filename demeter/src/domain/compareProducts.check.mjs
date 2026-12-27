import assert from 'node:assert/strict';
import {
  compareProducts,
  emptyCompareDraft,
  extractionToDraft,
  mergeProductExtraction,
  normalizeCompareProduct,
  parseProductExtraction,
  validateCompareDraft,
} from './compareProducts.ts';
import { formatCompareNumber, formatCompareQty, formatCopDecimal } from '../shared/format.ts';

const product = (id, price, content, unit, extra = {}) => ({
  id, name: 'Café', brand: null, price, content, unit,
  contentBasis: 'per_unit', packCount: 1, ...extra,
});

const a = product('A', 22400, 425, 'g');
const b = product('B', 24000, 500, 'g');
const result = compareProducts([a, b]);
assert.equal(result.status, 'ok');
assert.equal(result.unit, 'kg');
assert.equal(formatCopDecimal(result.rows[0].comparedPrice), '$52.705,88');
assert.equal(formatCopDecimal(result.rows[1].comparedPrice), '$48.000');
assert.deepEqual(result.bestIds, ['B']);
assert.deepEqual(result.lowestTotalIds, ['A']);
assert.equal(formatCompareNumber(result.differences[0].savingsPct, 2), '8,93');
assert.equal(result.differences[0].priceDifference, 1600);
assert.equal(Math.round(result.differences[0].contentDifference * 1000), 75);
assert.equal(formatCompareQty(result.differences[0].contentDifference, 'kg'), '75 gramos');

// E09
const kilos = compareProducts([b, product('C', 48000, 1, 'kg')]);
assert.equal(kilos.status, 'ok');
assert.equal(kilos.rows[0].comparedQty, 0.5);
assert.equal(kilos.rows[1].comparedQty, 1);
assert.deepEqual(kilos.bestIds, ['B', 'C']);

// E10
const milk = product('M', 5000, 1, 'lt', { name: 'Leche' });
assert.equal(compareProducts([a, milk]).status, 'incompatible');
assert.equal(compareProducts([a, { ...milk, conversion: { from: 'lt', to: 'kg', factor: 1.03, source: '' } }]).status, 'incompatible');
const converted = compareProducts([a, { ...milk, conversion: { from: 'lt', to: 'kg', factor: 1.03, source: 'Etiqueta' } }]);
assert.equal(converted.status, 'ok');
assert.equal(converted.usesVerifiedConversion, true);
assert.equal(converted.rows[1].comparedQty, 1.03);
assert.equal(compareProducts([a, { ...milk, conversion: { from: 'und', to: 'kg', factor: 1, source: 'Etiqueta' } }]).status, 'incompatible');

const perUnit = normalizeCompareProduct(product('P', 12000, 200, 'ml', { packCount: 6 }));
const total = normalizeCompareProduct(product('T', 12000, 1200, 'ml', { packCount: 6, contentBasis: 'total' }));
assert.equal(perUnit.normalizedQty, 1.2);
assert.equal(total.normalizedQty, 1.2);
assert.equal(perUnit.unitPrice, 10000);
assert.equal(total.unitPrice, 10000);

const counts = compareProducts([
  product('H1', 12000, 12, 'und'),
  product('H2', 24000, 30, 'und'),
]);
assert.deepEqual(counts.bestIds, ['H2']);
assert.equal(compareProducts([product('L', 1000, 1, 'lata'), product('U', 1000, 1, 'und')]).status, 'incompatible');
assert.equal(normalizeCompareProduct(product('LB', 1000, 1, 'lb')).normalizedQty, 0.45359237);

assert.equal(compareProducts([a]).status, 'insufficient');
for (const bad of [
  { price: 0 }, { price: -1 }, { price: NaN }, { content: 0 },
  { content: Infinity }, { packCount: 1.5 }, { packCount: 0 },
  { unit: 'desconocida' }, { contentBasis: null }, { name: '' },
]) {
  assert.equal(normalizeCompareProduct({ ...a, ...bad }), null);
}

const manual = {
  ...emptyCompareDraft(),
  name: 'Café', price: '$22.400', content: '425', unit: 'g',
};
assert.equal(validateCompareDraft('A', manual).product.price, 22400);
assert.equal(validateCompareDraft('A', { ...manual, price: '' }).issues.price, 'missing');
assert.equal(validateCompareDraft('A', { ...manual, packCount: '2,5' }).issues.packCount, 'invalid');

const extracted = {
  name: 'Café', brand: null, price: null, content: 425, unit: 'g',
  contentBasis: 'per_unit', packCount: 1, ambiguousPromotion: false,
};
// E08
const missing = validateCompareDraft('A', extractionToDraft(parseProductExtraction(extracted)));
assert.equal(missing.product, null);
assert.equal(missing.issues.price, 'missing');

const promo = extractionToDraft({ ...extracted, price: 22400, ambiguousPromotion: true });
assert.equal(validateCompareDraft('A', promo).product, null);
assert.equal(validateCompareDraft('A', { ...promo, promotionPending: false }).product.price, 22400);

const current = { ...extractionToDraft(extracted), name: 'Café molido' };
const merged = mergeProductExtraction(current, { ...extracted, price: 22000 });
assert.equal(merged.draft.name, 'Café molido');
assert.equal(merged.draft.price, '22000');
assert.equal(merged.conflict, false);
const conflict = mergeProductExtraction(current, { ...extracted, content: 1000, packCount: 2 });
assert.equal(conflict.conflict, true);
assert.equal(conflict.draft.content, '425');

console.log('compareProducts.check ok');

const { resolveProductVisual } = await import('./productIcons.ts');
for (const [name, category, icon] of [
  ['Huevos', 'proteina', '🥚'],
  ['Papa criolla', 'verduras', '🥔'],
  ['Café molido', 'bebidas', '☕'],
  ['Arroz 500 g', 'granos', '🍚'],
  ['Fríjoles', 'granos', '🫘'],
  ['Jugo de naranja', 'bebidas', '🧃'],
  ['Leche de coco', 'lacteos', '🥛'],
  ['Papas fritas', 'snacks', '🍟'],
  ['Panela', 'otros', '🌾'],
  ['Limones', 'frutas', '🍋'],
]) {
  assert.deepEqual(resolveProductVisual(name, category), { kind: 'product', icon }, name);
}
assert.deepEqual(resolveProductVisual('Huevos', 'proteina', 'data:image/png;base64,abc'), { kind: 'photo', photo: 'data:image/png;base64,abc' });
assert.deepEqual(resolveProductVisual('Producto desconocido', 'verduras'), { kind: 'category', icon: '🥬' });
assert.deepEqual(resolveProductVisual('Croquetas especiales', 'mascotas', null, [{ id: 'mascotas', label: 'Mascotas', emoji: '🐶' }]), { kind: 'category', icon: '🐶' });
assert.deepEqual(resolveProductVisual('Producto desconocido', 'otros'), { kind: 'generic', icon: '🧺' });
assert.deepEqual(resolveProductVisual('', null), { kind: 'generic', icon: '🧺' });
console.log('productIcons check ok');

