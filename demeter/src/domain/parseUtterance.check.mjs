import assert from 'node:assert/strict';
import { parseUtterance, findItemMatches, applyPendingDiscount } from './parseUtterance.ts';
import { revisedLine } from './cartLine.ts';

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
const eggsX30 = parseUtterance('cubeta de huevos x30 2 cubetas a 10500 cada una').item;
assert.deepEqual([eggsX30.name, eggsX30.qty, eggsX30.unit, eggsX30.packQty, eggsX30.packUnit], ['huevos', 2, 'cubeta', 30, 'und']);
const coffee = parseUtterance('Café 425 g por 22400 en total').item;
assert.deepEqual([coffee.name, coffee.qty, coffee.unit, coffee.amount], ['cafe', 425, 'g', 22400]);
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

// Nombre, cantidad, unidad, presentación y precio quedan en campos separados.
const normalized = [
  // frase, nombre, cantidad, unidad, contenido, unidad del contenido, precio
  ['papa 2 kg por 8000 en total', 'papa', 2, 'kg', undefined, undefined, 8000],
  ['2 kg de papa por 8000 en total', 'papa', 2, 'kg', undefined, undefined, 8000],
  ['Papa 2kg por $8.000 en total.', 'papa', 2, 'kg', undefined, undefined, 8000],
  ['papa dos kilos por ocho mil en total', 'papa', 2, 'kg', undefined, undefined, 8000],
  ['arroz por doscientos cincuenta mil', 'arroz', 1, 'und', undefined, undefined, 250000],
  ['papa doscientos cincuenta gramos por mil quinientos pesos en total', 'papa', 250, 'g', undefined, undefined, 1500],
  ['papa por treinta y dos mil quinientos cincuenta', 'papa', 1, 'und', undefined, undefined, 32550],
  ['carne por un millón doscientos mil', 'carne', 1, 'und', undefined, undefined, 1200000],
  ['papa dos libras y media por diez mil en total', 'papa', 2.5, 'lb', undefined, undefined, 10000],
  ['papa 1,5 kg por $6.000 en total', 'papa', 1.5, 'kg', undefined, undefined, 6000],
  ['papa 1.5 kg por 6000 en total', 'papa', 1.5, 'kg', undefined, undefined, 6000],
  ['papa uno coma cinco kilos por 6000 en total', 'papa', 1.5, 'kg', undefined, undefined, 6000],
  ['papa 0,250 kg por 1000 en total', 'papa', 0.25, 'kg', undefined, undefined, 1000],
  ['arroz 1.000 g por 4.500 en total', 'arroz', 1000, 'g', undefined, undefined, 4500],
  ['leche 1,5 l por 6000 en total', 'leche', 1.5, 'lt', undefined, undefined, 6000],
  ['papa 2,5 kg por 10.500,50 en total', 'papa', 2.5, 'kg', undefined, undefined, 10501],
  ['arroz 2 paquetes de 500 g por 9000 en total', 'arroz', 2, 'paq', 500, 'g', 9000],
  ['arroz dos paquetes de quinientos gramos por nueve mil en total', 'arroz', 2, 'paq', 500, 'g', 9000],
  ['Dos bolsas de arroz de 5 kg a $20.700 cada una', 'arroz', 2, 'bolsa', 5, 'kg', 41400],
  ['arroz de 5 kg 2 bolsas a 20700 cada una', 'arroz', 2, 'bolsa', 5, 'kg', 41400],
  ['3 botellas de leche de 1,5 litros por 15000 en total', 'leche', 3, 'botella', 1.5, 'lt', 15000],
  ['gaseosa 6 latas de 330 ml por 12000 en total', 'gaseosa', 6, 'lata', 330, 'ml', 12000],
  ['arroz 2 bolsas de 1 libra por 6000 en total', 'arroz', 2, 'bolsa', 1, 'lb', 6000],
  ['arroz 3 x 500 g por 12000 en total', 'arroz', 3, 'paq', 500, 'g', 12000],
  ['arroz 2x500g por 9000 en total', 'arroz', 2, 'paq', 500, 'g', 9000],
  ['arroz paquete de 500 g por 3000 en total', 'arroz', 1, 'paq', 500, 'g', 3000],
  ['Dos cubetas de treinta huevos a diez mil quinientos cada una', 'huevos', 2, 'cubeta', 30, 'und', 21000],
  ['arroz 2 paquetes de 12 unidades por 9000 en total', 'arroz', 2, 'paq', 12, 'und', 9000],
  ['arroz 2 paquetes de 500 g cada uno por 9000 en total', 'arroz', 2, 'paq', 500, 'g', 9000],
  ['arroz 2 kg por 10000 en total con descuento de 1000', 'arroz', 2, 'kg', undefined, undefined, 9000],
  ['arroz por 10.000 con descuento de 2 mil', 'arroz', 1, 'und', undefined, undefined, 8000],
  ['arroz 2 kg por 10000 en total con 10% de descuento', 'arroz', 2, 'kg', undefined, undefined, 9000],
  ['arroz 2 kg por 10000 en total con descuento del 12,5%', 'arroz', 2, 'kg', undefined, undefined, 8750],
  ['arroz por 10000 con descuento de 10 por ciento', 'arroz', 1, 'und', undefined, undefined, 9000],
  ['arroz 2 paquetes de 500 g con descuento de 500 por 9000 en total', 'arroz', 2, 'paq', 500, 'g', 8500],
];
for (const [phrase, name, qty, unit, packQty, packUnit, amount] of normalized) {
  const parsed = parseUtterance(phrase);
  assert.equal(parsed.intent, 'add', phrase);
  const i = parsed.item;
  assert.deepEqual(
    [i.name, i.qty, i.unit, i.packQty, i.packUnit, i.amount],
    [name, qty, unit, packQty, packUnit, amount],
    phrase,
  );
  assert.equal(Boolean(i.needsConfirm), false, phrase);
}

for (const phrase of ['papa 2 kg por 8000', 'papa 2 kg por 8', 'arroz 2 paquetes de 500 g por 9000']) {
  assert.equal(parseUtterance(phrase).item.needsConfirm, true, phrase);
}
const ambiguousDiscount = parseUtterance('papa 2 kg por 8000 con descuento de 500').item;
assert.equal(ambiguousDiscount.needsConfirm, true);
assert.equal(ambiguousDiscount.amount, 8000);
assert.equal(applyPendingDiscount(8000, ambiguousDiscount), 7500);
assert.equal(applyPendingDiscount(16000, ambiguousDiscount), 15500);
const ambiguousPercent = parseUtterance('papa 2 kg por 8000 con 10% de descuento').item;
assert.equal(ambiguousPercent.needsConfirm, true);
assert.equal(applyPendingDiscount(8000, ambiguousPercent), 7200);

const onlyDiscount = parseUtterance('descuento de 1000 en el arroz');
assert.equal(onlyDiscount.intent, 'update');
assert.equal(revisedLine({ qty: 1, amount: 5000 }, onlyDiscount.item).amount, 4000);
const percentDiscount = parseUtterance('queso descuento del 10%');
assert.equal(percentDiscount.intent, 'update');
assert.equal(revisedLine({ qty: 1, amount: 10000 }, percentDiscount.item).amount, 9000);
const corrected = parseUtterance('cambia queso a 10000 con descuento de 1000');
assert.equal(corrected.intent, 'update');
assert.equal(revisedLine({ qty: 1, amount: 12000 }, corrected.item).amount, 9000);
assert.equal(parseUtterance('queso 10000 con descuento de 12000').intent, 'invalid');

console.log('parseUtterance check ok');
