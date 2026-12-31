import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initStore, getPlanning, getState, getActiveTrip, restoreFromBackupObject, exportBackupObject } from './store.ts';
import {
  addMarketProposalToCart, editMarketProposal, editMarketProposalQuantity, generateMarketProposal,
  marketProposalContext, savedProposalOptions,
} from './marketProposal.ts';
import { budgetSubstitutions, mealAlternatives, presentationsFor, proposalTotals } from '../domain/marketProposal.ts';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/field/${f}`, import.meta.url), 'utf8'));
const real = load('real-backup-2026-12-29.json');
const fx = load('synthetic-proposal.json');
await initStore();

// Respaldo real con propuesta del formato anterior.
await restoreFromBackupObject(real);
const history = JSON.stringify(getState().trips.filter((t) => t.status === 'closed'));
const legacy = getPlanning().proposal;
assert.equal(legacy.items.length, 29);
assert.equal(legacy.plan, undefined);
await editMarketProposalQuantity(legacy.items[0].id, 5, legacy.createdAt);
assert.equal((await addMarketProposalToCart([{ id: legacy.items[0].id, qty: 5 }], legacy.createdAt)).added, 1);
const profile = getPlanning().profile;
assert.deepEqual(await generateMarketProposal(profile, { localOnly: true, plan: { slots: ['almuerzo', 'cena'], variety: 'alta', pantry: [{ name: 'Sal', qty: null }] } }), { ok: true });
assert.deepEqual(savedProposalOptions(), { slots: ['almuerzo', 'cena'], variety: 'alta', mode: 'planificado', pantry: [{ name: 'Sal', qty: null }] });
assert.equal(JSON.stringify(getState().trips.filter((t) => t.status === 'closed')), history, 'no reescribe compras');
const backup = exportBackupObject();
const before = JSON.stringify(getPlanning());
await restoreFromBackupObject(JSON.parse(JSON.stringify(backup)));
assert.equal(JSON.stringify(getPlanning()), before);

// Ediciones con historial completo reciente.
const recent = new Date(Date.now() - 86400000).toISOString();
const state = structuredClone(real);
state.state.trips = fx.fullHistory.map((t) => ({ ...t, createdAt: recent, closedAt: recent }));
state.state.activeTripId = null;
state.state.products = {};
await restoreFromBackupObject(state);
const p = { ...profile, people: 2, days: 15, budget: 50000, restrictions: 'declared', allergies: ['Maní'] };
assert.equal((await generateMarketProposal(p, { localOnly: true })).ok, true);
const cur = () => getPlanning().proposal;
const at = cur().createdAt;
const ctx = marketProposalContext();

const rice = cur().items.find((i) => i.name === 'Arroz');
const option = presentationsFor('Arroz', ctx.book).find((o) => o.size !== rice.usage.size);
await editMarketProposal({ kind: 'presentation', id: rice.id, option }, at);
assert.equal(cur().items.find((i) => i.id === rice.id).usage.size, option.size);
await assert.rejects(editMarketProposal({ kind: 'ingredient', id: rice.id, to: 'Maní' }, at), /conflict/);
await editMarketProposal({ kind: 'ingredient', id: rice.id, to: 'Quinua' }, at);
assert.ok(cur().items.some((i) => i.name === 'Quinua'));

const alt = mealAlternatives(cur(), p, 0, ctx)[0];
await editMarketProposal({ kind: 'meal', index: 0, mealId: alt.id }, at);
assert.equal(cur().plan.meals[0].id, alt.id);
await editMarketProposal({ kind: 'variety', variety: 'baja' }, at);
assert.equal(cur().plan.variety, 'baja');

const [sub] = budgetSubstitutions(cur(), p, ctx.book);
const total = proposalTotals(cur().items, ctx.book).known;
await editMarketProposal({ kind: 'substitution', substitution: sub }, at);
assert.equal(proposalTotals(cur().items, ctx.book).known, total - sub.saving);
await assert.rejects(editMarketProposal({ kind: 'variety', variety: 'alta' }, 'otra'));

await addMarketProposalToCart(cur().items.map((i) => ({ id: i.id, qty: i.qty })), at);
const cart = getActiveTrip().items;
assert.equal(cart.length, cur().items.length);
assert.ok(cart.every((i) => i.amount === null && i.estimatedAmount > 0));
assert.ok(cart.some((i) => i.category === 'despensa'));
console.log('proposalScenario service ok');
