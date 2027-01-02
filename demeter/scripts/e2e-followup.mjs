import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8081/';
const OUT = '/agent/repos/delfos/demeter/docs/e2e-acceptance';
const notes = {};

function cop(n) {
  return `$${Math.round(n).toLocaleString('es-CO')}`;
}

async function openApp(browser, { width = 390, height = 844, clock } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'es-CO', timezoneId: 'America/Bogota' });
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.addInitScript((initialClock) => {
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
    if (initialClock && !sessionStorage.getItem('e2e-clock')) sessionStorage.setItem('e2e-clock', initialClock);
    const iso = sessionStorage.getItem('e2e-clock');
    if (!iso) return;
    const fixed = Date.parse(iso);
    const origin = Date.now();
    const RealDate = Date;
    const now = () => fixed + (RealDate.now() - origin);
    class FakeDate extends RealDate {
      constructor(...args) { if (!args.length) super(now()); else super(...args); }
      static now() { return now(); }
    }
    window.Date = FakeDate;
  }, clock || '');
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 45000 });
  return { context, page };
}

async function setClock(page, iso) {
  await page.evaluate((value) => sessionStorage.setItem('e2e-clock', value), iso);
}
async function bodyText(page) { return page.locator('body').innerText(); }
async function stored(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1') || 'null'));
}
function activeTrip(state) {
  return (state?.trips || []).find((t) => t.id === state.activeTripId) || null;
}
function lineTotal(trip) {
  return (trip?.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);
}
async function go(page, label) {
  await page.getByRole('tab', { name: label }).first().click();
  await page.waitForTimeout(300);
}
async function startTrip(page, budget) {
  if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
    await page.getByLabel('Presupuesto de este mercado').fill(String(budget));
    await page.getByRole('button', { name: '¡Empezar!' }).click();
    await page.getByText('Vas llevando').waitFor();
  }
}
async function addPhrase(page, phrase) {
  const input = page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Agregar producto' }).click();
  }
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(350);
}
async function closeComposer(page) {
  const close = page.getByRole('button', { name: 'Cerrar barra de escritura' });
  if (await close.isVisible().catch(() => false)) await close.click();
}
async function closeTrip(page, ticket) {
  await closeComposer(page);
  await page.getByRole('button', { name: 'Cerrar compra' }).click();
  await page.getByText('Cerrar la compra').waitFor();
  if (ticket != null) await page.getByPlaceholder('Lo que marcó la caja').fill(String(ticket));
  await page.getByRole('button', { name: /Cerrar y guardar la compra|Confirma otra vez|Cerrar de todas formas/ }).click();
  if (await page.getByText('¿Cerrar con esta diferencia?').isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Cerrar de todas formas con la diferencia' }).click();
  }
  await page.waitForTimeout(500);
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  return `docs/e2e-acceptance/${name}.png`;
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  // Precios y canasta, con scroll hasta los bloques de abajo.
  {
    const { context, page } = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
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
    for (const [clock, phrases, ticket] of plan) {
      await setClock(page, clock);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
      await startTrip(page, 150000);
      for (const phrase of phrases) await addPhrase(page, phrase);
      await setClock(page, clock);
      await closeTrip(page, ticket);
    }
    await go(page, 'Historial');
    await page.getByLabel('Buscar en historial').fill('Cubeta de huevos x30');
    notes.eggExact = (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 300);
    await page.getByLabel('Buscar en historial').fill('huevos');
    notes.eggLoose = (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 300);
    notes.historyShot = await shot(page, 'e2e-15-historial');

    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    await page.getByText('Cambios de precio').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    notes.prices = (await bodyText(page)).replace(/\s+/g, ' ');
    notes.pricesShot = await shot(page, 'e2e-15-precios-abajo');
    await page.getByText('Tu mercado habitual', { exact: true }).scrollIntoViewIfNeeded();
    notes.ideal = (await bodyText(page)).replace(/\s+/g, ' ');
    notes.idealShot = await shot(page, 'e2e-17-3meses');

    // E2E-19 limpio: la compra de $50.000 se queda abierta.
    await setClock(page, '2027-02-20T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'arroz abierto por 50000 en total');
    const open = activeTrip(await stored(page));
    notes.openTrip = { status: open?.status, total: lineTotal(open) };

    await closeComposer(page);
    // No cerrar la abierta. Marcar una compra nueva de prueba exige cerrarla.
    // La abierta impide empezar otra. Se deja abierta y se marcan prueba/anulada sobre compras ya cerradas del fixture.
    await go(page, 'Historial');
    const cards = page.getByLabel(/Ver compras de/);
    const n = await cards.count();
    notes.historyCards = n;
    // Crear prueba y anulada solo es posible si no hay mercado abierto. Se registra el bloqueo parcial y se mide el gasto con la abierta fuera.
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const statsOpen = await bodyText(page);
    const stateOpen = await stored(page);
    const validOpen = stateOpen.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    notes.e19open = {
      validPaid: validOpen.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0),
      openStatus: activeTrip(stateOpen)?.status,
      openTotal: lineTotal(activeTrip(stateOpen)),
      shows346: statsOpen.includes(cop(346776)),
      text: statsOpen.replace(/\s+/g, ' ').slice(0, 280),
    };

    // Ahora sí: cerrar la abierta no, descartarla no existe. Se anula después de cerrarla solo para el resto.
    // Para marcar prueba y anulada, primero hay que cerrar o vaciar. Se cierra la abierta como compra válida extra NO.
    // Vaciar no está en el alcance. Se cierra y luego se anula esa compra de 50.000, y se crean prueba y anulada.
    await go(page, 'Mercado');
    await setClock(page, '2027-02-20T17:00:00.000Z');
    await closeTrip(page, 50000);
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    const firstDetail = await bodyText(page);
    if (firstDetail.includes(cop(50000))) {
      await page.getByRole('button', { name: 'Anular compra' }).click();
      await confirmAppDialog(page);
    }
    await page.getByLabel('Volver al historial').click();

    await go(page, 'Mercado');
    await startTrip(page, 150000);
    await addPhrase(page, 'compra prueba por 25000 en total');
    await closeTrip(page, 25000);
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    await page.getByRole('button', { name: 'Marcar compra de prueba' }).click();
    await page.getByLabel('Volver al historial').click();

    await go(page, 'Mercado');
    await startTrip(page, 150000);
    await addPhrase(page, 'compra anulada por 10000 en total');
    await closeTrip(page, 10000);
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    await page.getByRole('button', { name: 'Anular compra' }).click();
    await confirmAppDialog(page);
    await page.getByLabel('Volver al historial').click();

    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const stats19 = await bodyText(page);
    const st19 = await stored(page);
    const valid19 = st19.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    notes.e19 = {
      validPaid: valid19.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0),
      validCount: valid19.length,
      open: st19.trips.filter((t) => t.status !== 'closed').map((t) => ({ status: t.status, total: lineTotal(t) })),
      flags: st19.trips.filter((t) => t.voided || t.excludeFromStats).map((t) => ({ voided: !!t.voided, test: !!t.excludeFromStats, total: lineTotal(t) })),
      shows346: stats19.includes(cop(346776)),
      text: stats19.replace(/\s+/g, ' ').slice(0, 320),
      shot: await shot(page, 'e2e-19-exclusiones'),
    };

    // E2E-20: anular la compra de enero de $40.400
    await go(page, 'Historial');
    const cards2 = page.getByLabel(/Ver compras de/);
    const n2 = await cards2.count();
    let voided = false;
    for (let i = 0; i < n2; i++) {
      await cards2.nth(i).click();
      const detail = await bodyText(page);
      if (detail.includes(cop(40400)) && !detail.includes('anulada')) {
        await page.getByRole('button', { name: 'Anular compra' }).click();
        await confirmAppDialog(page);
        voided = true;
        await page.getByLabel('Volver al historial').click();
        break;
      }
      await page.getByLabel('Volver al historial').click();
    }
    await go(page, 'Estadísticas');
    await page.getByText('Gasto mensual').scrollIntoViewIfNeeded().catch(() => {});
    const stats20 = await bodyText(page);
    const st20 = await stored(page);
    const jan = st20.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats && String(t.closedAt).startsWith('2027-01'));
    const valid20 = st20.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    notes.e20 = {
      voided,
      janPaid: jan.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0),
      janCount: jan.length,
      allPaid: valid20.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0),
      text: stats20.replace(/\s+/g, ' ').slice(0, 420),
      shot: await shot(page, 'e2e-20-anulacion'),
    };
    await context.close();
  }

  // Café, scroll a precios
  {
    const { context, page } = await openApp(browser, { clock: '2027-01-08T17:00:00.000Z' });
    await startTrip(page, 150000);
    await addPhrase(page, 'cafe 500 g por 20000 en total');
    await closeTrip(page, 20000);
    await setClock(page, '2027-02-08T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'cafe 1 kg por 38000 en total');
    await closeTrip(page, 38000);
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    await page.getByText('Cambios de precio').scrollIntoViewIfNeeded();
    notes.cafe = (await bodyText(page)).replace(/\s+/g, ' ');
    notes.cafeShot = await shot(page, 'e2e-16-cafe-abajo');
    await context.close();
  }

  // Canasta de 2 meses, con scroll
  {
    const { context, page } = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
    await startTrip(page, 150000);
    await addPhrase(page, 'huevos 2 cubetas por 33000 en total');
    await closeTrip(page, 33000);
    await setClock(page, '2027-01-12T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'huevos 2 cubetas por 33000 en total');
    await closeTrip(page, 33000);
    await go(page, 'Estadísticas');
    await page.getByText('Tu mercado habitual', { exact: true }).scrollIntoViewIfNeeded();
    notes.two = (await bodyText(page)).replace(/\s+/g, ' ');
    notes.twoShot = await shot(page, 'e2e-17-2meses-abajo');
    await context.close();
  }

  // Fechas: fijar el reloj justo antes de cerrar
  {
    const { context, page } = await openApp(browser, { clock: '2027-01-01T04:59:50.000Z' });
    await startTrip(page, 100000);
    await addPhrase(page, 'pan por 5000');
    await setClock(page, '2027-01-01T04:59:59.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await closeTrip(page, 5000);
    const first = (await stored(page)).trips.find((t) => t.status === 'closed');
    await setClock(page, '2027-01-01T05:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'leche por 4000');
    await setClock(page, '2027-01-01T05:00:00.000Z');
    await closeTrip(page, 4000);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    await setClock(page, '2027-03-10T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const march = (await bodyText(page)).replace(/\s+/g, ' ');
    await setClock(page, '2027-01-15T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const jan = (await bodyText(page)).replace(/\s+/g, ' ');
    await setClock(page, '2026-12-20T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const dec = (await bodyText(page)).replace(/\s+/g, ' ');
    notes.e22 = {
      first: first?.closedAt,
      stamps: closed.map((t) => t.closedAt),
      march: march.slice(0, 280),
      jan: jan.slice(0, 280),
      dec: dec.slice(0, 280),
      shot: await shot(page, 'e2e-22-fechas'),
    };
    await context.close();
  }

  // Suite F
  notes.f = [];
  for (const width of [320, 375, 430]) {
    const { context, page } = await openApp(browser, { width, height: 720 });
    const t0 = Date.now();
    let clicks = 0;
    await startTrip(page, 200000); clicks += 2;
    await addPhrase(page, 'papa 2 kg por 8000 en total'); clicks += 3;
    const addMs = Date.now() - t0;
    const text = await bodyText(page);
    await page.getByText('papa').first().click(); clicks += 1;
    const t1 = Date.now();
    await page.getByLabel('Cantidad (admite decimales)').fill('3');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click(); clicks += 2;
    const editMs = Date.now() - t1;
    const edited = activeTrip(await stored(page)).items[0]?.qty === 3;
    const sizes = [];
    for (const label of ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta']) {
      const box = await page.getByRole('tab', { name: label }).boundingBox();
      sizes.push({ label, w: box && Math.round(box.width), h: box && Math.round(box.height) });
      await go(page, label);
    }
    await go(page, 'Mercado');
    const after = await bodyText(page);
    notes.f.push({
      width,
      addMs,
      editMs,
      clicksToAdd: 5,
      budget: text.includes('Te quedan') || text.includes('Presupuesto'),
      edited,
      technical: /\b(qty|closed|open)\b/.test(after),
      sizes,
      shot: await shot(page, `e2e-f-${width}`),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 500000);
    const t0 = Date.now();
    for (let i = 1; i <= 50; i++) await addPhrase(page, `producto ${i} por ${1000 + i}`);
    const trip = activeTrip(await stored(page));
    await closeComposer(page);
    await page.getByText('producto 50').first().scrollIntoViewIfNeeded().catch(() => {});
    const seen = (await bodyText(page)).includes('producto 50');
    await page.getByText('producto 50').first().click();
    await page.getByRole('button', { name: 'Quitar producto 50' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(300);
    const after = activeTrip(await stored(page));
    notes.fifty = { count: trip.items.length, seen, after: after.items.length, ms: Date.now() - t0, shot: await shot(page, 'e2e-f-50') };
    await context.close();
  }

  // Suite G
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await context.setOffline(true);
    await addPhrase(page, 'leche por 4000').catch((e) => { notes.offlineErr = String(e.message || e); });
    const st = await stored(page);
    notes.offline = { items: activeTrip(st)?.items?.map((i) => i.name), text: (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 220), shot: await shot(page, 'e2e-g-offline') };
    await context.setOffline(false);
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(4000);
    notes.llm = { text: (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 280), cart: activeTrip(await stored(page))?.items?.[0]?.amount, shot: await shot(page, 'e2e-g-llm') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { content: 'esto no es json' } }) }));
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(3000);
    notes.llmBad = { amount: activeTrip(await stored(page))?.items?.[0]?.amount, text: (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 240), shot: await shot(page, 'e2e-g-llm-invalido') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) => route.abort());
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(3000);
    notes.llmTimeout = { amount: activeTrip(await stored(page))?.items?.[0]?.amount, shot: await shot(page, 'e2e-g-timeout') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await page.close();
    const page2 = await context.newPage();
    page2.on('dialog', (d) => d.accept());
    await page2.addInitScript(() => localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed'));
    await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page2.getByText('Vas llevando').waitFor({ timeout: 30000 });
    const trip = activeTrip(await stored(page2));
    notes.crash = { name: trip?.items?.[0]?.name, total: lineTotal(trip), shot: await shot(page2, 'e2e-g-cierre') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await page.getByRole('button', { name: 'Agregar producto' }).click();
    const input = page.getByPlaceholder('Ej: papa 8 mil');
    await input.fill('papa por 8000');
    await input.press('Enter');
    await input.press('Enter');
    await page.waitForTimeout(400);
    const trip = activeTrip(await stored(page));
    await closeTrip(page, 8000);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed').length;
    notes.dbl = { papas: trip.items.filter((i) => i.name === 'papa').length, closed, shot: await shot(page, 'e2e-g-doble') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await go(page, 'Cuenta');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.getByPlaceholder('Pega aquí el texto de la copia').fill('{esto no es un respaldo');
    await page.getByRole('button', { name: 'Recuperar copia pegada' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(500);
    notes.backup = { name: activeTrip(await stored(page))?.items?.[0]?.name, text: (await bodyText(page)).replace(/\s+/g, ' ').slice(0, 240), shot: await shot(page, 'e2e-g-backup') };
    await context.close();
  }
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await closeComposer(page);
    await page.getByText('papa').first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('-3');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    const item = activeTrip(await stored(page))?.items?.[0];
    notes.invalid = { qty: item?.qty, amount: item?.amount, shot: await shot(page, 'e2e-g-invalido') };
    await context.close();
  }
} catch (err) {
  notes.error = String(err && err.stack ? err.stack : err);
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT, 'followup.json'), JSON.stringify(notes, null, 2));
console.log(notes.error || 'followup ok');
