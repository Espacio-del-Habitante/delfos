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

console.log('expiry domain: ok');
