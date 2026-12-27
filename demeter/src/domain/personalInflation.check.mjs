import assert from 'node:assert/strict';
import { personalInflation, statsHistoryName } from './personalInflation.ts';

const now = new Date('2026-12-27T17:00:00Z');
const item = (name, qty, unit, amount, extra = {}) => ({ name, qty, unit, amount, ...extra });
const trip = (month, items, extra = {}) => ({
  status: 'closed',
  createdAt: `2026-${month}-10T15:00:00Z`,
  closedAt: `2026-${month}-10T16:00:00Z`,
  items,
  ...extra,
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

const base = trip('09', [
  item('Huevos', 2, 'cubeta', 36000),
  item('Pechuga', 1.5, 'kg', 33000),
]);
const current = trip('11', [
  item('Huevo', 2, 'cubeta', 39000),
  item('Pechuga de pollo', 1500, 'g', 36000),
]);

const example = personalInflation([current, base], { now }).selected;
assert.equal(example.status, 'ready');
assert.equal(example.baseCost, 69000);
assert.equal(example.currentCost, 75000);
assert.equal(example.difference, 6000);
assert.equal(example.pct.toFixed(2), '8.70');
assert.equal(example.coveragePct, 100);
assert.equal(example.incomplete, false);
assert.deepEqual(example.products.map((p) => p.difference), [3000, 3000]);

// E12: comprar más al mismo precio no cambia el costo de la canasta fija.
const more = personalInflation([
  base,
  trip('11', [item('Huevos', 6, 'cubeta', 108000), item('Pechuga', 3, 'kg', 66000)]),
], { now }).selected;
assert.equal(more.pct, 0);
assert.equal(more.currentCost, 69000);

// E13: excluir de ambos lados y reportar cobertura.
const partial = personalInflation([
  trip('09', [...base.items, item('Leche', 1, 'lt', 5000), item('Sal', 1, 'und', null, { estimatedAmount: 2000 })]),
  trip('11', [...current.items, item('Leche', 2, 'und', 12000), item('Arroz', 1, 'kg', 4000)]),
], { now }).selected;
assert.equal(partial.baseCost, 69000);
assert.equal(partial.currentCost, 75000);
assert.equal(partial.comparedCount, 2);
assert.equal(partial.totalCount, 6);
near(partial.coveragePct, (2 / 6) * 100);
assert.equal(partial.baseCoveragePct, (69000 / 74000) * 100);
assert.equal(partial.invalidLines, 1);
assert.deepEqual(partial.excluded.map((p) => p.name).sort(), ['Arroz', 'Leche', 'Leche', 'Sal'].sort());

// E14: sin historial suficiente no hay tendencia.
for (const trips of [
  [],
  [base],
  [base, trip('09', current.items)],
  [base, trip('11', [item('Café', 1, 'kg', 20000)])],
]) {
  const result = personalInflation(trips, { now });
  assert.ok(!result.selected || result.selected.status === 'insufficient');
  if (result.selected) {
    assert.equal(result.selected.pct, null);
    assert.equal(result.selected.baseCost, null);
    assert.equal(result.selected.currentCost, null);
  }
}

// Excluir compras anuladas, de prueba, abiertas y en proceso de pago.
const ignored = [
  { voided: true },
  { excludeFromStats: true },
  { status: 'open' },
  { status: 'checkout' },
].map((flags) => trip('12', [item('Huevos', 1, 'cubeta', 999999)], flags));
const filtered = personalInflation([base, current, ...ignored], { now });
assert.equal(filtered.selected.currentCost, 75000);
assert.deepEqual(filtered.periods.map((p) => p.key), ['2026-09', '2026-11']);
assert.equal(filtered.history.length, 4);

// El mes sin compras interrumpe la serie; el mes actual queda marcado.
const december = trip('12', [item('Huevos', 1, 'cubeta', 18000)]);
const ongoing = personalInflation([base, current, december], { now });
assert.equal(ongoing.selected.incomplete, true);
assert.equal(ongoing.series.find((p) => p.month === '2026-10').status, 'insufficient');
assert.equal(ongoing.series.find((p) => p.month === '2026-10').pct, null);

// Promedio ponderado y conservación de precisión.
const weighted = personalInflation([
  trip('09', [item('Leche', 1, 'lt', 1000), item('Leche', 2, 'lt', 4000)]),
  trip('11', [item('Leche', 1500, 'ml', 2500)]),
], { now }).selected;
near(weighted.products[0].basePrice, 5000 / 3);
near(weighted.pct, 0);

// Presentaciones y tamaños escritos en el nombre.
const packs = personalInflation([
  trip('09', [
    item('Café 500 g', 2, 'paq', 20000),
    item('Huevos', 1, 'cubeta', 30000, { packQty: 30, packUnit: 'und' }),
  ]),
  trip('11', [
    item('Café', 1, 'bolsa', 22000, { packQty: 1, packUnit: 'kg' }),
    item('Huevos', 1, 'cubeta', 15000, { packQty: 15, packUnit: 'und' }),
  ]),
], { now }).selected;
near(packs.products.find((p) => p.name === 'Café').pct, 10);
near(packs.products.find((p) => p.name === 'Huevos').pct, 0);

// Ordenar por contribución monetaria.
const ranked = personalInflation([
  trip('09', [item('Carne', 1, 'kg', 50000), item('Sal', 1, 'und', 1000), item('Pan', 1, 'und', 5000)]),
  trip('11', [item('Carne', 1, 'kg', 55000), item('Sal', 1, 'und', 2000), item('Pan', 1, 'und', 4000)]),
], { now }).selected;
assert.deepEqual(ranked.products.map((p) => p.name), ['Carne', 'Sal', 'Pan']);
near(ranked.products.reduce((sum, p) => sum + p.difference, 0), ranked.difference);

// Rangos y zona horaria de Colombia.
assert.equal(personalInflation([base, current, december], { now, range: 1 }).baseMonth, '2026-11');
assert.equal(personalInflation([base, current, december], { now, range: 3 }).baseMonth, '2026-09');
assert.equal(personalInflation([base, december], { now, range: 1 }).selected, null);
const timezone = personalInflation([
  base,
  trip('12', current.items, { closedAt: '2026-12-01T03:00:00Z' }),
], { now });
assert.equal(timezone.selected.month, '2026-11');

assert.equal(
  statsHistoryName([{ name: 'cafe', unit: 'kg' }], { originalName: 'Café 500 g', unit: 'kg' }),
  'cafe',
);
assert.equal(statsHistoryName([{ name: 'huevos', unit: 'und' }], { originalName: 'Huevos', unit: 'cubeta' }), null);

console.log('personalInflation: OK');
