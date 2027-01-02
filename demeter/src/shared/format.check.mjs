import assert from 'node:assert/strict';
import { formatCop, formatPct, formatQty } from './format.ts';

assert.equal(formatCop(12500), '$12.500');
assert.equal(formatCop(-2000), '-$2.000');
assert.equal(formatQty(1, 'und'), '1 unidad');
assert.equal(formatQty(2, 'und'), '2 unidades');
assert.equal(formatQty(1, 'paq'), '1 paquete');
assert.equal(formatQty(2, 'cubeta'), '2 cubetas');
assert.equal(formatQty(1.055, 'kg'), '1,055 kilos');
assert.equal(formatQty(1530, 'kg'), '1530 kilos');
assert.equal(formatPct(57.14), '57,1%');
assert.equal(formatPct(86), '86%');

console.log('format.check ok');

const { formatPercent, formatPlural, formatDate, formatMonth } = await import('./format.ts');
assert.equal(formatPercent(53.75), '53,75 %');
assert.equal(formatPercent(0), '0,00 %');
assert.equal(formatPercent(-5), '-5,00 %');
assert.equal(formatPercent(null), '—');
assert.equal(formatPlural(1, 'producto', 'productos'), '1 producto');
assert.equal(formatPlural(3, 'producto', 'productos'), '3 productos');
assert.equal(formatDate('2027-01-01T04:59:59Z', { year: 'numeric', month: '2-digit', day: '2-digit' }), '31/12/2026');
assert.equal(formatDate('2027-01-01T05:00:00Z', { year: 'numeric', month: '2-digit', day: '2-digit' }), '01/01/2027');
assert.equal(formatDate('2027-01-01', { year: 'numeric', month: '2-digit', day: '2-digit' }), '01/01/2027');
assert.equal(formatDate('invalid'), '—');
assert.equal(formatMonth('2026-12'), 'diciembre de 2026');
