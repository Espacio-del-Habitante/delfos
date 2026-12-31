/**
 * E2E de la conciliación de facturas a 320 y 390 px.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8081/ E2E_OUT=/tmp/e2e-recon node scripts/e2e-field-recon.mjs
 * E2E_SHOTS=<dir> guarda además las capturas campo-recon-*.jpg. La IA es simulada.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm } from './accept-confirm.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || path.join(os.tmpdir(), 'e2e-field-recon'));
const SHOTS = process.env.E2E_SHOTS;
const AI = 'http://127.0.0.1:11434';
const PHOTO = path.join(ROOT, 'fixtures/evolution/coffee-a.png');
const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', f), 'utf8'));
const empty = load('evolution/states.json').empty;
const S = load('field/synthetic-recon.json');
const real = (f) => {
  const d = load(`field/${f}.json`);
  return { cart: d.cart, receipt: { store: d.store, total: d.receiptTotal, taxes: d.taxes, lines: d.receiptLines.map(({ cartName, ...l }) => l) } };
};
const D1 = real('real-d1');
const MM = real('real-mercamio');
fs.mkdirSync(OUT, { recursive: true });
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let browser;
const results = [];

async function open(width, cart, opts = {}) {
  const now = new Date().toISOString();
  const state = structuredClone(empty);
  if (opts.cloud) state.settings.ai = { ...state.settings.ai, cloud_enabled: true, provider: 'compatible', base_url: AI };
  state.activeTripId = 'trip_e2e';
  state.trips = [{ id: 'trip_e2e', createdAt: now, closedAt: null, storeName: 'MercApp', budget: 800000, status: 'open', receipt: null, sync: null, items: cart.map((i) => ({ createdAt: now, ...i })) }];
  const context = await browser.newContext({ viewport: { width, height: width < 360 ? 640 : 844 }, locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce' });
  await context.addInitScript(({ state, cloud }) => {
    if (localStorage.getItem('__e2e')) return;
    localStorage.setItem('__e2e', '1');
    localStorage.setItem('demeter_mercado_v1', JSON.stringify(state));
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
    if (cloud) localStorage.setItem('mercapp_ai_api_key_web', 'e2e-fake-key');
  }, { state, cloud: !!opts.cloud });
  const a = { context, width, reply: opts.reply ?? {}, requests: 0, errors: [] };
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (url.startsWith(AI)) {
      if (a.reply === 'down') return route.abort('connectionrefused');
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (req.method() === 'POST') a.requests++;
      const content = JSON.stringify(a.reply);
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ models: [], message: { content }, choices: [{ message: { content } }] }) });
    }
    if (url.startsWith(new URL(BASE).origin) || /^(data|blob):/.test(url)) return route.continue();
    return route.abort();
  });
  const page = (a.page = await context.newPage());
  page.setDefaultTimeout(10000);
  await acceptAppConfirm(page);
  page.on('pageerror', (e) => a.errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor({ timeout: 120000 });
  a.btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).last();
  a.click = (name) => a.btn(name).click();
  a.see = (text) => page.getByText(text).last().waitFor();
  a.field = (name) => page.getByRole('textbox', { name, exact: true }).last();
  a.stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1')));
  a.trip = async () => (await a.stored()).trips.find((t) => t.id === 'trip_e2e');
  a.photo = async (label) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), a.click(label)]);
    await chooser.setFiles(PHOTO);
  };
  a.shot = async (name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `${width}-${name}.jpg`), type: 'jpeg', quality: 70 });
    if (SHOTS && KEEP[name] === width) await page.screenshot({ path: path.join(SHOTS, `campo-recon-${name}.jpg`), type: 'jpeg', quality: 80 });
  };
  await a.click('Cerrar compra');
  await a.see('Cerrar la compra');
  return a;
}
const KEEP = { cierre: 390, tutorial: 320, revision: 390, diferencias: 390, confirmacion: 320, historial: 390 };

/** Ningún control ni texto de la vista activa se sale del ancho, y todos los controles tienen nombre. */
async function audit(a, where) {
  const issues = await a.page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')];
    const root = dialogs.at(-1) || document.body;
    const out = [];
    for (const el of root.querySelectorAll('[role="button"], [role="radio"], [role="checkbox"], input, [dir="auto"]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60);
      if (r.left < -1 || r.right > innerWidth + 1) out.push(`desborde: ${label}`);
      if (el.matches('[role="button"], [role="radio"], [role="checkbox"]') && !label) out.push('control sin nombre');
    }
    return out;
  });
  assert.deepEqual(issues, [], `${where} a ${a.width}px`);
}

async function closedTrip(a) {
  for (let i = 0; i < 50; i++) {
    const t = await a.trip();
    if (t.status === 'closed') return t;
    await a.page.waitForTimeout(100);
  }
  throw new Error('La compra no se cerró');
}

const cases = {
  async 'flujo completo D1'(w, ctx) {
    const a = (ctx.a = await open(w, D1.cart, { reply: { readable: false, lines: [] } }));
    await a.see('2 productos para revisar');
    await a.see('tiene una cantidad poco común');
    await a.see('no tiene precio');
    await a.btn('Comparar con la factura').scrollIntoViewIfNeeded();
    await audit(a, 'cierre');
    await a.shot('cierre');
    await a.click('Comparar con la factura');
    await a.see('Cómo tomar la foto');
    await a.btn('Tomar foto').waitFor();
    await audit(a, 'tutorial');
    await a.shot('tutorial');

    await a.photo('Tomar foto');
    await a.see('No se alcanza a leer la factura');
    a.reply = structuredClone(D1.receipt);
    a.reply.lines[1].qty = 2; // lectura equivocada que el usuario corrige
    a.reply.lines[1].unitPrice = null;
    await a.photo('Elegir de la galería');
    await a.see('Revisa lo que leímos');
    await a.see('Las líneas leídas cuadran con el total.');
    await audit(a, 'revision');
    await a.shot('revision');
    await a.click(/^Editar Bocadillo/);
    await a.field('Cantidad').fill('1');
    await audit(a, 'editar línea');
    await a.click('Guardar');
    await a.click('Comparar con mi carrito');

    await a.see('Antes y después');
    await a.see('Sobran $74.940');
    await audit(a, 'diferencias');
    await a.shot('diferencias');
    await a.click('Aceptar: bocadillo leno');
    await a.see('Cambio aceptado');
    await a.click('Deshacer: bocadillo leno');
    await a.click('Aceptar: leche entera latti');
    await a.see('Faltan $10.500');
    await a.click('Deshacer: leche entera latti');
    await a.see('Sobran $74.940');
    await a.click('Aceptar 3 cambios confiables');
    await a.see('¿Aceptar 3 cambios en productos que coinciden con seguridad?');
    await a.click(/^Aceptar: Aceptar 3/);
    await a.see('Faltan $2.900');
    await a.click('Rechazar: Trident');
    await a.see('Se deja como estaba');
    await a.click('Deshacer: Trident');
    await a.click('Editar: Trident');
    await a.field('Total de la línea').fill('2000');
    await a.click('Guardar');
    await a.see('Faltan $900');
    await a.click('Deshacer: Trident');
    await a.click('Agregar: Trident');
    await a.see('Cuadrado');
    await a.page.getByRole('radio', { name: 'Coinciden (2)' }).click();
    await a.see('En la factura: Granola chunk');
    assert.equal((await a.trip()).items.length, 5, 'nada se guarda antes de confirmar');

    await a.click('Continuar');
    await a.see('4 correcciones confirmadas');
    await a.page.getByRole('checkbox', { name: 'Conservar la factura original' }).click();
    await audit(a, 'confirmación');
    await a.page.getByText('Confirma el cierre').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await a.shot('confirmacion');
    await a.btn('Confirmar y guardar compra').dblclick();
    const t = await closedTrip(a);
    assert.equal(t.items.length, 6);
    assert.equal(t.receipt.ticketTotal, 90800);
    assert.equal(t.receipt.reconciliation.unreconciled, 0);
    assert.equal(t.receipt.reconciliation.corrections.length, 4);
    assert.ok(t.receipt.photoDataUrl.startsWith('data:image/jpeg'));
    assert.equal(t.items.find((i) => /leche/.test(i.name)).unitPrice, 3150);
    assert.equal((await a.stored()).trips.filter((x) => x.status === 'open').length, 1);

    await a.page.reload();
    await a.page.getByRole('tab', { name: 'Historial', exact: true }).click();
    await a.click(/Ver compras de D1/);
    await a.see('Comparación con la factura');
    await a.page.getByText('Comparación con la factura').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await audit(a, 'historial');
    await a.shot('historial');
    await a.click('Factura original');
    await a.page.getByLabel('Foto de la factura original').waitFor();
  },

  async 'Mercamío: agrupación, varias diferencias y posible coincidencia'(w, ctx) {
    // «osorio» ya es un alias confirmado; otra grafía conserva el caso de posible coincidencia.
    const cart = MM.cart.map((i) => (i.name === 'galletas osorio' ? { ...i, name: 'galletas osoria' } : i));
    const a = (ctx.a = await open(w, cart, { reply: MM.receipt }));
    await a.click('Comparar con la factura');
    await a.photo('Elegir de la galería');
    await a.see('IVA · Impuesto');
    await a.click('Comparar con mi carrito');
    await a.see('Faltan $621');
    await a.see('En la factura, falta en tu carrito');
    const sugar = a.page.getByTestId('recon-row').filter({ hasText: 'azucar' });
    await sugar.getByText('Precio distinto').waitFor();
    await sugar.getByText('Presentación o peso distinto').waitFor();
    await a.page.getByRole('button', { name: '2 líneas iguales en la factura' }).click();
    await a.click('No es el mismo: palitos con queso mini');
    await a.see('En tu carrito, no está en la factura');
    await audit(a, 'mercamío');
    await a.click(/^Aceptar \d+ cambios confiables/);
    await a.click(/^Aceptar: Aceptar/);
    await a.btn('Sí, es el mismo: galletas osoria').waitFor();
    await a.btn('Agregar: Acemas Kuty 300 g 8 unidades').waitFor();
    await a.click('Continuar');
    await a.see('sin decidir');
    await a.click('Confirmar y guardar compra');
    const t = await closedTrip(a);
    assert.equal(t.receipt.photoDataUrl, null);
    assert.equal(t.receipt.reconciliation.original, undefined);
    assert.ok(t.receipt.reconciliation.pending > 0);
  },

  async 'total cuadrado, ilegibles e impuestos'(w, ctx) {
    const a = (ctx.a = await open(w, S.balanced.cart, { reply: S.balanced.receipt }));
    await a.click('Comparar con la factura');
    await a.photo('Tomar foto');
    await a.click('Comparar con mi carrito');
    await a.see('El total cuadra, pero hay 2 diferencias');
    await a.click('Atrás');
    a.reply = { total: S.unreadable.receipt.total + 20000 + 1000, lines: S.unreadable.receipt.lines, taxes: [{ name: 'Impoconsumo', amount: 1000, included: false }] };
    await a.photo('Elegir de la galería');
    await a.see('6 líneas leídas');
    await a.see('Impuestos, descuentos y ajustes');
    await audit(a, 'conceptos');
    await a.click('Comparar con mi carrito');
    await a.see('Línea que no se entiende');
    await audit(a, 'ilegibles');
    await a.click('Editar: ??');
    await a.field('Producto').fill('Galletas');
    await a.click('Guardar');
    await a.see('Cambio editado');
    await a.click('Ignorar: MANTEQ');
  },

  async 'sin proveedor: cierre manual'(w, ctx) {
    const a = (ctx.a = await open(w, D1.cart, { reply: 'down' }));
    await a.click('Comparar con la factura');
    await a.see('La lectura de facturas no está disponible');
    await audit(a, 'sin proveedor');
    await a.click('Terminar manualmente');
    await a.click('Cerrar y guardar la compra');
    const t = await closedTrip(a);
    assert.equal(t.items.length, 5);
    assert.equal(t.receipt.reconciliation, undefined);
  },

  async 'sin conexión: cierre manual'(w, ctx) {
    const a = (ctx.a = await open(w, D1.cart, { cloud: true, reply: D1.receipt }));
    await a.context.setOffline(true);
    await a.click('Comparar con la factura');
    await a.see('Estás sin conexión');
    assert.equal(a.requests, 0);
    await a.click('Terminar manualmente');
    await a.click('Cerrar y guardar la compra');
    await closedTrip(a);
  },

  async 'fallo al guardar conserva el carrito'(w, ctx) {
    const a = (ctx.a = await open(w, D1.cart, { reply: D1.receipt }));
    await a.click('Comparar con la factura');
    await a.photo('Tomar foto');
    await a.click('Comparar con mi carrito');
    await a.click('Agregar: Trident');
    await a.click('Continuar');
    await a.page.evaluate(() => {
      window.__set = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    });
    await a.click('Confirmar y guardar compra');
    await a.page.getByRole('alert').last().waitFor();
    assert.equal((await a.trip()).items.length, 5);
    await a.page.evaluate(() => { Storage.prototype.setItem = window.__set; });
    await a.click('Confirmar y guardar compra');
    assert.equal((await closedTrip(a)).items.length, 6);
  },
};

browser = await chromium.launch({ executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable' });
try {
  for (const w of [390, 320]) {
    for (const [name, fn] of Object.entries(cases)) {
      if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) continue;
      const ctx = {};
      try {
        await fn(w, ctx);
        assert.deepEqual(ctx.a.errors, []);
        results.push({ name, width: w, status: 'PASS' });
        console.log(`PASS ${w} ${name}`);
      } catch (e) {
        results.push({ name, width: w, status: 'FAIL', error: e.message });
        console.log(`FAIL ${w} ${name}\n${e.message}`);
        await ctx.a?.page.screenshot({ path: path.join(OUT, `fail-${w}.jpg`), type: 'jpeg' }).catch(() => {});
        if (ctx.a) console.log((await ctx.a.page.locator('body').innerText().catch(() => '')).slice(-1500));
      }
      await ctx.a?.context.close();
    }
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
process.exitCode = results.some((r) => r.status !== 'PASS') ? 1 : 0;
