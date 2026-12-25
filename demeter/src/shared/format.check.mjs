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
