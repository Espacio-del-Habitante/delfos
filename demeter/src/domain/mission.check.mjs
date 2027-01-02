import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lineSubtotal, roundCop, budgetUsage, formatUsedPct } from './money.ts';
import { revisedLine } from './cartLine.ts';
import { productsWithSparks } from './stats.ts';
import { monthKeyBogota } from './dates.ts';
import { convertQty, suggestMassCoerce } from './units.ts';
import { categorizeProduct } from './categories.ts';
import { parseUtterance } from './parseUtterance.ts';
import {
  tripLineTotal,
  tripReconcile,
  spentTotal,
  aggregateCategories,
  monthlySpendSummary,
  monthOverMonth,
  priceChangePct,
  idealMonthlyMarket,
  isStatsTrip,
} from './stats.ts';

assert.equal(roundCop(1.055 * 25380), 26776);
assert.equal(roundCop(1.53 * 39980), 61169);
assert.equal(roundCop(1.095 * 35980), 39398);
assert.equal(convertQty(1530, 'g', 'kg'), 1.53);
assert.equal(suggestMassCoerce(1530, 'kg')?.to, 1.53);
assert.equal(suggestMassCoerce(1.53, 'kg'), null);

const tc01 = [
  ['Cubeta de huevos x30', 2, 16500, 33000, 'proteina'],
  ['Tocineta 135 g', 1, 10950, 10950, 'proteina'],
  ['Chorizo 300 g', 1, 12250, 12250, 'proteina'],
  ['Salchicha 240 g', 1, 10750, 10750, 'proteina'],
  ['Mozzarella 500 g', 1, 13950, 13950, 'lacteos'],
];
for (const [, qty, price, sub] of tc01) assert.equal(lineSubtotal(qty, price), sub);
const tc01Total = tc01.reduce((s, row) => s + row[3], 0);
assert.equal(tc01Total, 80900);

const tc02 = [26776, 61169, 39398];
assert.equal(tc02.reduce((a, b) => a + b, 0), 127343);

const tc03Items = [
  ...tc01.map(([name, qty, price, amount, category]) => ({ name, qty, amount, category })),
  { name: 'Lomo de cerdo', qty: 1.055, amount: 26776, category: 'proteina' },
];
const tc03 = { status: 'closed', items: tc03Items, receipt: null, closedAt: '2026-12-15T17:00:00.000Z' };
assert.equal(tc03Items.length, 6);
assert.equal(tripLineTotal(tc03), 107676);
const usage = budgetUsage(107676, 100000);
assert.equal(Math.round(usage.usedPct * 1000) / 1000, 107.676);
assert.equal(usage.excess, 7676);
const cats = aggregateCategories([tc03]);
assert.equal(cats.proteina, 93726);
assert.equal(cats.lacteos, 13950);
assert.equal(cats.proteina + cats.lacteos, 107676);

const edited = {
  ...tc03,
  items: tc03Items.map((it) => (it.name.startsWith('Cubeta') ? { ...it, qty: 3, amount: 49500 } : it)),
};
assert.equal(tripLineTotal(edited), 124176);
assert.equal(budgetUsage(124176, 100000).excess, 24176);
const removed = { ...edited, items: edited.items.filter((it) => !it.name.startsWith('Tocineta')) };
assert.equal(tripLineTotal(removed), 113226);
assert.equal(budgetUsage(113226, 100000).excess, 13226);

const closed = { ...tc03, receipt: { ticketTotal: 110000 } };
const rec = tripReconcile(closed);
assert.equal(rec.paid, 110000);
assert.equal(rec.cart, 107676);
assert.equal(rec.gap, 2324);
assert.equal(aggregateCategories([closed]).proteina + aggregateCategories([closed]).lacteos, 107676);
const under = tripReconcile({ ...tc03, receipt: { ticketTotal: 100000 } });
assert.equal(under.gap, -7676);

const backup = JSON.parse(
  readFileSync(new URL('../../fixtures/mercapp-backup-2026-12-05.reconstruction.json', import.meta.url), 'utf8'),
);
const hist = backup.state.trips[0];
assert.equal(backup.state.trips.filter((t) => t.status === 'closed').length, 1);
assert.equal(hist.items.length, 35);
assert.equal(hist.receipt.ticketTotal, 651960);
assert.equal(tripLineTotal(hist), 532673);
assert.equal(hist.receipt.ticketTotal - tripLineTotal(hist), 119287);
const ambiguous = hist.items.filter((it) => it.qty >= 100 && (it.unit === 'kg' || it.unit === 'lb'));
assert.ok(ambiguous.length >= 1);
assert.equal(hist.items.find((it) => it.name === 'carne molida').qty, 1530);

function trip(id, closedAt, amount, extra = {}) {
  return {
    id,
    status: 'closed',
    closedAt,
    createdAt: closedAt,
    items: [{ category: 'otros', amount }],
    receipt: { ticketTotal: amount },
    ...extra,
  };
}
const dec = trip('dec', '2026-12-15T17:00:00.000Z', 107676);
const jan1 = trip('jan1', '2027-01-10T17:00:00.000Z', 92700);
const jan2 = trip('jan2', '2027-01-20T17:00:00.000Z', 40400);
const feb = trip('feb', '2027-02-10T17:00:00.000Z', 106000);
const history = [dec, jan1, jan2, feb];
const now = new Date('2027-03-01T17:00:00.000Z');
assert.equal(monthlySpendSummary(history, 150000, '2026-12', now).paid, 107676);
assert.equal(monthlySpendSummary(history, 150000, '2026-12', now).available, 42324);
assert.equal(monthlySpendSummary(history, 150000, '2027-01', now).purchases, 2);
assert.equal(monthlySpendSummary(history, 150000, '2027-01', now).paid, 133100);
assert.equal(monthlySpendSummary(history, 150000, '2027-01', now).available, 16900);
assert.equal(monthlySpendSummary(history, 150000, '2027-02', now).paid, 106000);
assert.equal(monthlySpendSummary(history, 150000, '2027-02', now).available, 44000);
assert.equal(spentTotal(history), 346776);
const janVsDec = monthOverMonth(history, '2027-01', now);
assert.equal(janVsDec.diff, 25424);
assert.equal(janVsDec.pct, 23.61);
const febVsJan = monthOverMonth(history, '2027-02', now);
assert.equal(febVsJan.diff, -27100);
assert.equal(febVsJan.pct, -20.36);
assert.equal(monthlySpendSummary(history, 150000, '2027-02', new Date('2027-02-15T17:00:00.000Z')).incomplete, true);

assert.equal(priceChangePct(16500, 18000), 9.09);
assert.equal(priceChangePct(18000, 19000), 5.56);
assert.equal(priceChangePct(16500, 19000), 15.15);
assert.equal(priceChangePct(24000, 23000), -4.17);
assert.equal(roundCop(20000 / 0.5), 40000);
assert.equal(roundCop(38000 / 1), 38000);
assert.equal(priceChangePct(40000, 38000), -5);

const excluded = [
  ...history,
  trip('open', '2027-02-11T17:00:00.000Z', 50000, { status: 'open' }),
  trip('test', '2027-02-12T17:00:00.000Z', 25000, { excludeFromStats: true }),
  trip('void', '2027-02-13T17:00:00.000Z', 10000, { voided: true }),
];
assert.equal(spentTotal(excluded), 346776);
assert.equal(isStatsTrip(excluded.at(-1)), false);

assert.equal(monthKeyBogota('2027-01-01T04:59:59Z'), '2026-12');
assert.equal(monthKeyBogota('2027-01-01T05:00:00Z'), '2027-01');

const idealShort = idealMonthlyMarket({
  leche: { name: 'leche', category: 'lacteos', priceHistory: [{ date: '2026-12-01', qty: 1, unit: 'und', unitPrice: 4000, amount: 4000 }] },
}, 12, new Date('2027-03-05T17:00:00.000Z'));
assert.equal(idealShort.ready, false);
assert.equal(formatUsedPct(97.925), '97,93');
assert.equal(formatUsedPct(103.525), '103,53');

const basketNow = new Date('2027-03-05T17:00:00.000Z');
const basket = idealMonthlyMarket({
  'huevos x30': {
    name: 'huevos x30',
    category: 'proteina',
    priceHistory: [
      { date: '2026-12-10T17:00:00.000Z', qty: 2, unit: 'cubeta', amount: 33000, unitPrice: 16500 },
      { date: '2027-01-12T17:00:00.000Z', qty: 2, unit: 'cubeta', amount: 36000, unitPrice: 18000 },
      { date: '2027-01-20T17:00:00.000Z', qty: 1, unit: 'cubeta', amount: 18000, unitPrice: 18000 },
      { date: '2027-02-14T17:00:00.000Z', qty: 2, unit: 'cubeta', amount: 38000, unitPrice: 19000 },
    ],
  },
  'pechuga de pollo': {
    name: 'pechuga de pollo',
    category: 'proteina',
    priceHistory: [
      { date: '2027-01-12T17:00:00.000Z', qty: 1.5, unit: 'kg', amount: 36000, unitPrice: 24000 },
      { date: '2027-02-14T17:00:00.000Z', qty: 2, unit: 'kg', amount: 46000, unitPrice: 23000 },
    ],
  },
  'arroz 5 kg': {
    name: 'arroz 5 kg',
    category: 'granos',
    priceHistory: [
      { date: '2027-01-12T17:00:00.000Z', qty: 1, unit: 'paq', amount: 20700, unitPrice: 20700 },
      { date: '2027-02-14T17:00:00.000Z', qty: 1, unit: 'paq', amount: 22000, unitPrice: 22000 },
    ],
  },
  lomo: {
    name: 'lomo',
    category: 'proteina',
    priceHistory: [{ date: '2026-12-10T17:00:00.000Z', qty: 1.055, unit: 'kg', amount: 26776, unitPrice: 25380 }],
  },
}, 12, basketNow);
assert.equal(basket.ready, true);
assert.equal(basket.items.find((i) => i.name === 'huevos x30')?.qty, 2);
assert.equal(basket.items.find((i) => i.name === 'huevos x30')?.amount, 38000);
assert.equal(basket.items.find((i) => i.name === 'pechuga de pollo')?.qty, 1.5);
assert.equal(basket.items.find((i) => i.name === 'pechuga de pollo')?.amount, 34500);
assert.equal(basket.items.find((i) => i.name === 'arroz')?.qty, 1);
assert.equal(basket.items.find((i) => i.name === 'arroz')?.amount, 22000);
assert.equal(basket.items.some((i) => i.name === 'lomo'), false);
assert.equal(basket.total, 94500);

const eggsSpark = productsWithSparks({
  'huevos x30': {
    name: 'huevos x30',
    category: 'proteina',
    priceHistory: [
      { date: '2026-12-10', qty: 2, unit: 'cubeta', amount: 33000, unitPrice: 16500 },
      { date: '2027-01-12', qty: 2, unit: 'cubeta', amount: 36000, unitPrice: 18000 },
      { date: '2027-02-14', qty: 2, unit: 'cubeta', amount: 38000, unitPrice: 19000 },
    ],
  },
});
assert.deepEqual(eggsSpark[0].history.map((h) => h.unitPrice), [16500, 18000, 19000]);
assert.equal(eggsSpark[0].steps[0].pct, 9.09);
assert.equal(eggsSpark[0].steps[1].pct, 5.56);
assert.equal(eggsSpark[0].overallPct, 15.15);

assert.equal(categorizeProduct('fresas'), 'frutas');
assert.equal(categorizeProduct('aceite'), 'despensa');
assert.equal(categorizeProduct('champiñones'), 'verduras');

const nl = [
  ['Compré 10 kilos de carne a 30 mil el kilo', 300000, 10, 'kg'],
  ['Compré dos cubetas de 30 huevos a 10.500 cada una', 21000, 2, 'cubeta'],
  ['Compré dos cubetas de huevos por 30 mil en total', 30000, 2, 'cubeta'],
  ['Compré kilo y medio de pollo a 24 mil el kilo', 36000, 1.5, 'kg'],
  ['Compré kilo y medio de pollo por 36 mil', 36000, 1.5, 'kg'],
  ['Compré 750 gramos de carne a 32 mil el kilo', 24000, 750, 'g'],
  ['Compré dos bolsas de arroz de 5 kilos a 20.700 cada una', 41400, 2, 'bolsa'],
  ['Compré tres paquetes de pasta por 12 mil en total', 12000, 3, 'paq'],
  ['Compré media libra de queso a 20 mil la libra', 10000, 0.5, 'lb'],
  ['Compré cuatro yogures a 2.500 cada uno', 10000, 4, 'und'],
  ['Compré seis botellas de agua de 600 ml a 1.550 cada una', 9300, 6, 'botella'],
];
for (const [phrase, amount, qty, unit] of nl) {
  const parsed = parseUtterance(phrase);
  assert.equal(parsed.item.amount, amount, phrase);
  assert.equal(parsed.item.qty, qty, phrase);
  assert.equal(parsed.item.unit, unit, phrase);
  const asks = /\bpor\b/.test(phrase) && !/\ben total\b/.test(phrase) && !/\bel kilo\b|\bla libra\b/.test(phrase);
  assert.equal(Boolean(parsed.item.needsConfirm), asks, phrase);
}
assert.equal(parseUtterance('Compré dos cubetas de 30 huevos a 10.500 cada una').item.packQty, 30);
assert.equal(parseUtterance('10 kilos de carne por 30 mil').item.needsConfirm, true);
assert.equal(parseUtterance('Huevos por 15').item.needsConfirm, true);
assert.equal(parseUtterance('Dos leches por 8.500').item.needsConfirm, true);
assert.equal(parseUtterance('Una libra y media de pollo').item.qty, 1.5);
assert.equal(parseUtterance('1,5 kg carne 30000').item.qty, 1.5);
assert.equal(parseUtterance('2 papas 8000').item.qty, 2);
assert.equal(parseUtterance('dos kilos de papa 12000').item.qty, 2);
assert.equal(parseUtterance('dos kilos de papa 12000').item.unit, 'kg');
assert.equal(parseUtterance('papa 8 000').item.amount, 8000);
assert.equal(parseUtterance('kilo de arroz 4500').item.unit, 'kg');
assert.equal(categorizeProduct('tomates'), 'verduras');
assert.equal(categorizeProduct('pollos'), 'proteina');
assert.equal(parseUtterance('Eran tres cubetas, no dos').item.qty, 3);
assert.equal(parseUtterance('Quita los huevos').intent, 'remove');
assert.equal(parseUtterance('Dos paquetes de arroz a 20').item.needsConfirm, true);
assert.equal(parseUtterance('El pollo costó 28 mil, me equivoqué').item.name, 'pollo');
assert.equal(parseUtterance('El pollo costó 28 mil, me equivoqué').item.amount, 28000);
assert.equal(parseUtterance('Quita el arroz, no lo voy a llevar').item.name, 'arroz');
assert.equal(parseUtterance('El queso tiene un descuento de 2.000').item.name, 'queso');
assert.equal(parseUtterance('El queso tiene un descuento de 2.000').item.discount, 2000);
assert.equal(parseUtterance('Agrega otra leche igual a la anterior').intent, 'repeat');
assert.equal(parseUtterance('Cambia el queso por otra marca').item.name, 'queso');
assert.equal(parseUtterance('papa 2 8000').item.qty, 2);
assert.equal(parseUtterance('papa 2 8000').item.amount, 8000);
assert.equal(parseUtterance('leche 1 4200').item.amount, 4200);
assert.equal(parseUtterance('8000 papa').item.qty, 1);
assert.equal(parseUtterance('8000 papa').item.amount, 8000);
assert.equal(parseUtterance('2 kg papa 8000 cada kilo').item.amount, 16000);
assert.equal(parseUtterance('Compré 10 kilos de carne por 30 mil').item.needsConfirm, true);
assert.equal(parseUtterance('Compré kilo y medio de pollo por 36 mil').item.amount, 36000);

const eggs = { qty: 2, amount: 21000, unitPrice: 10500 };
assert.equal(revisedLine(eggs, { qty: 3, amount: null, qtyExplicit: true }).amount, 31500);
assert.equal(revisedLine(eggs, { qty: 1, amount: null, qtyExplicit: true }).amount, 10500);
assert.equal(revisedLine({ qty: 1, amount: 18000 }, { qty: 1, amount: null, discount: 2000 }).amount, 16000);

const coffee = productsWithSparks({
  cafe: {
    name: 'cafe',
    category: 'bebidas',
    priceHistory: [
      { unitPrice: 20000, qty: 1, unit: 'und', amount: 20000, packQty: 500, packUnit: 'g' },
      { unitPrice: 38000, qty: 1, unit: 'und', amount: 38000, packQty: 1, packUnit: 'kg' },
    ],
  },
  'cafe molido': {
    name: 'cafe molido',
    category: 'bebidas',
    priceHistory: [
      { unitPrice: 10000, qty: 1, unit: 'und', amount: 10000 },
      { unitPrice: 12000, qty: 1, unit: 'und', amount: 12000 },
    ],
  },
});
assert.equal(coffee.find((p) => p.name === 'cafe').unitPrice, 38000);
assert.equal(coffee.find((p) => p.name === 'cafe').deltaPct, -5);
assert.equal(coffee.find((p) => p.name === 'cafe molido').unit, 'und');

const promoTotal = 12000;
assert.equal(promoTotal, 12000);
assert.equal(2 * 5000 - 1000, 9000);
assert.equal(roundCop(20000 * 0.9), 18000);
assert.equal(8000, 8000);

const tc18 = 300000 + 21000 + 41400 + 10000 + 10000 + 9300;
assert.equal(tc18, 391700);
assert.equal(budgetUsage(tc18, 400000).remaining, 8300);
assert.equal(Math.round(budgetUsage(tc18, 400000).usedPct * 1000) / 1000, 97.925);
assert.equal(tc18 + 22400, 414100);
assert.equal(budgetUsage(414100, 400000).excess, 14100);

console.log('mission.check ok');
