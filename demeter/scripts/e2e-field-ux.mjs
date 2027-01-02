/**
 * E2E de hallazgos de campo: fechas, unidades de lotes, navegación, teclado y uso de IA.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8081/ E2E_OUT=/tmp/out node scripts/e2e-field-ux.mjs
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm } from './accept-confirm.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || path.join(os.tmpdir(), 'e2e-field-ux'));
const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/field/synthetic-ux.json', import.meta.url), 'utf8'));
const aiFixture = JSON.parse(fs.readFileSync(new URL('../fixtures/field/synthetic-ux-ai.json', import.meta.url), 'utf8'));
const AI_HOST = 'https://llm.example.test';
const SIZES = [[320, 568, 240], [390, 844, 320]];
const TABS = ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta'];
fs.mkdirSync(OUT, { recursive: true });

const tests = [];
const test = (id, fn) => tests.push({ id, fn });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable' });

async function until(fn, message = 'Condición no cumplida') {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(message);
}

async function open(t, prepare = () => {}) {
  const state = structuredClone(fixture.state);
  prepare(state);
  const context = await browser.newContext({
    viewport: { width: t.width, height: t.height }, locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce',
  });
  t.contexts.push(context);
  await context.addInitScript(({ state, clock }) => {
    const Real = Date;
    const shift = Date.parse(clock) - Real.now();
    window.Date = class extends Real {
      constructor(...args) { super(...(args.length ? args : [Real.now() + shift])); }
      static now() { return Real.now() + shift; }
    };
    if (!localStorage.getItem('demeter_mercado_v1')) {
      if (state.settings.ai.cloud_enabled) localStorage.setItem('mercapp_ai_api_key_web', 'clave-e2e-falsa');
      localStorage.setItem('demeter_mercado_v1', JSON.stringify(state));
      localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
    }
    window.pickers = 0;
    HTMLInputElement.prototype.showPicker = function () { window.pickers++; };
    const inner = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    window.setKeyboard = (amount, offset = 0, shrinkInner = false) => {
      const v = window.visualViewport;
      const full = document.documentElement.clientHeight;
      Object.defineProperty(window, 'innerHeight', inner);
      if (!amount) { delete v.height; delete v.offsetTop; } else {
        Object.defineProperty(v, 'height', { configurable: true, get: () => full - amount });
        Object.defineProperty(v, 'offsetTop', { configurable: true, get: () => offset });
        // WebKit encoge innerHeight cuando desplaza la vista con el teclado abierto.
        if (shrinkInner) Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => full - offset });
      }
      v.dispatchEvent(new Event('resize'));
    };
  }, { state, clock: fixture.clock });
  const origin = new URL(BASE).origin;
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (t.ai && url.startsWith(AI_HOST)) {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (!url.includes(':generateContent')) return route.fulfill({ status: 200, headers, json: { models: [] } });
      const status = t.ai.shift() ?? 200;
      if (status !== 200) return route.fulfill({ status, headers, body: 'error' });
      return route.fulfill({ status, headers, json: { candidates: [{ content: { parts: [{ text: JSON.stringify(aiFixture.recipes) }] } }], usageMetadata: aiFixture.gemini.usageMetadata } });
    }
    return url.startsWith(origin) || /^(data|blob):/.test(url) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  t.page = page;
  page.setDefaultTimeout(8000);
  await acceptAppConfirm(page);
  page.on('pageerror', (e) => t.errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor({ timeout: 60000 });
  return page;
}

const btn = (scope, name, role = 'button') => scope.getByRole(role, { name, exact: typeof name === 'string' });
const dialog = (page) => page.getByRole('dialog').last();
const field = (scope, name) => scope.getByLabel(name, { exact: typeof name === 'string' });
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1')));
const item = async (page, id) => (await stored(page)).trips.flatMap((x) => x.items).find((i) => i.id === id);
const see = (scope, text) => scope.getByText(text).first().waitFor();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

async function shot(t, name) {
  if (t.width !== 390 && name !== 'teclado') return;
  if (t.width === 390 && name === 'teclado') return;
  await t.page.waitForTimeout(300);
  await t.page.screenshot({ path: path.join(OUT, `campo-ux-${name}.jpg`), type: 'jpeg', quality: 70 });
}

async function noOverflow(t, label) {
  const bad = await t.page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter((e) => e.getClientRects().length);
    const root = dialogs.at(-1) || document.body;
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('documento');
    for (const e of root.querySelectorAll('input,textarea,button,[role="button"],[role="radio"],[dir="auto"]')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || (r.left >= -1 && r.right <= innerWidth + 1)) continue;
      let p = e.parentElement;
      while (p && !/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
      if (p && p !== document.body && p !== document.documentElement && p.getBoundingClientRect().width < innerWidth - 1) continue;
      out.push((e.getAttribute('aria-label') || e.textContent || e.tagName).slice(0, 50));
    }
    return out;
  });
  assert.deepEqual(bad, [], `Desborde horizontal en ${label}`);
}

async function keyboard(t, amount, offset = 0, shrink = false) {
  await t.page.evaluate((a) => window.setKeyboard(...a), [amount, offset, shrink]);
  await t.page.waitForTimeout(500);
}

async function reachable(locator, top, bottom, label) {
  const r = await locator.evaluate((e) => {
    const b = e.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), hit: !!hit && (hit === e || e.contains(hit)) };
  });
  assert.ok(r.hit && r.top >= top - 1 && r.bottom <= bottom + 1, `${label} cubierto: ${JSON.stringify(r)} fuera de ${top}-${bottom}`);
}

async function edit(page, name) {
  await page.getByText(new RegExp(`^${name}$`, 'i')).last().click();
  await btn(dialog(page), 'Listo').waitFor();
  return dialog(page);
}
async function save(page) {
  await btn(dialog(page), 'Listo').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
}
async function wheel(d, ...labels) {
  for (const label of labels) {
    await btn(d, label).click();
    await d.page().waitForTimeout(150);
  }
}
async function expiryDetail(page, name, date) {
  await btn(page, 'Ver y gestionar vencimientos').click();
  const all = btn(dialog(page), 'Mis alimentos');
  await btn(dialog(page), 'Registrar vencimiento de una compra').waitFor();
  if (await all.isVisible()) await all.click();
  await btn(dialog(page), new RegExp(`^Ver ${name}, vencimiento ${date},`)).click();
  return dialog(page);
}
async function dateField(scope, label) {
  const input = field(scope, label);
  assert.equal(await input.getAttribute('type'), 'date', `${label} debe ser un selector de fecha`);
  return input;
}

test('fechas', async (t) => {
  const page = await open(t);
  let d = await edit(page, 'huevos');
  await btn(d, 'Vencimiento (opcional)').click();
  const input = await dateField(d, 'Fecha de vencimiento del lote 1');
  await input.scrollIntoViewIfNeeded();
  await reachable(input, 0, t.height, 'selector de fecha');
  await input.click({ position: { x: 10, y: 10 } });
  assert.equal(await page.evaluate(() => window.pickers), 1);
  await input.fill('2027-01-18');
  await see(d, '18/01/2027');
  await save(page);
  assert.equal((await item(page, 'eggs')).expiryBatches[0].date, '2027-01-18');

  d = await expiryDetail(page, 'huevos', '18/01/2027');
  await btn(d, 'Actualizar vencimientos').click();
  await (await dateField(d, 'Fecha de vencimiento del lote 1')).fill('2027-01-19');
  await btn(d, 'Guardar vencimientos').click();
  await until(async () => (await item(page, 'eggs')).expiryBatches[0].date === '2027-01-19');
  for (let i = 0; i < 4 && await d.isVisible(); i++) {
    await btn(d, 'Cerrar').first().click();
    await page.waitForTimeout(300);
  }
  await page.getByRole('dialog').waitFor({ state: 'hidden' });

  await btn(page, 'Recetas', 'tab').click();
  await btn(page, 'Recetas por porciones').click();
  d = dialog(page);
  await btn(d, 'Ver receta Huevos pericos').first().click();
  await btn(d, 'Agregar al plan').click();
  await (await dateField(d, 'Fecha')).fill('2027-01-14');
  await noOverflow(t, 'asignar comida');
  await btn(d, 'Agregar al plan').click();
  await until(async () => (await stored(page)).planning.meals[0]?.date === '2027-01-14');
  await btn(d, 'Planear mis comidas', 'radio').click();
  const plan = d.locator('input[type="date"]');
  await plan.fill('2027-01-21');
  await see(d, '21/01/2027');
  await noOverflow(t, 'plan de comidas');
});

test('lotes-contenido', async (t) => {
  const page = await open(t);
  let d = await edit(page, 'huevos');
  await btn(d, 'Vencimiento (opcional)').click();
  await see(d, 'Cantidad comprada: 2 cubetas (60 huevos)');
  const qty = field(d, 'Cantidad del lote 1, opcional, en huevos');
  assert.equal(await qty.inputValue(), '30');
  await qty.fill('15');
  await btn(d, 'Contar los lotes en cubetas', 'radio').click();
  assert.equal(await field(d, 'Cantidad del lote 1, opcional, en cubetas').inputValue(), '0,5');
  await btn(d, 'Contar los lotes en huevos', 'radio').click();
  await btn(d, 'Agregar lote').click();
  await field(d, 'Fecha de vencimiento del lote 2').fill('2027-01-22');
  await field(d, 'Cantidad del lote 2, opcional, en huevos').fill('45');
  await noOverflow(t, 'lotes');
  await d.getByText('Cantidad comprada:').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot(t, 'lotes');
  await save(page);
  assert.deepEqual((await item(page, 'eggs')).expiryBatches.map((b) => b.qty), [0.5, 1.5]);

  d = await edit(page, 'huevos criollos');
  await btn(d, 'Vencimiento (opcional)').click();
  const pack = field(d, 'Huevos por cubeta (opcional)');
  await pack.fill('1');
  await see(d, 'Escribe un número entero mayor que 1');
  await pack.fill('12');
  await btn(d, 'Agregar fecha de vencimiento').click();
  await field(d, 'Fecha de vencimiento del lote 1').fill('2027-01-30');
  await field(d, 'Cantidad del lote 1, opcional, en huevos').fill('6');
  await save(page);
  const plain = await item(page, 'plain');
  assert.deepEqual([plain.packQty, plain.packUnit, plain.expiryBatches[0].qty], [12, 'und', 0.5]);

  d = await expiryDetail(page, 'huevos', '12/01/2027');
  await see(d, 'Disponible: 15 huevos');
  await btn(d, 'Consumir una parte').click();
  await field(d, 'Cantidad consumida en huevos').fill('4');
  await btn(d, 'Guardar consumo parcial').click();
  await see(d, 'Disponible: 11 huevos');
  near((await item(page, 'eggs')).expiryBatches[0].consumedQty, 4 / 30);
  await noOverflow(t, 'detalle de vencimiento');
});

test('lotes-antiguos', async (t) => {
  const page = await open(t);
  const d = await expiryDetail(page, 'huevos rojos', '20/01/2027');
  await see(d, 'Original: 30 cubetas');
  await btn(d, 'Actualizar vencimientos').click();
  await btn(d, 'Leerlas como huevos').click();
  assert.equal(await field(d, 'Cantidad del lote 1, opcional, en huevos').inputValue(), '30');
  await btn(d, 'Guardar vencimientos').click();
  await until(async () => (await item(page, 'old_eggs')).expiryBatches[0].qty === 1);
});

test('cambio-unidad', async (t) => {
  const page = await open(t);
  let d = await edit(page, 'huevos');
  await wheel(d, 'botella');
  await see(d, /Los lotes estaban en cubetas y no se pueden convertir a botellas/);
  await btn(d, 'Listo').click();
  await see(d, 'Revisa las cantidades de los lotes antes de guardar la nueva unidad.');
  assert.equal((await item(page, 'eggs')).unit, 'cubeta');
  await noOverflow(t, 'cambio de unidad');
  await btn(d, 'Dejar los lotes sin cantidad').scrollIntoViewIfNeeded();
  await shot(t, 'cambio-unidad');
  await wheel(d, 'cubeta', 'bolsa', 'lata', 'paquete', 'unidad');
  await see(d, 'Convertimos los lotes de cubetas a unidades.');
  assert.equal(await field(d, 'Cantidad (admite decimales)').inputValue(), '60');
  await save(page);
  const eggs = await item(page, 'eggs');
  assert.deepEqual([eggs.qty, eggs.unit, eggs.expiryBatches[0].qty, eggs.amount], [60, 'und', 30, 36000]);

  d = await edit(page, 'queso');
  await wheel(d, 'lata');
  await btn(d, 'Dejar los lotes sin cantidad').click();
  await save(page);
  const cheese = await item(page, 'cheese');
  assert.deepEqual([cheese.unit, cheese.expiryBatches[0].qty ?? null], ['lata', null]);

  d = await edit(page, 'arroz');
  await wheel(d, 'gramo');
  await save(page);
  const rice = await item(page, 'rice');
  assert.deepEqual([rice.qty, rice.unit, rice.expiryBatches[0].qty], [2000, 'g', 1500]);
});

async function lastControl(page) {
  return page.evaluate(() => {
    for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 1) e.scrollTop = e.scrollHeight;
  }).then(() => page.waitForTimeout(300)).then(() => page.evaluate(() => {
    const nav = document.querySelector('[role="tablist"]');
    let last = 0;
    let clip = 0;
    for (const e of document.querySelectorAll('[dir="auto"],button,[role="button"],input,textarea')) {
      if (nav.contains(e) || e.closest('[aria-hidden="true"]')) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let floating = false;
      for (let p = e; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.position === 'fixed' || s.position === 'absolute') floating = true;
        if (/auto|scroll/.test(s.overflowY) && p.clientHeight > 150) clip = Math.max(clip, p.getBoundingClientRect().bottom);
      }
      if (!floating) last = Math.max(last, r.bottom);
    }
    return { last, clip, nav: nav.getBoundingClientRect().top };
  }));
}

test('navegacion', async (t) => {
  const page = await open(t);
  for (const name of TABS) {
    await btn(page, name, 'tab').click();
    await page.waitForTimeout(300);
    const r = await lastControl(page);
    assert.ok(r.last <= r.nav + 1 && r.clip <= r.nav + 1, `${name}: contenido bajo la navegación ${JSON.stringify(r)}`);
    if (name === 'Mercado') {
      const add = await btn(page, 'Agregar producto').boundingBox();
      assert.ok(r.clip <= add.y + 1, 'El botón flotante cubre la lista');
    }
    await noOverflow(t, name);
  }
  const idle = await open(t, (s) => { s.activeTripId = null; s.trips.shift(); });
  const r = await lastControl(idle);
  assert.ok(r.last <= r.nav + 1 && r.clip <= r.nav + 1, `Mercado sin compra: ${JSON.stringify(r)}`);
  await shot(t, 'mercado-inicio');
  const budget = field(idle, 'Presupuesto de este mercado');
  await budget.focus();
  await keyboard(t, t.kb);
  await reachable(budget, 0, t.height - t.kb, 'presupuesto');
});

test('teclado', async (t) => {
  const page = await open(t);
  const limit = t.height - t.kb;
  await btn(page, 'Agregar producto').click();
  const composer = page.getByPlaceholder('Ej: papa 8 mil');
  await composer.focus();
  await keyboard(t, t.kb);
  assert.equal(await page.getByRole('tablist').isVisible(), false);
  await reachable(composer, 0, limit, 'barra de escritura');
  assert.ok((await composer.boundingBox()).y + 48 > limit - 80, 'La barra queda pegada al teclado');
  await keyboard(t, 0);
  await btn(page, 'Cerrar barra de escritura').click();
  await btn(page, 'Mercado', 'tab').waitFor();

  const d = await edit(page, 'huevos');
  const price = field(d, 'Precio total');
  await price.focus();
  // Vista desplazada por iOS con innerHeight reducido.
  await keyboard(t, t.kb, t.kb - 40, true);
  await reachable(price, t.kb - 40, t.height - 40, 'precio con vista desplazada');
  await reachable(btn(d, 'Listo'), t.kb - 40, t.height - 40, 'Listo con vista desplazada');
  await keyboard(t, t.kb);
  await reachable(price, 0, limit, 'precio');
  await reachable(btn(d, 'Listo'), 0, limit, 'Listo');
  await shot(t, 'teclado');
  await keyboard(t, 0);
  await btn(d, 'Cerrar').click();

  await btn(page, 'Cerrar compra').click();
  const total = field(dialog(page), 'Total de la factura (opcional)');
  await total.focus();
  await keyboard(t, t.kb);
  await reachable(total, 0, limit, 'total de la factura');
  await keyboard(t, 0);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });

  await btn(page, 'Cuenta', 'tab').click();
  await btn(page, 'Ajustes').click();
  const service = field(page, 'Dirección del servicio');
  await service.focus();
  await keyboard(t, t.kb);
  await reachable(service, 0, limit, 'ajustes');
  await keyboard(t, 0);
  await btn(page, 'Cuenta', 'tab').waitFor();
});

test('uso-ia', async (t) => {
  t.ai = [503, 200, 401];
  const page = await open(t, (s) => {
    s.settings.ai = { cloud_enabled: true, provider: 'gemini', base_url: AI_HOST, api_key: '', text_model: aiFixture.gemini.model, vision_model: aiFixture.gemini.model };
  });
  const usage = () => page.evaluate(() => localStorage.getItem('demeter_ai_usage_v1'));
  await btn(page, 'Cuenta', 'tab').click();
  await btn(page, 'Ajustes').click();
  await see(page, 'Todavía no hay consultas de IA registradas.');
  await btn(page, 'Recetas', 'tab').click();
  await btn(page, 'Recetas por porciones').click();
  await btn(page, 'Generar recetas con IA').click();
  await see(page, 'Recetas sugeridas');
  await until(async () => JSON.parse(await usage() || '[]').length === 1);
  await btn(dialog(page), 'Cerrar').first().click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await btn(page, 'Recetas por porciones').click();
  await btn(page, 'Generar recetas con IA').click();
  await until(async () => JSON.parse(await usage()).length === 2);
  const raw = await usage();
  const [ok, failed] = JSON.parse(raw);
  assert.deepEqual([ok.feature, ok.provider, ok.tripId, ok.requests, ok.retries, ok.inputTokens], ['recetas', 'gemini', 'trip_ux', 2, 1, 3115]);
  assert.equal(failed.error, 'http_401');
  assert.ok(!raw.includes('clave-e2e-falsa') && !raw.includes('Eres chef'));

  await page.reload();
  await btn(page, 'Cuenta', 'tab').click();
  await btn(page, 'Ajustes').click();
  for (const text of ['3 solicitudes · 1 error · 1 reintento', 'Tokens: 3.115 de entrada y 2.470 de salida', 'Costo estimado: $4,4', 'En esta compra: 3 solicitudes', 'Por función']) {
    await see(page, text);
  }
  await noOverflow(t, 'uso de IA');
  await page.getByText('Uso de la IA en este dispositivo').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot(t, 'uso-ia');
  await btn(page, 'Borrar registro de uso').click();
  await see(page, 'Todavía no hay consultas de IA registradas.');
  assert.equal(await usage(), null);
});

const only = process.env.E2E_ONLY?.split(',');
const results = [];
for (const [width, height, kb] of SIZES) {
  for (const tc of tests) {
    if (only && !only.includes(tc.id)) continue;
    const t = { width, height, kb, contexts: [], errors: [] };
    let error = null;
    try {
      await tc.fn(t);
      assert.deepEqual(t.errors, []);
    } catch (e) {
      error = e.stack || String(e);
      await t.page?.screenshot({ path: path.join(OUT, `fallo-${tc.id}-${width}.jpg`), type: 'jpeg' }).catch(() => {});
    }
    results.push({ id: tc.id, width, status: error ? 'FAIL' : 'PASS', error });
    console.log(`${error ? 'FAIL' : 'PASS'} ${tc.id} ${width}px${error ? `\n${error}` : ''}`);
    for (const c of t.contexts) await c.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
process.exitCode = results.some((r) => r.error) ? 1 : 0;
