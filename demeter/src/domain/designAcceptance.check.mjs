// Valores de aceptación del Design System. Datos ficticios.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { budgetUsage, lineSubtotal } from './money.ts';
import { lineFromSpokenUnitPrice, unitPriceAs } from './units.ts';
import { parseUtterance } from './parseUtterance.ts';
import { monthKeyBogota } from './dates.ts';
import {
  categoryDetail, categoryBars, filterPriceRows, idealMonthlyMarket, monthlySpendSummary,
  monthOverMonth, priceChangePct, priceChangeRows, spentTotal, tripReconcile,
} from './stats.ts';

const results = [];
function check(id, fn) {
  try {
    const obtained = fn();
    results.push({ id, status: 'PASS', obtained });
    console.log(`PASS ${id} ${typeof obtained === 'string' ? obtained : JSON.stringify(obtained)}`);
  } catch (e) {
    results.push({ id, status: 'FAIL', error: e.message });
    console.log(`FAIL ${id} ${e.message}`);
  }
}
const pct = (n) => Math.round(n * 100) / 100;
const trip = (date, amount, extra = {}) => ({
  createdAt: date, closedAt: date, status: 'closed',
  items: [{ name: 'producto', category: 'otros', qty: 1, unit: 'und', amount }], ...extra,
});
const day = (month, d = 10) => `${month}-${String(d).padStart(2, '0')}T15:00:00.000Z`;

check('B01', () => {
  const total = 23000 + 18750 + 12000;
  const u = budgetUsage(total, 100000);
  assert.equal(total, 53750);
  assert.equal(u.remaining, 46250);
  assert.equal(pct(u.usedPct), 53.75);
  return { total, available: u.remaining, usedPct: pct(u.usedPct) };
});
check('B02', () => {
  const meat = lineSubtotal(10, 30000);
  const eggs = lineSubtotal(2, 10500);
  const u = budgetUsage(meat + eggs, 400000);
  assert.deepEqual([meat, eggs, meat + eggs, 2 * 30, u.remaining, pct(u.usedPct)], [300000, 21000, 321000, 60, 79000, 80.25]);
  const parsed = parseUtterance('2 cubetas de huevos x30 a 10500 cada una');
  assert.equal(parsed.intent, 'add');
  assert.equal(parsed.item.qty, 2);
  assert.equal(parsed.item.amount, 21000);
  return { meat, eggs, total: meat + eggs, eggCount: 60, available: u.remaining, parsed: parsed.item };
});
check('B03', () => {
  const amount = lineFromSpokenUnitPrice(750, 'g', 32000);
  assert.equal(amount, 24000);
  const parsed = parseUtterance('750 g de carne a 32000 el kilo');
  assert.equal(parsed.item.amount, 24000);
  return { amount };
});
check('B04', () => {
  const p = parseUtterance('10 kg de carne por 30 mil');
  assert.equal(p.item.needsConfirm, true);
  assert.equal(p.item.amount, 30000);
  assert.equal(lineFromSpokenUnitPrice(p.item.qty, p.item.unit, p.item.amount), 300000);
  return { needsConfirm: p.item.needsConfirm, question: p.item.confirmReason };
});
check('B05', () => {
  for (const input of ['-3 kg de carne 30000', 'arroz 0', 'arroz $0']) {
    const p = parseUtterance(input);
    assert.equal(p.intent, 'invalid', `${input}: ${JSON.stringify(p)}`);
  }
  assert.equal(lineSubtotal(-3, 1000), 0);
  return 'Entradas inválidas rechazadas';
});

const months = [
  trip(day('2026-12'), 107676),
  trip(day('2027-01', 5), 92700),
  trip(day('2027-01', 20), 40400),
  trip(day('2027-02'), 106000),
];
const march = new Date('2027-03-10T15:00:00Z');
check('B06', () => {
  const got = ['2026-12', '2027-01', '2027-02'].map((m) => {
    const s = monthlySpendSummary(months, 150000, m, march);
    return [s.paid, s.purchases, s.available, pct(s.paid / s.budget * 100)];
  });
  assert.deepEqual(got, [[107676, 1, 42324, 71.78], [133100, 2, 16900, 88.73], [106000, 1, 44000, 70.67]]);
  assert.equal(spentTotal(months), 346776);
  return { months: got, total: spentTotal(months) };
});
check('B07', () => {
  const changed = structuredClone(months);
  changed[2].voided = true;
  changed.push(
    trip(day('2027-01'), 50000, { status: 'open' }),
    trip(day('2027-01'), 25000, { excludeFromStats: true }),
    trip(day('2027-01'), 10000, { voided: true }),
  );
  const jan = monthlySpendSummary(changed, 150000, '2027-01', march);
  assert.deepEqual([jan.paid, jan.purchases, jan.available, spentTotal(changed)], [92700, 1, 57300, 306376]);
  return { january: jan.paid, purchases: jan.purchases, available: jan.available, total: spentTotal(changed) };
});
check('B08', () => {
  const now = new Date('2026-12-20T15:00:00Z');
  const ts = [
    trip(day('2026-09'), 184600), trip(day('2026-10'), 215700), trip(day('2026-11'), 204800),
    trip(day('2026-12', 2), 100000), trip(day('2026-12', 9), 36750),
  ];
  const dec = monthlySpendSummary(ts, 450000, '2026-12', now);
  assert.equal(spentTotal(ts), 741850);
  assert.deepEqual([dec.paid, dec.available, pct(dec.paid / dec.budget * 100), dec.purchases, dec.incomplete], [136750, 313250, 30.39, 2, true]);
  const oct = monthOverMonth(ts, '2026-10', now);
  const nov = monthOverMonth(ts, '2026-11', now);
  assert.deepEqual([oct.diff, oct.pct, oct.comparable], [31100, 16.85, true]);
  assert.deepEqual([nov.diff, nov.pct, nov.comparable], [-10900, -5.05, true]);
  assert.equal(monthOverMonth(ts, '2026-12', now).comparable, false);
  return { total: 741850, october: [oct.diff, oct.pct], november: [nov.diff, nov.pct], decemberComparable: false };
});
check('B09', () => {
  const line = (name, category, amount) => ({ name, category, amount, qty: 1, unit: 'und' });
  const t = trip(day('2026-12'), 0, { items: [
    line('pechuga', 'proteina', 24000), line('huevos', 'proteina', 19500), line('carne', 'proteina', 18750),
    line('arroz', 'granos', 23000), line('leche', 'lacteos', 21800), line('tomate', 'verduras', 12300),
    line('pan', 'harinas', 6900), line('jabón', 'aseo', 6000), line('banano', 'frutas', 4500),
  ] });
  const bars = categoryBars([t]);
  assert.equal(bars.reduce((s, b) => s + b.amount, 0), 136750);
  const protein = categoryDetail([t, trip(day('2026-11'), 9000)], 'proteina', '2026-12');
  assert.equal(protein.total, 62250);
  assert.equal(protein.products.length, 3);
  assert.equal(pct(protein.total / 136750 * 100), 45.52);
  return { protein: protein.total, pct: pct(protein.total / 136750 * 100) };
});

const point = (amount, i, unit = 'cubeta', extra = {}) => ({
  unitPrice: amount, qty: 1, unit, amount, date: day('2026-11', i + 1), ...extra,
});
const eggs = { name: 'huevos x30', category: 'proteina', priceHistory: [18000, 19000, 19000, 19500].map((p, i) => point(p, i)) };
const coffee = { name: 'café', category: 'otros', priceHistory: [
  point(20000, 0, 'und', { packQty: 500, packUnit: 'g' }),
  point(38000, 1, 'und', { packQty: 1, packUnit: 'kg' }),
] };
check('B10', () => {
  const [r] = priceChangeRows({ eggs });
  const series = [18000, 19000, 19000, 19500];
  const steps = series.slice(1).map((p, i) => priceChangePct(series[i], p));
  assert.deepEqual([r.delta, r.deltaPct, r.overallPct], [500, 2.63, 8.33]);
  assert.deepEqual(steps, [5.56, 0, 2.63]);
  return { delta: r.delta, deltaPct: r.deltaPct, steps, overallPct: r.overallPct };
});
check('B11', () => {
  assert.equal(unitPriceAs(20000, 500, 'g', 'kg'), 40000);
  const [r] = priceChangeRows({ coffee });
  assert.deepEqual([r.unit, r.previousPrice, r.unitPrice, r.delta, r.deltaPct], ['kg', 40000, 38000, -2000, -5]);
  return { unit: r.unit, previous: r.previousPrice, current: r.unitPrice, delta: r.delta, pct: r.deltaPct };
});
check('B12', () => {
  const t = trip(day('2026-12'), 107676, { receipt: { ticketTotal: 110000 } });
  assert.deepEqual(tripReconcile(t), { cart: 107676, ticket: 110000, paid: 110000, gap: 2324 });
  assert.equal(categoryBars([t]).reduce((s, b) => s + b.amount, 0), 107676);
  return tripReconcile(t);
});
check('B13', () => {
  const ts = [trip('2027-01-01T04:59:59Z', 1000), trip('2027-01-01T05:00:00Z', 2000)];
  assert.deepEqual(ts.map((t) => monthKeyBogota(t.closedAt)), ['2026-12', '2027-01']);
  assert.equal(monthlySpendSummary(ts, 0, '2026-12', march).paid, 1000);
  assert.equal(monthlySpendSummary(ts, 0, '2027-01', march).paid, 2000);
  return ['2026-12', '2027-01'];
});
check('B14', () => {
  const now = new Date('2026-12-15T15:00:00Z');
  const product = (name, ms, price) => ({
    name, category: 'otros',
    priceHistory: ms.map((m, i) => ({ unitPrice: price + i * 100, qty: 1, unit: 'und', amount: price + i * 100, date: day(m) })),
  });
  const all = ['2026-09', '2026-10', '2026-11'];
  const products = {
    eggs: product('huevos', all, 18000),
    chicken: product('pechuga', all.slice(1), 20000),
    rice: product('arroz', all.slice(0, 2), 5000),
    occasional: product('chocolate', all.slice(2), 7000),
  };
  const r = idealMonthlyMarket(products, 12, now);
  assert.deepEqual(r.items.map((i) => i.name).sort(), ['arroz', 'huevos', 'pechuga']);
  assert.equal(r.items.find((i) => i.name === 'huevos').amount, 18200);
  const short = idealMonthlyMarket({ eggs: product('huevos', all.slice(1), 18000) }, 12, now);
  assert.equal(short.ready, false);
  assert.deepEqual(short.items, []);
  return { items: r.items.map((i) => [i.name, i.qty, i.amount]), total: r.total };
});
check('F05', () => {
  const same = { name: 'arroz', category: 'granos', priceHistory: [point(5000, 0, 'kg'), point(5000, 1, 'kg')] };
  const single = { name: 'sal', category: 'otros', priceHistory: [point(2000, 0)] };
  const rows = priceChangeRows({ eggs, coffee, same, single });
  const names = (f) => filterPriceRows(rows, f, 'name').map((r) => r.name);
  assert.deepEqual(names('up'), ['huevos x30']);
  assert.equal(names('down').length, 1);
  assert.deepEqual(names('same'), ['arroz']);
  assert.equal(rows.find((r) => r.name === 'sal').status, 'insufficient');
  return { up: names('up'), down: names('down'), same: names('same') };
});

if (process.env.ACCEPTANCE_OUT) fs.writeFileSync(process.env.ACCEPTANCE_OUT, JSON.stringify(results, null, 2) + '\n');
if (results.some((r) => r.status === 'FAIL')) process.exitCode = 1;
