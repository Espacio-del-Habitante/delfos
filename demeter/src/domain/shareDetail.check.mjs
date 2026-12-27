import assert from 'node:assert/strict';
import { habitualShareMessage, tripShareMessage } from './shareDetail.ts';

const habitual = habitualShareMessage('$175.000', 'Una estimación basada en lo que compraste durante los últimos tres meses completos.', [
  'huevos x30 · 2 cubetas · $39.000',
  'papa · 2 kilos · $16.000',
]);
assert.equal(habitual.includes('Tu mercado habitual'), true);
assert.equal(habitual.includes('Estimado $175.000'), true);
assert.equal(habitual.includes('huevos x30 · 2 cubetas · $39.000'), true);
assert.equal(habitual.includes('papa · 2 kilos · $16.000'), true);

const trip = tripShareMessage({
  store: 'MercApp',
  date: '6 dic 2026',
  paidLabel: 'Pagaste',
  paid: '$110.000',
  meta: '2 productos · finalizada',
  ticketLine: 'Factura $110.000 · detallado $107.676 · diferencia $2.324',
  lines: ['huevos x30 · 2 cubetas · $38.000', 'papa · 2 kilos · sin precio'],
});
assert.equal(trip.includes('Pagaste $110.000'), true);
assert.equal(trip.includes('diferencia $2.324'), true);
assert.equal(trip.includes('papa · 2 kilos · sin precio'), true);

console.log('shareDetail.check ok');
