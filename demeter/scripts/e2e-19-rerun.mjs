/**
 * Repite E2E-19 con compra abierta, de prueba y anulada al mismo tiempo.
 * También deja evidencia visible del detalle de diciembre.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8081/';
const OUT = path.resolve('docs/e2e-acceptance');

async function bodyText(page) {
  return (await page.locator('body').innerText()).replace(/\s+/g, ' ');
}
async function stored(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1') || 'null'));
}
function activeTrip(state) {
  return (state?.trips || []).find((t) => t.id === state.activeTripId) || null;
}
function lineTotal(trip) {
  return (trip?.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  return `docs/e2e-acceptance/${name}.png`;
}
async function go(page, label) {
  await page.getByRole('tab', { name: label }).click();
  await page.waitForTimeout(300);
}
async function setClock(page, iso) {
  await page.evaluate((value) => sessionStorage.setItem('e2e-clock', value), iso);
}
async function startTrip(page, budget) {
  if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
    await page.getByLabel('Presupuesto de este mercado').fill(String(budget));
    await page.getByRole('button', { name: '¡Empezar!' }).click();
    await page.getByText('Vas llevando').waitFor();
  }
}
async function closeComposer(page) {
  const close = page.getByRole('button', { name: 'Cerrar barra de escritura' });
  if (await close.isVisible().catch(() => false)) await close.click();
}
async function addPhrase(page, phrase) {
  const input = page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Agregar producto' }).click();
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(350);
}
async function closeTrip(page, ticket) {
  await closeComposer(page);
  await page.getByRole('button', { name: 'Cerrar compra' }).click();
  await page.getByPlaceholder('Lo que marcó la caja').fill(String(ticket));
  await page.getByRole('button', { name: 'Cerrar y guardar la compra' }).click();
  await page.waitForTimeout(400);
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CO', timezoneId: 'America/Bogota' });
const page = await context.newPage();
await acceptAppConfirm(page);
await page.addInitScript(() => {
  localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
  const iso = sessionStorage.getItem('e2e-clock');
  if (!iso) return;
  const fixed = Date.parse(iso);
  const origin = Date.now();
  const RealDate = Date;
  const now = () => fixed + (RealDate.now() - origin);
  class FakeDate extends RealDate {
    constructor(...args) {
      if (!args.length) super(now());
      else super(...args);
    }
    static now() {
      return now();
    }
  }
  window.Date = FakeDate;
});
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.getByText('¿Listos para el mercado?').waitFor({ timeout: 45000 });
await setClock(page, '2026-12-10T17:00:00.000Z');
await page.reload({ waitUntil: 'domcontentloaded' });
await page.getByText('¿Listos para el mercado?').waitFor({ timeout: 45000 });
await go(page, 'Cuenta');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
await page.getByText('Presupuesto del mes').locator('xpath=following::input[1]').fill('150000');
await page.getByText('Guardar', { exact: true }).click();
await go(page, 'Mercado');

const plan = [
  ['2026-12-10T17:00:00.000Z', ['cubeta de huevos x30 2 cubetas por 33000 en total', 'tocineta por 10950', 'chorizo por 12250', 'salchicha por 10750', 'mozzarella por 13950', 'lomo de cerdo 1,055 kg a 25380 el kilo'], 107676],
  ['2027-01-12T17:00:00.000Z', ['cubeta de huevos x30 2 cubetas por 36000 en total', 'pechuga de pollo 1,5 kg por 36000 en total', 'arroz de 5 kg 1 paquete por 20700'], 92700],
  ['2027-01-20T17:00:00.000Z', ['cubeta de huevos x30 1 cubeta por 18000 en total', 'cafe 425 g por 22400 en total'], 40400],
  ['2027-02-14T17:00:00.000Z', ['cubeta de huevos x30 2 cubetas por 38000 en total', 'pechuga de pollo 2 kg por 46000 en total', 'arroz de 5 kg 1 paquete por 22000'], 106000],
];

let decDetail = '';
for (const [clock, phrases, ticket] of plan) {
  await setClock(page, clock);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
  await startTrip(page, 150000);
  for (const phrase of phrases) await addPhrase(page, phrase);
  await closeTrip(page, ticket);
  if (ticket === 107676) {
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    decDetail = await bodyText(page);
    await shot(page, 'e2e-09-detalle');
    await page.getByLabel('Volver al historial').click();
    await go(page, 'Mercado');
  }
}

await go(page, 'Historial');
await shot(page, 'e2e-09-11-historial');

async function closeFlagged(phrase, ticket, action) {
  await go(page, 'Mercado');
  await startTrip(page, 150000);
  await addPhrase(page, phrase);
  await closeTrip(page, ticket);
  await go(page, 'Historial');
  await page.getByLabel(/Ver compras de/).first().click();
  await page.getByRole('button', { name: action }).click();
  if (action === 'Anular compra') await confirmAppDialog(page);
  await page.getByLabel('Volver al historial').click();
}

await closeFlagged('compra prueba por 25000 en total', 25000, 'Marcar compra de prueba');
await closeFlagged('compra anulada por 10000 en total', 10000, 'Anular compra');

await go(page, 'Mercado');
await startTrip(page, 150000);
await addPhrase(page, 'arroz abierto por 50000 en total');
await closeComposer(page);
const open = activeTrip(await stored(page));

await setClock(page, '2027-03-05T17:00:00.000Z');
await page.reload({ waitUntil: 'domcontentloaded' });
await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
const stillOpen = activeTrip(await stored(page));
await go(page, 'Estadísticas');
const stats = await bodyText(page);
const state = await stored(page);
const valid = state.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
const notes = {
  decDetail: decDetail.slice(0, 400),
  openBeforeReload: { status: open?.status, total: lineTotal(open) },
  openAfterReload: { status: stillOpen?.status, total: lineTotal(stillOpen) },
  validPaid: valid.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0),
  validCount: valid.length,
  flags: state.trips
    .filter((t) => t.voided || t.excludeFromStats || t.status !== 'closed')
    .map((t) => ({ status: t.status, voided: !!t.voided, test: !!t.excludeFromStats, total: lineTotal(t), ticket: t.receipt?.ticketTotal ?? null })),
  shows346: stats.includes('$346.776'),
  text: stats.slice(0, 360),
  shot: await shot(page, 'e2e-19-exclusiones'),
};
fs.writeFileSync(path.join(OUT, 'e2e-19-rerun.json'), JSON.stringify(notes, null, 2));
console.log(JSON.stringify(notes, null, 2));
await browser.close();
