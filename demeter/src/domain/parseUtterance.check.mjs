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

const spoken = [
  ['Diez kilos de carne a treinta mil el kilo', 300000],
  ['Dos cubetas de treinta huevos a diez mil quinientos cada una', 21000],
  ['Dos cubetas por treinta mil en total', 30000],
  ['Kilo y medio de pollo a veinticuatro mil el kilo', 36000],
  ['Kilo y medio de pollo por treinta y seis mil', 36000],
  ['750 gramos de carne a $32.000/kg', 24000],
  ['Dos bolsas de arroz de 5 kg a $20.700 cada una', 41400],
  ['Tres paquetes de pasta por doce mil en total', 12000],
];
for (const [phrase, amount] of spoken) {
  assert.equal(parseUtterance(phrase).item.amount, amount, phrase);
}
assert.equal(parseUtterance('Diez kilos de carne por treinta mil').item.needsConfirm, true);
assert.equal(parseUtterance('Dos leches por ocho mil quinientos').item.needsConfirm, true);
assert.equal(parseUtterance('Dos paquetes de arroz a veinte').item.needsConfirm, true);
assert.match(parseUtterance('cubeta de huevos x30 2 cubetas a 10500 cada una').item.name, /x30/);
assert.match(parseUtterance('Café 425 g por 22400 en total').item.name, /425 g/);
assert.equal(parseUtterance('papa por -3').intent, 'invalid');
assert.equal(parseUtterance('papa por 0').intent, 'invalid');
assert.equal(parseUtterance('producto 50 por 1050').item.name, 'producto 50');
assert.equal(parseUtterance('producto 50 por 1050').item.qty, 1);
assert.equal(parseUtterance('producto 1 por 1001').item.name, 'producto 1');
assert.equal(parseUtterance('producto 1 por 1001').item.qty, 1);
assert.equal(parseUtterance('producto 1 por 1001').item.amount, 1001);

assert.equal(parseUtterance('3 cubetas de huevos 17 mil 500').item.amount, 17500);
assert.equal(parseUtterance('arroz 17 mil 500 g').item.amount, 17000);
assert.equal(parseUtterance('arroz 17 mil 500 g').item.qty, 500);

console.log('parseUtterance check ok');
