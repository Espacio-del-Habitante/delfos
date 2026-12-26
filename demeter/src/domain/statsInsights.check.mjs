import assert from 'node:assert/strict';
import {
  categoryDetail,
  filterPriceRows,
  niceMoneyScale,
  priceChangeRows,
} from './stats.ts';

const scale = niceMoneyScale(136750);
assert.equal(scale.top >= 136750, true);
assert.deepEqual(scale.ticks, [0, 50000, 100000, 150000]);
assert.equal(niceMoneyScale(215700).top >= 215700, true);

const eggs = priceChangeRows({
  huevos: {
    name: 'huevos x30',
    category: 'proteina',
    priceHistory: [
      { unitPrice: 18000, qty: 2, unit: 'cubeta', amount: 36000, date: '2026-09-06T16:20:00.000Z' },
      { unitPrice: 19000, qty: 2, unit: 'cubeta', amount: 38000, date: '2026-10-04T16:30:00.000Z' },
      { unitPrice: 19000, qty: 2, unit: 'cubeta', amount: 38000, date: '2026-11-08T16:40:00.000Z' },
      { unitPrice: 19500, qty: 1, unit: 'cubeta', amount: 19500, date: '2026-12-06T16:25:00.000Z' },
    ],
  },
  sal: {
    name: 'sal',
    category: 'otros',
    priceHistory: [{ unitPrice: 2000, qty: 1, unit: 'und', amount: 2000, date: '2026-12-06T16:25:00.000Z' }],
  },
  leche: {
    name: 'leche',
    category: 'lacteos',
    priceHistory: [
      { unitPrice: 4800, qty: 4, unit: 'lt', amount: 19200, date: '2026-11-08T16:40:00.000Z' },
      { unitPrice: 4800, qty: 2, unit: 'lt', amount: 9600, date: '2026-12-06T16:25:00.000Z' },
    ],
  },
});

const egg = eggs.find((row) => row.name === 'huevos x30');
assert.equal(egg?.unitPrice, 19500);
assert.equal(egg?.previousPrice, 19000);
assert.equal(egg?.delta, 500);
assert.equal(egg?.deltaPct, 2.63);
assert.deepEqual(egg?.history.map((point) => point.unitPrice), [18000, 19000, 19000, 19500]);
assert.equal(eggs.find((row) => row.name === 'sal')?.status, 'insufficient');
assert.equal(eggs.find((row) => row.name === 'leche')?.status, 'same');
assert.equal(filterPriceRows(eggs, 'up', 'up')[0]?.name, 'huevos x30');
assert.equal(filterPriceRows(eggs, 'same', 'name').every((row) => row.status === 'same'), true);

const detail = categoryDetail(
  [
    {
      status: 'closed',
      closedAt: '2026-11-08T16:40:00.000Z',
      items: [{ name: 'papa', category: 'verduras', qty: 2, unit: 'kg', amount: 16000 }],
    },
    {
      status: 'closed',
      closedAt: '2026-12-06T16:25:00.000Z',
      items: [{ name: 'papa', category: 'verduras', qty: 1.5, unit: 'kg', amount: 12300 }],
    },
  ],
  'verduras',
  '2026-12',
  new Date('2026-12-26T18:00:00.000Z'),
);
assert.equal(detail.total, 12300);
assert.equal(detail.products[0]?.qty, 1.5);
assert.equal(detail.previousAmount, 16000);
assert.equal(detail.comparable, false);

console.log('statsInsights.check ok');
