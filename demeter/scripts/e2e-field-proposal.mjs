/**
 * E2E de «Proponer mi mercado» basado en comidas, a 320 y 390 px.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8202/ E2E_OUT=/tmp/out node scripts/e2e-field-proposal.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || path.join(os.tmpdir(), 'e2e-field-proposal'));
const ONLY = process.env.E2E_ONLY || '';
const CHROME = process.env.E2E_CHROME || '/usr/bin/google-chrome-stable';
const AI_HOST = 'http://127.0.0.1:11434';
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', f), 'utf8'));
const empty = read('evolution/states.json').empty;
const fx = read('field/synthetic-proposal.json');
const real = read('field/real-backup-2026-12-29.json').state;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const results = [];
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

async function until(fn, message = 'Condición no cumplida', timeout = 10000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${message}${last instanceof Error ? `: ${last.message}` : ''}`);
}

async function open(t, width, { trips = [], state, ai = fx.ai.valid, cloud = false } = {}) {
  const seed = structuredClone(state || { ...empty, trips });
  seed.settings.ai = { ...empty.settings.ai, ...(cloud ? { cloud_enabled: true, provider: 'compatible', base_url: AI_HOST } : {}) };
  const context = await browser.newContext({ viewport: { width, height: 800 }, locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce' });
  t.contexts.push(context);
  const a = { context, ai, prompts: [], width };
  await context.addInitScript(({ seed, clock, cloud }) => {
    const RealDate = Date;
    if (!localStorage.getItem('__e2e')) {
      localStorage.setItem('demeter_mercado_v1', JSON.stringify(seed));
      localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
      localStorage.setItem('__e2e', String(Date.parse(clock) - RealDate.now()));
      if (cloud) localStorage.setItem('mercapp_ai_api_key_web', 'e2e-fake-key');
    }
    const fixed = () => RealDate.now() + Number(localStorage.getItem('__e2e'));
    window.Date = class extends RealDate {
      constructor(...args) { if (args.length) super(...args); else super(fixed()); }
      static now() { return fixed(); }
    };
  }, { seed, clock: fx.now, cloud });
  const origin = new URL(BASE).origin;
  await context.route('**/*', (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.url().startsWith(AI_HOST)) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      a.prompts.push(req.postData() || '');
      if (a.ai === 'down') return route.fulfill({ status: 503, headers: cors, body: '' });
      const content = typeof a.ai === 'string' ? a.ai : JSON.stringify(a.ai);
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ message: { content }, choices: [{ message: { content } }] }) });
    }
    return req.url().startsWith(origin) || /^(data|blob):/.test(req.url()) ? route.continue() : route.abort();
  });
  a.page = await context.newPage();
  a.page.setDefaultTimeout(10000);
  a.page.on('pageerror', (e) => t.errors.push(e.message));
  t.current = a;
  await a.page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(a);
  return a;
}

const ready = async (a) => { await a.page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor({ timeout: 90000 }); await a.page.waitForTimeout(300); };
const ctl = (a, name, role = 'button') => a.page.getByRole(role, { name, exact: typeof name === 'string' });
const click = (a, name, role) => ctl(a, name, role).click();
const field = (a, name) => a.page.getByLabel(name, { exact: true });
const text = async (a) => norm(await a.page.getByRole('dialog').last().innerText());
async function see(a, expected) {
  let actual = '';
  try {
    await until(async () => { actual = await text(a); return expected instanceof RegExp ? expected.test(actual) : actual.includes(expected); });
  } catch { throw new Error(`No se encontró ${expected}. Visible: ${actual.slice(0, 1500)}`); }
}
const absent = async (a, s) => assert.ok(!(await text(a)).includes(s), `Texto inesperado: ${s}`);
const stored = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1')));
const proposal = async (a) => (await stored(a)).planning?.proposal;
const cart = async (a) => { const s = await stored(a); return s.trips.find((x) => x.id === s.activeTripId)?.items || []; };
const done = (a) => a.page.getByRole('heading', { name: 'Tu mercado propuesto', exact: true }).waitFor({ timeout: 20000 });

async function shot(a, name, target) {
  if (target) await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await a.page.waitForTimeout(250);
  await a.page.screenshot({ path: path.join(OUT, `campo-proposal-${name}.jpg`), type: 'jpeg', quality: 75 });
}

async function audit(a, label) {
  await a.page.waitForTimeout(150);
  const problems = await a.page.evaluate(() => {
    const W = window.innerWidth;
    const root = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].at(-1) || document.body;
    const out = [];
    if (document.documentElement.scrollWidth > W + 1) out.push('desborde del documento');
    for (const el of root.querySelectorAll('button,[role="button"],[role="radio"],[role="checkbox"],input,textarea,[dir="auto"]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest('[aria-hidden="true"]')) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60);
      if (r.left < -1 || r.right > W + 1) out.push(`fuera del ancho: ${name}`);
      if (el.matches('button,[role="button"],[role="radio"],[role="checkbox"],input,textarea')) {
        if (!name && !el.getAttribute('aria-labelledby')) out.push(`sin nombre: ${el.outerHTML.slice(0, 80)}`);
        if (r.height < 43.5 || r.width < 43.5) out.push(`control pequeño ${Math.round(r.width)}x${Math.round(r.height)}: ${name}`);
      }
    }
    return [...new Set(out)];
  });
  assert.deepEqual(problems, [], `${a.width}px ${label}`);
}

async function wizard(a, o = {}) {
  await click(a, 'Proponer mi mercado');
  await click(a, o.people || 'Dos personas', 'radio');
  await click(a, 'Siguiente');
  if (o.customDays) {
    await click(a, 'Personalizado', 'radio');
    await field(a, 'Número de días').fill(String(o.customDays));
  } else await click(a, o.days || 'Una semana', 'radio');
  for (const s of o.toggle || []) await click(a, s, 'checkbox');
  if (o.onSlots) await o.onSlots();
  await click(a, 'Siguiente');
  if (o.diet) await click(a, o.diet, 'radio');
  await click(a, 'Siguiente');
  if (o.allergy) {
    await click(a, 'Alergias declaradas', 'checkbox');
    await field(a, 'Alergias declaradas: escribe los alimentos').fill(o.allergy);
  } else await click(a, 'Ninguno', 'radio');
  await click(a, 'Siguiente');
  if (o.mode) await click(a, o.mode, 'radio');
  if (o.variety) await click(a, `Variedad: ${o.variety}`, 'radio');
  if (o.onLast) await o.onLast();
  if (o.budget) await field(a, 'Presupuesto total en pesos (opcional)').fill(String(o.budget));
  await click(a, 'Crear propuesta');
}

function justified(p, days) {
  assert.ok(p.items.length > 0);
  for (const slot of p.plan.slots) assert.equal(p.plan.meals.filter((m) => m.slot === slot).reduce((s, m) => s + m.times, 0), days);
  for (const i of p.items) assert.ok(i.usage?.uses.length && i.usage.uses.every((u) => u.meal && u.times > 0), `${i.name} sin justificación`);
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

for (const width of [320, 390]) {
  const main = width === 390;
  test(`Flujo completo, edición y carrito (${width}px)`, async (t) => {
    const trips = structuredClone(fx.fullHistory);
    trips[0].items.find((i) => i.name === 'Lentejas').expiryBatches = [{ id: 'l1', date: '2027-01-20', status: 'available' }];
    const ai = { meals: [...fx.ai.valid.meals, { slot: 'adicional', id: 'm-papaya-limon' }] };
    const a = await open(t, width, { trips, ai });
    await wizard(a, {
      customDays: 15, toggle: ['Adicional'],
      onSlots: async () => {
        await audit(a, 'comidas');
        if (main) await shot(a, 'comidas', a.page.getByRole('heading', { name: '¿Qué comidas cubrimos?' }));
      },
      onLast: async () => {
        await click(a, 'Tengo Sal en casa', 'checkbox');
        await field(a, 'Alimento en casa').fill('arroz');
        await field(a, 'Cantidad (opcional)').fill('0,5');
        await click(a, 'Agregar a mi despensa');
        await click(a, /^Lentejas, 500 g, Vence el/, 'checkbox');
        await audit(a, 'despensa');
        if (!main) await shot(a, 'despensa-320', a.page.getByRole('heading', { name: 'Variedad de comidas' }));
      },
      budget: 5000000,
    });
    await done(a);
    await see(a, 'Total estimado');
    await see(a, 'Dentro del presupuesto de $5.000.000');
    await see(a, 'Ya lo tienes en casa: Sal');
    await see(a, 'Perecederos para reponer cada semana');
    await see(a, /Precio de tu historial: \$/);
    await see(a, /Compra del 20 de dic/);
    await audit(a, 'resultado');
    let p = await proposal(a);
    justified(p, 15);
    assert.equal(p.source, 'ai');
    assert.equal(p.items.find((i) => i.name === 'Arroz').usage.stock, 500);
    assert.ok(!a.prompts[0].includes('5000000'));
    if (main) await shot(a, 'resumen');

    // Variedad y cambio de comida.
    await click(a, 'Variedad: Mucha', 'radio');
    await until(async () => (await proposal(a)).plan.variety === 'alta');
    const planned = (await proposal(a)).plan;
    const lunches = planned.meals.filter((m) => m.slot === 'almuerzo');
    assert.ok(lunches.length >= 6);
    assert.ok(lunches.every((m) => m.times <= Math.max(2, Math.ceil(15 / 7))));
    await click(a, 'Ver comidas');
    await see(a, lunches[0].title);
    await audit(a, 'comidas propuestas');
    if (main) await shot(a, 'plan', ctl(a, 'Ocultar comidas'));
    const first = (await proposal(a)).plan.meals[0].title;
    await click(a, `Cambiar comida: ${first}`);
    const option = ctl(a, /^Usar (?!.*presupuesto)/).first();
    const chosen = (await option.getAttribute('aria-label')).replace(/^Usar /, '');
    await option.click();
    await until(async () => (await proposal(a)).plan.meals[0].title === chosen);
    await click(a, 'Ocultar comidas');

    // Presentación, cantidad e ingrediente.
    p = await proposal(a);
    const rice = p.items.find((i) => i.name === 'Arroz');
    await click(a, 'Ver uso y cambios de Arroz');
    await see(a, 'Para qué es');
    await audit(a, 'editor');
    if (main) await shot(a, 'edicion', ctl(a, 'Aumentar cantidad de Arroz'));
    const target = rice.usage.size === 5000 ? 'Bolsa de 2,5 kg' : 'Bolsa de 5 kg';
    await click(a, `${target} para Arroz`, 'radio');
    await until(async () => (await proposal(a)).items.find((i) => i.name === 'Arroz').usage.size !== rice.usage.size);
    const before = (await proposal(a)).items.find((i) => i.name === 'Arroz').qty;
    await click(a, 'Aumentar cantidad de Arroz');
    await until(async () => (await proposal(a)).items.find((i) => i.name === 'Arroz').qty === before + 1);
    await see(a, 'Ajustado por ti');
    await click(a, 'Ver uso y cambios de Tomate');
    await click(a, 'Cambiar Tomate por Repollo');
    await until(async () => !(await proposal(a)).items.some((i) => i.name === 'Tomate'));
    await see(a, 'En lugar de Tomate');

    // Persistencia.
    await click(a, 'Listo');
    await a.page.reload({ waitUntil: 'domcontentloaded' });
    await ready(a);
    await click(a, 'Proponer mi mercado');
    await click(a, 'Ver recomendaciones guardadas');
    await done(a);
    await see(a, 'En lugar de Tomate');

    // Solo la primera semana de perecederos.
    p = await proposal(a);
    const fresh = p.items.find((i) => i.usage.perishable && i.qty >= 2);
    assert.ok(fresh);
    await click(a, 'Llevar solo la primera semana de perecederos', 'checkbox');
    await click(a, 'Seleccionar Arroz', 'checkbox');
    await click(a, `Seleccionar ${fresh.name}`, 'checkbox');
    await click(a, 'Agregar 2 al carrito');
    const items = await until(async () => { const c = await cart(a); return c.length === 2 && c; });
    assert.ok(items.every((i) => i.amount === null && i.estimatedAmount > 0));
    const inCart = items.find((i) => i.name === 'Arroz');
    assert.equal(inCart.qty, before + 1);
    assert.ok(inCart.packQty > 0);
    assert.ok(items.find((i) => i.name === fresh.name).qty < fresh.qty);
  });

  test(`Presupuesto insuficiente y sustitución (${width}px)`, async (t) => {
    const a = await open(t, width, { trips: fx.fullHistory, ai: 'down' });
    await wizard(a, { people: 'Tres personas', days: 'Un mes', budget: 400000 });
    await click(a, 'Usar recomendaciones locales');
    await done(a);
    await see(a, /Supera el presupuesto por \$/);
    await see(a, 'Cambios para gastar menos');
    await audit(a, 'sustituciones');
    justified(await proposal(a), 30);
    if (!main) await shot(a, 'sustituciones-320', a.page.getByRole('heading', { name: 'Cambios para gastar menos' }));
    const total = async () => Number((await text(a)).match(/Total estimado \$([\d.]+)/)[1].replace(/\./g, ''));
    const before = await total();
    await ctl(a, /^Aplicar cambio:/).first().click();
    await until(async () => (await total()) < before);
  });
}

test('Sin historial, vegetariano con alergia y respuesta inválida', async (t) => {
  const a = await open(t, 320, { ai: fx.ai.incomplete });
  await wizard(a, { people: 'Una persona', diet: 'Vegetariana', allergy: 'Maní, Huevo', budget: 100000, toggle: ['Cena'] });
  await see(a, 'No pudimos validar la propuesta.');
  assert.ok(!(await proposal(a)));
  a.ai = 'no es json';
  await click(a, 'Reintentar');
  await until(() => a.prompts.length === 2);
  await see(a, 'No pudimos validar la propuesta.');
  await click(a, 'Usar recomendaciones locales');
  await done(a);
  await see(a, /Subtotal conocido · \d+ productos pendientes de cotizar/);
  await see(a, 'todavía no sabemos si esta lista cabe en tu presupuesto');
  await absent(a, 'Dentro del presupuesto');
  await absent(a, 'Total estimado');
  const p = await proposal(a);
  justified(p, 7);
  assert.ok(p.items.every((i) => i.usage.estimated));
  assert.deepEqual(p.plan.slots, ['desayuno', 'almuerzo']);
  assert.ok(p.items.every((i) => !/huevo|maní|pollo|carne|atún|tilapia|salmón|sardina/i.test(i.name)));
  const item = p.items[0].name;
  await click(a, `Ver uso y cambios de ${item}`);
  await see(a, 'Cantidad estimada');
  await field(a, `Otro ingrediente en lugar de ${item}`).fill('Chorizo');
  await click(a, 'Usar este');
  await see(a, 'Chorizo no es compatible');
  await audit(a, 'sin historial');
  await click(a, `Agregar ${item} al carrito`);
  const [line] = await until(async () => { const c = await cart(a); return c.length && c; });
  assert.equal(line.amount, null);
  assert.equal(line.estimatedAmount ?? null, null);
});

test('Mercado habitual sin historial suficiente', async (t) => {
  const a = await open(t, 390, { ai: 'down' });
  await wizard(a, { mode: 'Mercado habitual' });
  await done(a);
  await see(a, 'Todavía no hay compras suficientes para un mercado habitual');
  await see(a, 'Cantidad estimada');
  const p = await proposal(a);
  assert.equal(p.plan.mode, 'habitual');
  justified(p, 7);
});

test('Historial parcial y sin conexión', async (t) => {
  const a = await open(t, 390, { trips: fx.partialHistory, cloud: true });
  await wizard(a, { budget: 900000 });
  await done(a);
  await see(a, 'Subtotal conocido');
  await see(a, 'Precio de hace más de 3 meses');
  await click(a, 'Ver uso y cambios de Pechuga de pollo');
  await click(a, /^Por .* para Pechuga de pollo$/, 'radio');
  await see(a, 'Calculado desde otra presentación');
  await see(a, 'Rango en tu historial');
  await absent(a, 'Dentro del presupuesto');
  const saved = await proposal(a);
  await click(a, 'Ver perfil guardado');
  await a.context.setOffline(true);
  const calls = a.prompts.length;
  await click(a, 'Crear propuesta');
  await see(a, 'No hay conexión');
  assert.equal(a.prompts.length, calls);
  assert.deepEqual(await proposal(a), saved);
  await click(a, 'Usar recomendaciones locales');
  await done(a);
  await see(a, 'Recomendaciones locales');
});

test('Propuesta anterior del respaldo real', async (t) => {
  const a = await open(t, 390, { state: real, ai: 'down' });
  await click(a, 'Proponer mi mercado');
  await click(a, 'Ver recomendaciones guardadas');
  await done(a);
  await see(a, 'Esta propuesta es de una versión anterior');
  assert.equal(await ctl(a, /^Seleccionar /, 'checkbox').count(), real.planning.proposal.items.length);
  await audit(a, 'anterior');
  await click(a, 'Crear propuesta con comidas');
  await click(a, 'Usar recomendaciones locales');
  await done(a);
  justified(await proposal(a), 30);
  await audit(a, 'real');
});

for (const { name, fn } of tests) {
  if (!name.includes(ONLY)) continue;
  const t = { contexts: [], errors: [] };
  try {
    await fn(t);
    assert.deepEqual(t.errors, []);
    results.push({ name, status: 'PASS' });
    console.log(`PASS ${name}`);
  } catch (e) {
    results.push({ name, status: 'FAIL', error: e.message });
    console.log(`FAIL ${name}\n${e.stack}`);
    await t.current?.page.screenshot({ path: path.join(OUT, `fail-${results.length}.jpg`), type: 'jpeg' }).catch(() => {});
  }
  for (const c of t.contexts) await c.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
process.exit(results.some((r) => r.status === 'FAIL') ? 1 : 0);
