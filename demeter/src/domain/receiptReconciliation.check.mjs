import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as R from './receiptReconciliation.ts';
import { AI_PROMPTS, buildReceiptPrompt } from './aiPrompts.ts';
import { validateExpiryPurchase, expiryAssigned } from './expiry.ts';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/field/${f}.json`, import.meta.url), 'utf8'));
const parse = (raw) => { const r = R.parseReceipt(JSON.stringify(raw)); assert.ok(r.ok, JSON.stringify(r)); return r.data; };
const acceptAll = (rows) => Object.fromEntries(rows.filter((r) => r.status !== 'exact' && r.status !== 'unreadable').map((r) => [r.id, { action: 'accept' }]));
const run = (s) => { const data = parse(s.receipt); const rows = R.reconcile(s.cart, data); return { data, rows, totals: (d = {}) => R.reconciliationTotals(s.cart, data, rows, d, 'r1') }; };
const find = (rows, re) => rows.find((r) => re.test(r.group?.name || r.cart?.name || ''));

assert.equal(AI_PROMPTS.receipt.id, 'receipt');
assert.ok(buildReceiptPrompt().includes(AI_PROMPTS.receipt.output));

function real(file) {
  const f = load(file);
  const truth = f.receiptLines.map((l) => l.cartName);
  const receipt = { store: f.store, total: f.receiptTotal, taxes: f.taxes, lines: f.receiptLines.map(({ cartName, ...l }) => l) };
  const t = run({ cart: f.cart, receipt });
  for (const row of t.rows) assert.equal(row.cart?.name ?? null, truth[Number(row.group.id.slice(1))], row.group.name);
  const before = t.totals();
  assert.equal(before.paid, f.receiptTotal);
  assert.equal(before.cartTotal, f.cartTotal);
  assert.equal(before.unreconciled, f.difference);
  assert.deepEqual(before.items, f.cart, 'nada se aplica sin decisión');
  const after = t.totals(acceptAll(t.rows));
  assert.equal(after.productsTotal, f.receiptTotal);
  assert.equal(after.unreconciled, 0);
  assert.deepEqual(R.applyCorrections(after.items, after.corrections), after.items, 'idempotente');
  return { ...t, after, f };
}

// A. Mercamío
const a = real('real-mercamio');
assert.equal(a.after.items.length, 30);
assert.equal(a.totals().conceptsTotal, 0, 'IVA incluido');
assert.equal(find(a.rows, /Acemas/).status, 'missing');
for (const re of [/Arroz/, /Panela/, /Huevos/]) assert.equal(find(a.rows, re).group.lines.length, 2);
assert.equal(find(a.rows, /Arroz/).status, 'exact');
assert.equal(find(a.rows, /Panela/).status, 'exact');
assert.deepEqual(find(a.rows, /Huevos/).diffs, ['price']);
assert.equal(find(a.rows, /Huevos/).after.unit, 'cubeta');
assert.deepEqual(find(a.rows, /Azúcar/).diffs, ['presentation', 'price']);
assert.deepEqual(find(a.rows, /Café/).diffs, ['presentation']);
assert.deepEqual(find(a.rows, /griego/).diffs, ['presentation', 'price']);
assert.deepEqual(find(a.rows, /Bimbo/).diffs, ['price']);
assert.equal(find(a.rows, /Paliquesos/).status, 'possible');
assert.equal(a.after.items.find((i) => i.name === 'azucar').priceSource, 'factura');
assert.equal(a.after.items.find((i) => i.name === 'azucar').qty, 3.504);
const bulk = R.acceptReliable(a.rows, {});
assert.ok(Object.keys(bulk).length > 5);
for (const r of a.rows) if (['possible', 'missing', 'extra', 'unreadable', 'exact'].includes(r.status)) assert.equal(bulk[r.id], undefined);
const sugar = find(a.rows, /Azúcar/);
assert.equal(R.acceptReliable(a.rows, { [sugar.id]: { action: 'reject' } })[sugar.id].action, 'reject');
const pali = find(a.rows, /Paliquesos/);
const split = R.reconcile(a.f.cart, a.data, { split: [pali.group.id] });
assert.equal(find(split, /Paliquesos/).status, 'missing');
assert.equal(find(split, /palitos/).status, 'extra');
// Cantidad distinta sobre el mismo caso real.
const lessRice = a.f.cart.map((i) => (i.name === 'arroz' ? { ...i, qty: 1 } : i));
assert.deepEqual(find(R.reconcile(lessRice, a.data), /Arroz/).diffs, ['quantity']);

// B. D1
const b = real('real-d1');
const item = (re) => b.after.items.find((i) => re.test(i.name));
assert.equal(item(/leche/).unitPrice, 3150);
assert.equal(item(/leche/).qty, 16);
assert.equal(item(/bocadillo/).qty, 1);
assert.deepEqual(find(b.rows, /Bocadillo/).diffs, ['quantity']);
assert.equal(find(b.rows, /Arándanos/).cart.amount, null);
assert.equal(item(/arandanos/).amount, 7600);
assert.equal(find(b.rows, /Trident/).status, 'missing');
assert.deepEqual(R.doubtfulLines(b.f.cart).map((d) => d.reason), ['oddQty', 'noPrice']);
assert.deepEqual(R.doubtfulLines(a.f.cart).map((d) => d.item.name), ['yogur griego natural']);

// Sintéticos
const S = load('synthetic-recon');
assert.equal(S.origin, 'synthetic');

const disc = run(S.discounts);
assert.deepEqual(disc.data.lines.map((l) => l.total), [20000, 13500, 12000]);
assert.equal(disc.totals(acceptAll(disc.rows)).unreconciled, 0);
assert.equal(disc.totals().conceptsTotal, -1500);

const tax = run(S.taxes);
assert.equal(tax.totals().conceptsTotal, 6250);
assert.equal(tax.totals().unreconciled, 0);
const mis = run(S.misflaggedTax);
assert.equal(mis.data.lines.length, 1);
assert.equal(mis.data.concepts[0].included, true);

const bal = run(S.balanced);
assert.equal(bal.totals().unreconciled, 0);
assert.equal(bal.totals().pending, 2, 'el total cuadrado no oculta errores');

const un = run(S.unreadable);
const bad = un.rows.filter((r) => r.status === 'unreadable');
assert.equal(bad.length, 2);
assert.deepEqual(Object.keys(R.acceptReliable(un.rows, {})), [find(un.rows, /ARROZ/).id]);
assert.equal(un.totals({ [bad[0].id]: { action: 'accept' } }).corrections.length, 0);
const fixed = un.totals({ [bad[0].id]: { action: 'edit', values: { name: 'Galletas', qty: 1, unit: 'und', amount: 6000, packQty: null, packUnit: null } } });
assert.equal(fixed.productsTotal, 20000);
assert.equal(fixed.corrections[0].edited, true);
assert.throws(() => un.totals({ [bad[0].id]: { action: 'edit', values: { name: '', qty: 0, unit: 'und', amount: 0 } } }));

const ex = run(S.extras);
assert.equal(find(ex.rows, /cerveza/).status, 'extra');
assert.equal(ex.totals(acceptAll(ex.rows)).items.length, 1);

const sim = run(S.similar);
assert.equal(find(sim.rows, /ENTERA/).cart.name, 'leche entera');
assert.equal(find(sim.rows, /ENTERA/).status, 'exact');
assert.equal(find(sim.rows, /DESLACTOSADA/).cart.name, 'leche deslactosada');
assert.equal(sim.rows.filter((r) => /ARROZ/.test(r.group.name)).length, 3);
const con = run(S.conflict);
assert.equal(con.rows[0].status, 'possible');
assert.deepEqual(R.acceptReliable(con.rows, {}), {});

const bk = run(S.bulk);
assert.equal(bk.rows.length, 1);
assert.equal(bk.rows[0].status, 'exact');
assert.deepEqual(R.reconcile(S.bulk.separateCart, bk.data).map((r) => r.status), ['exact', 'exact']);
assert.equal(R.groupReceiptLines(bk.data.lines).length, 2);

assert.deepEqual(run(S.presentation).rows[0].diffs, ['quantity', 'presentation', 'price']);

for (const raw of S.invalid.responses) assert.deepEqual(R.parseReceipt(raw), { ok: false, error: 'invalid' });
for (const raw of S.invalid.unreadable) assert.deepEqual(R.parseReceipt(raw), { ok: false, error: 'unreadable' });
const mixed = parse(S.invalid.mixed);
assert.equal(mixed.total, null);
assert.equal(mixed.lines[0].total, 5000);
assert.deepEqual(mixed.lines.map((l) => l.problem), [null, 'qty', 'unit', 'total', 'total', 'name']);

const merged = R.mergeReceipts(bal.data, tax.data);
assert.equal(new Set(merged.lines.map((l) => l.id)).size, 4);

const cl = run(S.closing);
for (const it of cl.totals(acceptAll(cl.rows)).items) {
  if (!it.expiryBatches) continue;
  validateExpiryPurchase(it, it.expiryBatches);
  assert.ok(expiryAssigned(it.expiryBatches) <= it.qty);
}
assert.equal(cl.totals(acceptAll(cl.rows)).items[0].expiryBatches[1].status, 'consumed');
assert.equal(R.readReconciliation({ version: 9 }), null);

console.log('receiptReconciliation.check ok');
