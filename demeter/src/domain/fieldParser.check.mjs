import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseUtterance, findItemByRef } from './parseUtterance.ts';
import { describeProduct } from './productModel.ts';
import { categorizeProduct } from './categories.ts';
import { resolveProductVisual } from './productIcons.ts';
import { applyAliases, sameProduct, suggestBrand, learnedFromEdit, productIdentity } from './productIdentity.ts';
import { parseEntryJson } from './productEntry.ts';

const load = (f) => JSON.parse(readFileSync(new URL(`../../fixtures/field/${f}`, import.meta.url), 'utf8'));
const fx = load('synthetic-parser.json');
assert.equal(fx.origin, 'synthetic');
const fails = [];
for (const { text, total, per, confirm, ...want } of fx.cases) {
  const r = parseUtterance(text);
  const i = r.item || {};
  const m = describeProduct(i);
  const got = Object.fromEntries(Object.keys(want).map((k) => [k, i[k]]));
  try {
    assert.equal(r.intent, 'add');
    assert.deepEqual(got, want);
    assert.equal(Boolean(i.needsConfirm), Boolean(confirm));
    assert.equal(i.reviewReason, undefined);
    if (total != null) assert.equal(m.totalContent, total);
    if (per != null) assert.equal(m.comparablePrice, per);
  } catch (e) { fails.push(`${text}: ${JSON.stringify(i)} ${m.totalContent} ${m.comparablePrice}`); }
}
assert.deepEqual(fails, []);

// Modelo explícito.
const m = describeProduct({ ...parseUtterance('2 bolsas de arroz diana integral de 5000 g a 20700 cada una').item, priceSource: 'dictado' });
assert.deepEqual(
  [m.normalizedName, m.brand, m.variant, m.packages, m.purchaseUnit, m.netContent, m.contentUnit, m.totalContent, m.pricePerPackage, m.totalPrice, m.comparablePrice, m.comparableUnit, m.priceSource, m.priceStatus],
  ['arroz diana integral', 'diana', 'integral', 2, 'bolsa', 5000, 'g', 10, 20700, 41400, 4140, 'kg', 'dictado', 'confirmado'],
);
const y = describeProduct(parseUtterance('Yogur griego de 500 gramos').item);
assert.deepEqual([y.packages, y.netContent, y.priceStatus], [1, 500, 'pendiente']);
assert.equal(describeProduct(parseUtterance('2 pechugas 40000 en total').item).totalContent, null, 'no infiere pesos');
assert.equal(parseUtterance('Cada una a 20700').item.eachPrice, 20700);

// Números dentro de nombres.
for (const n of ['torta', 'dosquebradas', 'unox', 'bocadillo veleño', 'milhoja', 'cienaga']) {
  assert.equal(parseUtterance(`${n} por 5150`).item.qty, 1, n);
}
assert.ok(parseUtterance('bocadillo veintiún leño 5150 en total').item.reviewReason);
assert.ok(parseUtterance('40 yogures a 2000 cada uno').item.reviewReason);
for (const bad of ['0 kg de papa', '0 bolsas de arroz', 'arroz -2', 'papa 0']) assert.equal(parseUtterance(bad).intent, 'invalid', bad);

// Vencimiento e identificador.
const now = new Date(2026, 11, 29);
for (const [t, d] of [['leche 4500 vence el 15 de enero', '2027-01-15'], ['leche 4500 que se vence el 20/02/2027', '2027-02-20'], ['leche 4500 vence en diez días', '2027-01-08'], ['leche 4500 con fecha de vencimiento 2027-03-01', '2027-03-01']]) {
  const i = parseUtterance(t, { now }).item;
  assert.deepEqual([i.name, i.amount, i.expiryDate], ['leche', 4500, d], t);
}
assert.equal(parseUtterance('leche vence el 31/02', { now }).item.expiryDate, undefined);
const u = parseUtterance('cambia el número 3 a 2');
assert.deepEqual([u.intent, u.item.ref, u.item.qty], ['update', 3, 2]);
assert.equal(parseUtterance('quita el 4').item.ref, 4);
assert.equal(parseUtterance('cambia el precio del 3 a 5000').item.ref, 3);
assert.ok(parseUtterance('500 yogur griego').item.reviewReason);
assert.deepEqual([parseUtterance('#5 a 8000').item.ref, parseUtterance('#5 a 8000').item.amount], [5, 8000]);
assert.equal(findItemByRef([{ ref: 1 }, { ref: 3, id: 'x' }], 3).id, 'x');
assert.equal(findItemByRef([{ ref: 1 }, { ref: 3 }], 2), null);

// Identidad.
assert.equal(applyAliases('leche laty', [{ word: 'Latti', heard: ['laty'] }]), 'leche latti');
assert.equal(suggestBrand('queso colamta').word, 'colanta');
assert.equal(suggestBrand('galletas oreo'), null);
assert.equal(sameProduct({ name: 'leche alpina' }, { name: 'leche colanta' }), false);
assert.equal(sameProduct({ name: 'leche entera' }, { name: 'leche deslactosada' }), false);
assert.equal(sameProduct({ name: 'arroz', packQty: 1, packUnit: 'kg' }, { name: 'arroz', packQty: 5, packUnit: 'kg' }), false);
assert.equal(sameProduct({ name: 'Arroz', packQty: 1, packUnit: 'kg' }, { name: 'arroz ', packQty: 1000, packUnit: 'g' }), true);
assert.deepEqual(learnedFromEdit('pan bimbro', 'pan bimbo'), { word: 'bimbo', heard: ['bimbro'], kind: 'marca' });
assert.equal(productIdentity('leche deslactosada alpina').variant, 'deslactosada');

// Categorías e iconos de las compras reales.
for (const f of ['real-mercamio.json', 'real-d1.json']) {
  const r = load(f);
  assert.equal(r.origin, 'real');
  for (const it of r.cart) {
    const n = applyAliases(it.name);
    assert.notEqual(categorizeProduct(n), 'otros', n);
    assert.equal(resolveProductVisual(n).kind, 'product', n);
  }
}
assert.equal(categorizeProduct('crema dental'), 'aseo');
assert.equal(categorizeProduct('acemas'), 'harinas');
assert.equal(resolveProductVisual('pepino de res').icon, '🥩');
assert.equal(resolveProductVisual('huevo de ajo').icon, '🧄');

// Validación de IA.
const local = parseUtterance('arroz').item;
assert.equal(parseEntryJson('nope', local), null);
assert.equal(parseEntryJson('{"name":"arroz","qty":-1,"unit":"kg"}', local), null);
assert.equal(parseEntryJson('{"name":"arroz","qty":1,"unit":"parsec"}', local), null);
assert.equal(parseEntryJson('{"name":"Arroz","qty":2,"unit":"kg","total":9000}', local).amount, 9000);
console.log(`fieldParser check ok (${fx.cases.length} casos)`);
