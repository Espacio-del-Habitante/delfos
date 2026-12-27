import assert from 'node:assert/strict';
import {
  availableExpiryBatches,
  daysUntilExpiry,
  dueExpiryBatches,
  expiryReminders,
  expiryText,
  morningAt,
  normalizeExpiryBatches,
  parseExpiryDate,
} from './expiry.ts';

const tz = 'America/Bogota';
const now = new Date('2027-01-10T15:00:00Z');

// E20
assert.equal(daysUntilExpiry('2027-01-13', now, tz), 3);
assert.equal(expiryText('2027-01-13', now, tz), 'vence en tres días');
assert.equal(expiryText('2027-01-11', now, tz), 'vence mañana');
assert.equal(expiryText('2027-01-15', now, tz), 'vence en cinco días');
assert.equal(expiryText('2027-01-10', now, tz), 'vence hoy');
assert.equal(expiryText('2027-01-09', now, tz), 'venció ayer');

// La medianoche UTC todavía es el día anterior en Bogotá.
assert.equal(daysUntilExpiry('2027-01-13', new Date('2027-01-11T02:00:00Z'), tz), 3);
assert.equal(daysUntilExpiry('2027-01-13', new Date('2027-01-11T02:00:00Z'), 'UTC'), 2);
assert.equal(new Date(morningAt('2027-01-10', tz)).toISOString(), '2027-01-10T14:00:00.000Z');
assert.equal(new Date(morningAt('2027-03-14', 'America/New_York')).toISOString(), '2027-03-14T13:00:00.000Z');
assert.equal(new Date(morningAt('2027-03-13', 'America/New_York')).toISOString(), '2027-03-13T14:00:00.000Z');

assert.equal(parseExpiryDate('13/01/2027'), '2027-01-13');
assert.equal(parseExpiryDate('2028-02-29'), '2028-02-29');
assert.equal(parseExpiryDate('29/02/2027'), null);
assert.equal(parseExpiryDate('13/01'), null);

const draft = [{ id: 'a', date: '13/01', qty: null, status: 'available' }];
assert.throws(() => normalizeExpiryBatches(draft), /lote 1/);
assert.equal(draft[0].date, '13/01');
assert.throws(() => normalizeExpiryBatches([{ ...draft[0], date: '2027-01-13', qty: -1 }]));
assert.deepEqual(normalizeExpiryBatches([]), []);

// E21
const trips = [
  {
    id: 't1',
    items: [
      {
        id: 'i1',
        name: 'Yogur',
        category: 'lacteos',
        expiryBatches: [
          { id: 'a', date: '2027-01-13', status: 'available' },
          { id: 'b', date: '2027-01-20', status: 'available' },
          { id: 'c', date: '2027-01-11', status: 'consumed' },
          { id: 'd', date: '2027-01-11', status: 'discarded' },
          { id: 'e', date: '2027-01-11', status: 'untracked' },
        ],
      },
      {
        id: 'i2',
        name: 'Jabón',
        category: 'aseo',
        expiryBatches: [{ id: 'f', date: '2027-01-11', status: 'available' }],
      },
    ],
  },
  {
    id: 'void',
    voided: true,
    items: [{ id: 'x', name: 'Leche', expiryBatches: [{ id: 'x', date: '2027-01-11', status: 'available' }] }],
  },
];

assert.deepEqual(availableExpiryBatches(trips).map((e) => e.batch.id), ['a', 'b']);
assert.deepEqual(dueExpiryBatches(trips, 3, now, tz).map((e) => e.batch.id), ['a']);

for (const daysBefore of [1, 3, 7]) {
  const reminders = expiryReminders(trips, { enabled: true, daysBefore }, tz);
  assert.equal(reminders.length, 2);
  assert.notEqual(reminders[0].id, reminders[1].id);
  assert.equal(reminders[0].at, morningAt(`2027-01-${String(13 - daysBefore).padStart(2, '0')}`, tz));
  assert.equal(reminders[1].at, morningAt(`2027-01-${String(20 - daysBefore).padStart(2, '0')}`, tz));
}


// Selección explícita de día, mes y año.
import {
  consumeExpiryBatch,
  expiryBatchAmounts,
  expiryDateFromParts,
  expiryDateParts,
  formatExpiryDate,
  validateExpiryPurchase,
  withExpiryStatus,
} from './expiry.ts';
import { availableFoods } from './meals.ts';

assert.equal(expiryDateFromParts(['13', '01', '2027']), '2027-01-13');
assert.equal(formatExpiryDate(expiryDateFromParts(['13', '01', '2027'])), '13/01/2027');
assert.deepEqual(expiryDateParts('2027-01-13'), ['13', '01', '2027']);
assert.equal(expiryDateFromParts(['', '', '']), '');
assert.equal(parseExpiryDate(expiryDateFromParts(['13', '01', ''])), null);
assert.deepEqual(expiryDateParts(expiryDateFromParts(['13', '', ''])), ['13', '', '']);
assert.equal(expiryDateFromParts(['29', '02', '2028']), '2028-02-29');
for (const invalid of [['29', '02', '2027'], ['31', '04', '2027'], ['31', '02', '2028']]) {
  const value = expiryDateFromParts(invalid);
  assert.equal(parseExpiryDate(value), null);
  assert.throws(() => normalizeExpiryBatches([{ id: 'x', date: value, status: 'available' }]));
}
assert.equal(normalizeExpiryBatches([{ id: 'past', date: '2020-01-01', status: 'available' }])[0].date, '2020-01-01');

const eggs = { name: 'Huevos', qty: 2, unit: 'cubeta', packQty: 30, packUnit: 'und' };
const eggBatches = [
  { id: 'e1', date: '2027-01-13', qty: 1, status: 'available' },
  { id: 'e2', date: '2027-01-20', qty: 1, status: 'available' },
];
validateExpiryPurchase(eggs, eggBatches);
assert.throws(() => validateExpiryPurchase(eggs, [{ ...eggBatches[0], qty: 30 }]), /30 cubetas/);
assert.throws(() => validateExpiryPurchase(eggs, [eggBatches[0], { ...eggBatches[1], qty: 1.5 }]));
assert.throws(() => validateExpiryPurchase(eggs, [{ ...eggBatches[0], status: 'consumed', qty: 2 }, eggBatches[1]]));
validateExpiryPurchase({ qty: 0.3, unit: 'kg' }, [{ ...eggBatches[0], qty: 0.1 }, { ...eggBatches[1], qty: 0.2 }]);

const half = consumeExpiryBatch(eggs, eggBatches, 'e1', 0.5);
assert.deepEqual(expiryBatchAmounts(half[0], eggs, half), { original: 1, consumed: 0.5, available: 0.5, remaining: 0.5 });
for (const amount of [0, -1, 0.6, NaN, Infinity]) {
  assert.throws(() => consumeExpiryBatch(eggs, half, 'e1', amount));
}
const full = consumeExpiryBatch(eggs, half, 'e1', 0.5);
assert.equal(full[0].status, 'consumed');
assert.equal(expiryBatchAmounts(full[0], eggs, full).available, 0);
assert.throws(() => consumeExpiryBatch(eggs, full, 'e1', 0.1));
assert.equal(expiryBatchAmounts(withExpiryStatus(full[0], 'available'), eggs).available, 1);
assert.equal(consumeExpiryBatch(eggs, half, 'e2')[1].status, 'consumed');

const unspecified = [{ id: 'u', date: '2027-01-13', qty: null, status: 'available' }];
const inferred = consumeExpiryBatch(eggs, unspecified, 'u', 0.5);
assert.equal(inferred[0].qty, 2);
assert.equal(inferred[0].consumedQty, 0.5);

const mealTrips = [{
  id: 'meal', status: 'closed', createdAt: '2027-01-10T12:00:00Z', closedAt: '2027-01-10T12:00:00Z',
  items: [{ ...eggs, id: 'eggs', expiryBatches: half }],
}];
assert.equal(availableFoods(mealTrips, null, '2027-01-10').reduce((n, f) => n + f.qty, 0), 45);

console.log('expiry domain: ok');
