import assert from 'node:assert/strict';
import { parseUtterance, findItemMatches } from './parseUtterance.ts';

const papa = parseUtterance('papa 8 mil');
assert.equal(papa.intent, 'add');
assert.equal(papa.item.name, 'papa');
assert.equal(papa.item.qty, 1);
assert.equal(papa.item.amount, 8000);

const qtyUnit = parseUtterance('3 libras de papa 12000');
assert.equal(qtyUnit.item.qty, 3);
assert.equal(qtyUnit.item.unit, 'lb');
assert.equal(qtyUnit.item.amount, 12000);

assert.equal(parseUtterance('quita el arroz').intent, 'remove');
const again = parseUtterance('otra vez papa');
assert.equal(again.intent, 'repeat');
assert.equal(again.item.name, 'papa');
assert.equal(parseUtterance('ya pague').intent, 'checkout');
assert.equal(findItemMatches([{ id: '1', name: 'arroz diana' }], 'arroz').length, 1);

console.log('parseUtterance check ok');
