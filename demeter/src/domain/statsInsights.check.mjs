import assert from 'node:assert/strict';
import {
  categoryBars,
  categoryDetail,
  equivalentMonthComparison,
  filterPriceRows,
  niceMoneyScale,
  priceChangeRows,
} from './stats.ts';
import { formatPercent } from '../shared/format.ts';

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

const trip = (date, amount, extra = {}) => ({
  status: 'closed',
  closedAt: `${date}T16:00:00.000Z`,
  items: [{ name: 'carne', category: 'proteina', qty: 1, unit: 'kg', amount }],
  ...extra,
});
const bars = categoryBars([trip('2026-12-01', 4552), {
  status: 'closed',
  items: [{ name: 'arroz', category: 'granos', qty: 1, unit: 'kg', amount: 5448 }],
}]);
assert.equal(formatPercent(bars.find((b) => b.id === 'proteina').pct), '45,52 %');
assert.equal(formatPercent(bars.find((b) => b.id === 'granos').pct), '54,48 %');
assert.deepEqual(categoryBars([]), []);

const trips = [
  trip('2026-11-15', 10000),
  trip('2026-11-16', 90000),
  trip('2026-12-15', 12000),
  trip('2026-12-10', 50000, { voided: true }),
  trip('2026-12-11', 50000, { status: 'open' }),
  trip('2026-12-12', 50000, { excludeFromStats: true }),
];
const now = new Date('2026-12-15T15:00:00.000Z');
const partial = equivalentMonthComparison(trips, '2026-12', now);
assert.equal(partial.partial, true);
assert.equal(partial.current.amount, 12000);
assert.equal(partial.previous.amount, 10000);
assert.equal(partial.current.endDay, 15);
assert.equal(partial.previous.endDay, 15);
assert.equal(partial.pct, 20);
assert.equal(equivalentMonthComparison(trips, '2026-12', now, 'proteina').pct, 20);
const full = equivalentMonthComparison(trips, '2026-12', new Date('2027-01-05T15:00:00.000Z'));
assert.equal(full.partial, false);
assert.equal(full.previous.amount, 100000);
assert.equal(full.previous.endDay, 30);
assert.equal(full.current.endDay, 31);
const leap = equivalentMonthComparison([], '2024-03-31', new Date('2024-03-31T15:00:00.000Z'));
assert.equal(leap.previous.key, '2024-02');
assert.equal(leap.previous.endDay, 29);
assert.equal(leap.comparable, false);
assert.equal(leap.pct, null);
assert.equal(equivalentMonthComparison([trip('2026-09-01', 1000), trip('2026-12-01', 2000)], '2026-12', now).comparable, false);
assert.equal(equivalentMonthComparison([], '2027-01', now).previous.key, '2026-12');
assert.equal(egg.history[0].qty, 2);
assert.equal(egg.history[0].amount, 36000);

console.log('statsInsights.check ok');
