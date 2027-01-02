/**
 * E2E del registro de productos tras la prueba de campo.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8081/ E2E_OUT=/tmp/out node scripts/e2e-field-entry.mjs
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm } from './accept-confirm.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || path.join(os.tmpdir(), 'e2e-field-entry'));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable' });
const results = [];

async function until(fn, msg) {
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(msg);
}

async function open(width) {
  const context = await browser.newContext({ viewport: { width, height: width < 360 ? 640 : 844 }, locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed'));
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.goto(BASE);
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1') || '{}'));
  const trip = async () => { const s = await state(); return (s.trips || []).find((t) => t.id === s.activeTripId); };
  const items = async () => (await trip())?.items || [];
  const input = page.getByPlaceholder('Ej: papa 8 mil');
  const say = async (text) => {
    if (!(await input.isVisible())) await page.getByRole('button', { name: 'Agregar producto' }).click();
    await input.fill(text);
    await input.press('Enter');
    await page.waitForTimeout(250);
  };
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, `${name}-${width}.jpg`), type: 'jpeg', quality: 80 }); };
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'desborde horizontal');
  await page.getByLabel('Presupuesto de este mercado').fill('600000');
  await page.getByLabel('Supermercado (opcional)').fill('D1 La Flora');
  await page.getByRole('button', { name: '¡Empezar!' }).click();
  await page.getByText('Vas llevando').waitFor();
  return { context, page, state, trip, items, input, say, shot, fits };
}

async function test(id, width, fn) {
  let a;
  try {
    a = await open(width);
    await fn(a);
    await a.fits();
    results.push({ id, width, status: 'PASS' });
    console.log(`PASS ${id} @${width}`);
  } catch (e) {
    results.push({ id, width, status: 'FAIL', error: String(e.message).slice(0, 600) });
    console.log(`FAIL ${id} @${width}: ${e.message}`);
    if (a) await a.shot(`fail-${id}`).catch(() => {});
  } finally {
    await a?.context.close();
  }
}

for (const width of [320, 390]) {
  await test('registro-natural', width, async (a) => {
    assert.equal((await a.trip()).storeName, 'D1 La Flora');
    await a.say('Una bolsa de arroz por 5000 g, llevo 2');
    await a.say('Cada una a 20700');
    await until(async () => (await a.items())[0]?.amount === 41400, 'precio pendiente no aplicado');
    await a.say('16 leches a 3150 cada una');
    await a.say('2 cubetas de huevos de 30 unidades a 10500 cada una');
    await a.say('750 gramos de carne molida por 24 mil en total');
    await a.say('café sello rojo por veintiún mil cero cincuenta y tres vence el 15 de marzo');
    await until(async () => (await a.items()).length === 5, 'faltan productos');
    const it = await a.items();
    assert.deepEqual(it.map((i) => i.amount), [41400, 50400, 21000, 24000, 21053]);
    assert.match(it[4].expiryBatches[0].date, /-03-15$/);
    assert.deepEqual((await a.state()).products, {});
    assert.match(await a.page.getByTestId('dock-total').innerText(), /157\.853/);
    await a.shot('composer');
    await a.page.getByRole('button', { name: 'Cerrar barra de escritura' }).click();
    assert.match(await a.page.getByTestId('dock-total').innerText(), /157\.853/);
    await a.page.getByText(/#1 ·/).scrollIntoViewIfNeeded();
    await a.shot('carrito');
    await a.page.getByText(/#1 ·/).click();
    await a.page.getByText(/Precio escrito/).waitFor();
    await a.shot('detalle');
  });

  await test('borradores-y-correcciones', width, async (a) => {
    await a.say('2 kilos de papa por 8 mil');
    await a.page.getByRole('button', { name: 'El precio era de cada uno' }).waitFor();
    await a.page.reload();
    await a.page.getByRole('button', { name: 'El precio era de cada uno' }).click();
    await until(async () => (await a.items())[0]?.amount === 16000, 'borrador no recuperado');
    await a.say('queso colamta 9000');
    await a.page.getByTestId('entry-review').waitFor();
    await a.shot('marca');
    await a.page.getByRole('button', { name: 'Sí, es colanta' }).click();
    await until(async () => (await a.items())[1]?.name === 'queso colanta', 'marca no aplicada');
    await a.say('bocadillo veintiún leño 5150 en total');
    await a.page.getByTestId('entry-review').waitFor();
    await a.shot('revision');
    await a.page.getByRole('button', { name: 'Corregir' }).click();
    await a.say('bocadillo veleño por 5150');
    await until(async () => (await a.items())[2]?.qty === 1, 'corrección no guardada');
    await a.say('cambia el número 2 a 2');
    await until(async () => (await a.items())[1]?.amount === 18000, 'cambio por número falló');
    await a.say('quita el 3');
    await until(async () => (await a.items()).length === 2, 'quitar por número falló');
    await a.say('0 kg de papa');
    assert.equal((await a.items()).length, 2);
    // Cancelar descarta la pregunta y el borrador sin tocar el carrito.
    const cancel = a.page.getByRole('button', { name: 'Cancelar este registro' });
    const before = await a.items();
    for (const phrase of ['2 kilos de yuca por 8 mil', 'queso alpinna 9000', '40 yogures a 2000 cada uno']) {
      await a.say(phrase);
      await cancel.waitFor();
      if (phrase.includes('yuca')) await a.shot('cancelar');
      if (phrase.includes('yogures')) {
        await a.page.getByRole('button', { name: 'Corregir' }).click();
        await a.page.getByRole('button', { name: 'Cerrar barra de escritura' }).click();
      }
      await cancel.click();
      await cancel.waitFor({ state: 'hidden' });
      assert.equal((await a.state()).draft, undefined);
      assert.deepEqual(await a.items(), before);
      if (await a.input.isVisible()) assert.equal(await a.input.inputValue(), '');
    }
    await a.page.reload();
    await a.page.getByTestId('dock-total').waitFor();
    assert.equal(await cancel.count(), 0);
    await a.page.getByRole('button', { name: /Cambiar supermercado/ }).click();
    await a.page.getByRole('textbox', { name: 'Cambiar supermercado' }).fill('Mercamío');
    await a.page.keyboard.press('Enter');
    await until(async () => (await a.trip()).storeName === 'Mercamío', 'supermercado no cambió');
    await a.page.getByRole('tab', { name: 'Cuenta' }).click();
    await a.page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await a.page.getByLabel('Cómo se escribe').fill('Zenú Ranchera');
    await a.page.getByLabel('Cómo lo entendió mal (opcional)').fill('se nu');
    await a.page.getByRole('button', { name: 'Guardar palabra' }).click();
    await until(async () => (await a.state()).settings.vocabulary.length === 2, 'palabra no guardada');
    await a.page.getByText('Marcas y palabras aprendidas').scrollIntoViewIfNeeded();
    await a.shot('vocabulario');
    await a.page.getByRole('button', { name: 'Olvidar colanta' }).click();
    await until(async () => (await a.state()).settings.vocabulary.length === 1, 'palabra no quitada');
  });
}

await test('carrito-extenso-sin-conexion', 320, async (a) => {
  await a.context.setOffline(true);
  const names = ['arroz', 'papa', 'yuca', 'tomate', 'cebolla', 'ajo', 'lechuga', 'zanahoria', 'banano', 'mango', 'fresa', 'mora', 'lulo', 'guayaba', 'kiwi', 'coco', 'melon', 'pera', 'uva', 'panela', 'azucar', 'aceite', 'sal', 'cafe', 'avena', 'lenteja', 'frijol', 'garbanzo', 'quinua', 'granola', 'cereal', 'pan', 'arepa', 'harina', 'pasta', 'galleta', 'leche', 'queso', 'yogur', 'kumis', 'mantequilla', 'pollo', 'atun', 'jamon', 'chorizo', 'jabon', 'shampoo', 'detergente', 'esponja', 'jugo', 'gaseosa', 'helado'];
  for (const n of names) await a.say(`${n} 2000`);
  await until(async () => (await a.items()).length === names.length, `solo ${(await a.items()).length} productos`);
  assert.match(await a.page.getByTestId('dock-total').innerText(), /104\.000/);
  await a.page.getByRole('button', { name: 'Cerrar barra de escritura' }).click();
  await a.context.setOffline(false);
  await a.page.reload();
  await a.page.getByTestId('dock-total').waitFor();
  const last = a.page.getByText(/#1 ·/);
  await last.evaluate((el) => { for (let p = el.parentElement; p; p = p.parentElement) p.scrollTop = p.scrollHeight; });
  await a.page.waitForTimeout(400);
  const [row, dock] = [await last.boundingBox(), await a.page.getByTestId('dock-total').boundingBox()];
  await a.shot('extenso');
  assert.ok(row.y + row.height <= dock.y, `última fila tapada (${row.y + row.height} > ${dock.y})`);
  await a.page.getByRole('button', { name: 'Cerrar compra' }).click();
  await a.page.getByRole('button', { name: /Cerrar y guardar la compra/ }).click();
  await until(async () => Object.keys((await a.state()).products).length === names.length, 'catálogo no escrito al cerrar');
});

await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
process.exit(results.some((r) => r.status === 'FAIL') ? 1 : 0);
