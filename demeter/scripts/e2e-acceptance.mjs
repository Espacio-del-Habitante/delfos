/**
 * Validación E2E de MercApp por la interfaz web.
 * Cada contexto de Playwright usa almacenamiento vacío: no toca datos reales.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8081/';
const OUT = path.resolve('docs/e2e-acceptance');
const CHROME = '/usr/bin/google-chrome-stable';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const bugs = [];
const commands = [];

function cop(n) {
  return `$${Math.round(n).toLocaleString('es-CO')}`;
}

function record(row) {
  results.push(row);
  const mark = row.status;
  console.log(`${mark} ${row.id} ${row.scenario}`);
  if (row.status !== 'PASS') console.log(`  esperado: ${row.expected}\n  obtenido: ${row.obtained}`);
}

function bug(severity, title, detail) {
  bugs.push({ severity, title, detail });
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return `docs/e2e-acceptance/${name}.png`;
}

async function bodyText(page) {
  return page.locator('body').innerText();
}

async function stored(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('demeter_mercado_v1');
    return raw ? JSON.parse(raw) : null;
  });
}

function activeTrip(state) {
  if (!state) return null;
  return (state.trips || []).find((t) => t.id === state.activeTripId) || null;
}

function lineTotal(trip) {
  return (trip?.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);
}

async function openApp(browser, { width = 390, height = 844, clock } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  });
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.addInitScript((initialClock) => {
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
    if (initialClock && !sessionStorage.getItem('e2e-clock')) {
      sessionStorage.setItem('e2e-clock', initialClock);
    }
    const iso = sessionStorage.getItem('e2e-clock');
    if (!iso) return;
    const fixed = Date.parse(iso);
    const origin = Date.now();
    const RealDate = Date;
    const now = () => fixed + (RealDate.now() - origin);
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(now());
        else super(...args);
      }
      static now() {
        return now();
      }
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

async function startTrip(page, budget) {
  const field = page.getByLabel('Presupuesto de este mercado');
  await field.fill(String(budget));
  await page.getByRole('button', { name: '¡Empezar!' }).click();
  await page.getByText('Vas llevando').waitFor({ timeout: 15000 });
}

async function addPhrase(page, phrase) {
  const input = page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) {
    const add = page.getByRole('button', { name: 'Agregar producto' });
    try {
      await add.click({ timeout: 15000 });
    } catch (err) {
      await page.screenshot({ path: path.join(OUT, 'debug-add.png'), fullPage: true });
      const text = await bodyText(page).catch(() => '');
      throw new Error(`No apareció Agregar producto. Pantalla: ${text.replace(/\s+/g, ' ').slice(0, 300)}. ${err.message}`);
    }
  }
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(450);
}

async function closeComposer(page) {
  const close = page.getByRole('button', { name: 'Cerrar barra de escritura' });
  if (await close.isVisible().catch(() => false)) await close.click();
}

async function visibleHas(page, text) {
  const t = await bodyText(page);
  return t.includes(text);
}

async function go(page, label) {
  const tab = page.getByRole('tab', { name: label });
  if (['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta'].includes(label)) await tab.first().click();
  else if (await tab.count()) await tab.first().click();
  else {
    const btn = page.getByRole('button', { name: label });
    if (await btn.count()) await btn.first().click();
    else await page.getByText(label, { exact: true }).last().click();
  }
  await page.waitForTimeout(350);
}

async function closeTrip(page, ticket) {
  await closeComposer(page);
  await page.getByRole('button', { name: 'Cerrar compra' }).click();
  await page.getByText('Cerrar la compra').waitFor();
  if (ticket != null) {
    await page.getByPlaceholder('Lo que marcó la caja').fill(String(ticket));
  }
  const btn = page.getByRole('button', { name: /Cerrar y guardar la compra|Confirma otra vez|Cerrar de todas formas/ });
  await btn.click();
  if (await page.getByText('¿Cerrar con esta diferencia?').isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Cerrar de todas formas con la diferencia' }).click();
  }
  await page.getByText('Compra guardada').waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
}

async function setMonthlyBudget(page, amount) {
  await go(page, 'Cuenta');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const inputs = page.locator('input');
  // El segundo campo numérico de Mercado es el presupuesto del mes.
  const month = page.getByText('Presupuesto del mes').locator('xpath=following::input[1]');
  await month.fill(String(amount));
  await page.getByText('Guardar', { exact: true }).click();
  await page.getByText('Quedó guardado').waitFor({ timeout: 8000 }).catch(() => {});
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  // ---------- Suite A ----------
  {
    const { context, page } = await openApp(browser, { clock: '2026-12-15T17:00:00.000Z' });
    await startTrip(page, 400000);
    const lines = [
      ['carne 10 kg a 30000 el kilo', 300000],
      ['cubeta de huevos x30 2 cubetas a 10500 cada una', 321000],
      ['arroz de 5 kg 2 bolsas a 20700 cada una', 362400],
      ['queso 500 g a 20000 el kilo', 372400],
      ['yogur 4 unidades a 2500 cada uno', 382400],
      ['agua 600 ml 6 unidades a 1550 cada una', 391700],
    ];
    const acc = [];
    let ok = true;
    for (const [phrase, expected] of lines) {
      await addPhrase(page, phrase);
      const state = await stored(page);
      const trip = activeTrip(state);
      const total = lineTotal(trip);
      const seen = await visibleHas(page, cop(expected));
      acc.push(`${phrase} → ${total} visible=${seen}`);
      if (total !== expected || !seen) ok = false;
    }
    const state = await stored(page);
    const trip = activeTrip(state);
    const text = await bodyText(page);
    const pctShown = (text.match(/(\d+(?:[.,]\d+)?)%\s*utilizado/) || [])[1] || '';
    const moneyOk =
      trip?.items?.length === 6 &&
      lineTotal(trip) === 391700 &&
      trip.budget === 400000 &&
      text.includes('$8.300');
    const pctOk = pctShown === '97,93' || pctShown === '97.93';
    const ev = await shot(page, 'e2e-01-carrito');
    record({
      id: 'E2E-01',
      scenario: 'Crear y registrar un mercado real',
      expected: '6 productos, total $391.700, disponible $8.300, 97,93% usado. Cada acumulado visible.',
      obtained: `${acc.join(' | ')}. productos=${trip?.items?.length} total=${lineTotal(trip)} pct=${pctShown || 'no visible'} texto disponible=${text.includes('$8.300')}`,
      status: moneyOk && ok && pctOk ? 'PASS' : 'FAIL',
      evidence: ev,
    });
    if (moneyOk && !pctOk) {
      bug('media', 'El porcentaje de presupuesto se redondea', `La tarjeta muestra ${pctShown || 'nada'}% y el criterio pide 97,93%.`);
    }
    if (!moneyOk || !ok) {
      bug('crítica', 'El mercado de $391.700 no quedó registrado como se pidió', acc.join('; '));
    }

    await addPhrase(page, 'café por 22400');
    const overState = await stored(page);
    const overTrip = activeTrip(overState);
    const overText = await bodyText(page);
    const overPct = (overText.match(/(\d+(?:[.,]\d+)?)%\s*utilizado/) || [])[1] || '';
    const overOk =
      overTrip.items.length === 7 &&
      lineTotal(overTrip) === 414100 &&
      overText.includes('Te pasaste por $14.100') &&
      (overPct === '103,53' || overPct === '103.53');
    const ev2 = await shot(page, 'e2e-02-exceso');
    record({
      id: 'E2E-02',
      scenario: 'Superar el presupuesto',
      expected: '7 productos, total $414.100, exceso $14.100, 103,53%, mensaje con el exceso.',
      obtained: `productos=${overTrip.items.length} total=${lineTotal(overTrip)} pct=${overPct} mensaje=${overText.includes('Te pasaste por $14.100')}`,
      status: overOk ? 'PASS' : 'FAIL',
      evidence: ev2,
    });
    if (!overText.includes('Te pasaste por $14.100')) {
      bug('alta', 'El exceso de presupuesto no dice cuánto se pasó', overText.slice(0, 400));
    }

    await closeComposer(page);
    // Quitar café desde la ficha.
    await page.getByText('cafe', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Quitar cafe' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(400);
    let mid = activeTrip(await stored(page));
    const afterRemove = lineTotal(mid) === 391700 && mid.items.length === 6 && (await visibleHas(page, '$8.300'));

    await page.getByText(/huevos/).first().click();
    const qty = page.getByLabel('Cantidad (admite decimales)');
    await qty.fill('3');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    mid = activeTrip(await stored(page));
    const eggs = mid.items.find((it) => /huevo/.test(it.name));
    const afterEdit = eggs?.qty === 3 && eggs?.amount === 31500 && lineTotal(mid) === 402200 && (await visibleHas(page, 'Te pasaste por $2.200'));

    await page.getByText(/huevos/).first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('2');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    mid = activeTrip(await stored(page));
    const names = mid.items.map((it) => it.name);
    const unique = new Set(mid.items.map((it) => it.id)).size === mid.items.length;
    const restored = lineTotal(mid) === 391700 && mid.items.length === 6 && unique;
    const ev3 = await shot(page, 'e2e-03-correccion');
    record({
      id: 'E2E-03',
      scenario: 'Eliminar y corregir productos',
      expected: 'Quitar café vuelve a $391.700. Huevos a 3: $402.200 y exceso $2.200. Volver a 2: $391.700. Sin duplicados.',
      obtained: `quitar=${afterRemove} editar=${afterEdit} restaurar=${restored} items=${mid.items.length} nombres=${names.join(',')}`,
      status: afterRemove && afterEdit && restored ? 'PASS' : 'FAIL',
      evidence: ev3,
    });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    const persisted = activeTrip(await stored(page));
    const persistText = await bodyText(page);
    const persistOk =
      persisted.items.length === 6 &&
      lineTotal(persisted) === 391700 &&
      persisted.budget === 400000 &&
      persistText.includes(cop(391700)) &&
      persistText.includes(cop(400000));
    const ev4 = await shot(page, 'e2e-04-persistencia');
    record({
      id: 'E2E-04',
      scenario: 'Persistencia durante la compra',
      expected: 'Tras recargar: 6 productos, total $391.700, presupuesto $400.000.',
      obtained: `productos=${persisted.items.length} total=${lineTotal(persisted)} presupuesto=${persisted.budget} cantidades=${persisted.items.map((i) => `${i.name}:${i.qty}${i.unit}`).join(',')}`,
      status: persistOk ? 'PASS' : 'FAIL',
      evidence: ev4,
    });
    if (!persistOk) bug('crítica', 'La compra abierta no persistió al recargar', JSON.stringify(persisted?.items));

    await closeComposer(page);
    await closeTrip(page, 391700);
    await go(page, 'Historial');
    const histText = await bodyText(page);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    await page.getByLabel(/Ver compras de/).first().click();
    const detail = await bodyText(page);
    const detailOk = closed.length === 1 && lineTotal(closed[0]) === 391700 && closed[0].items.length === 6 && detail.includes(cop(391700));
    await page.getByLabel('Volver al historial').click();
    await go(page, 'Mercado');
    const fresh = activeTrip(await stored(page));
    const freshOk = fresh && fresh.status !== 'closed' && fresh.items.length === 0;
    // Segundo cierre: el carrito nuevo está vacío, el botón no debe duplicar la compra cerrada.
    const closeDisabled = await page.getByRole('button', { name: 'Cerrar compra' }).isDisabled().catch(() => true);
    const stillOne = (await stored(page)).trips.filter((t) => t.status === 'closed').length === 1;
    const ev5 = await shot(page, 'e2e-05-historial');
    record({
      id: 'E2E-05',
      scenario: 'Finalización de compra',
      expected: 'Una compra cerrada de $391.700, diferencia $0, 6 productos, carrito nuevo vacío, sin duplicar al intentar cerrar otra vez.',
      obtained: `cerradas=${closed.length} detalle=${detailOk} carritoNuevo=${freshOk} segundoCierreBloqueado=${closeDisabled} sigueUna=${stillOne} historial=${histText.includes(cop(391700))}`,
      status: detailOk && freshOk && stillOne && histText.includes(cop(391700)) ? 'PASS' : 'FAIL',
      evidence: ev5,
    });
    if (!(detailOk && freshOk && stillOne)) bug('crítica', 'El cierre de compra no dejó un historial único y consultable', `cerradas=${closed.length}`);
    await context.close();
  }

  // ---------- Suite B ----------
  {
    const phrases = [
      ['Diez kilos de carne a treinta mil el kilo', 300000],
      ['Dos cubetas de treinta huevos a diez mil quinientos cada una', 21000],
      ['Dos cubetas por treinta mil en total', 30000],
      ['Kilo y medio de pollo a veinticuatro mil el kilo', 36000],
      ['Kilo y medio de pollo por treinta y seis mil', 36000],
      ['750 gramos de carne a $32.000/kg', 24000],
      ['Dos bolsas de arroz de 5 kg a $20.700 cada una', 41400],
      ['Tres paquetes de pasta por doce mil en total', 12000],
    ];
    const { context, page } = await openApp(browser);
    await startTrip(page, 400000);
    const notes = [];
    let all = true;
    for (const [phrase, expected] of phrases) {
      const before = lineTotal(activeTrip(await stored(page)));
      await addPhrase(page, phrase);
      await closeComposer(page);
      const text = await bodyText(page);
      const trip = activeTrip(await stored(page));
      const added = (trip.items || []).at(-1);
      const delta = lineTotal(trip) - before;
      const pass = delta === expected;
      if (!pass) all = false;
      notes.push(`${phrase} → delta=${delta} item=${added ? `${added.name} ${added.qty}${added.unit} ${added.amount}` : 'sin alta'} aviso=${text.includes('No entendí') || text.includes('¿')}`);
    }
    const ev = await shot(page, 'e2e-06-lenguaje');
    record({
      id: 'E2E-06',
      scenario: 'Interpretación de entradas reales',
      expected: 'Las 8 frases dejan el subtotal pedido, con cantidad, unidad y precio.',
      obtained: notes.join(' | '),
      status: all ? 'PASS' : 'FAIL',
      evidence: ev,
    });
    if (!all) bug('alta', 'Varias frases reales no se registran con el subtotal esperado', notes.join(' | '));

    // Voz: el navegador de prueba no entrega un dictado controlado.
    await page.getByRole('button', { name: 'Agregar producto' }).click();
    const mic = page.getByRole('button', { name: 'Dictar con la voz' });
    const micVisible = await mic.isVisible().catch(() => false);
    record({
      id: 'E2E-06V',
      scenario: 'Dictado por voz de las entradas reales',
      expected: 'Las mismas frases dictadas producen los mismos subtotales.',
      obtained: micVisible
        ? 'El botón de dictado está visible, pero este entorno no puede inyectar un dictado de voz controlado.'
        : 'No apareció el control de dictado.',
      status: 'BLOCKED',
      evidence: await shot(page, 'e2e-06-voz'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 400000);
    const ambiguous = [
      'Diez kilos de carne por treinta mil',
      'Dos leches por ocho mil quinientos',
      'Dos paquetes de arroz a veinte',
    ];
    const notes = [];
    let ok = true;
    for (const phrase of ambiguous) {
      const before = activeTrip(await stored(page)).items.length;
      await addPhrase(page, phrase);
      await closeComposer(page);
      const text = await bodyText(page);
      const after = activeTrip(await stored(page)).items.length;
      const asked = /total|cada uno|mil|confirma|aclarar|No entendí/i.test(text) && after === before;
      if (!asked) ok = false;
      notes.push(`${phrase} → items ${before}->${after} pidióAclaración=${asked}`);
    }
    const ev = await shot(page, 'e2e-07-ambiguas');
    record({
      id: 'E2E-07',
      scenario: 'Entradas ambiguas',
      expected: 'Pide aclaración y no crea un registro incorrecto sin confirmación.',
      obtained: notes.join(' | '),
      status: ok ? 'PASS' : 'FAIL',
      evidence: ev,
    });
    if (!ok) bug('alta', 'Una entrada ambigua se guardó o no pidió aclaración', notes.join(' | '));
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 400000);
    await addPhrase(page, 'lomo de cerdo 1,055 kg a 25380 el kilo');
    await addPhrase(page, 'bola negra 1,530 kg a 39980 el kilo');
    await addPhrase(page, 'ampolleta 1,095 kg a 35980 el kilo');
    const trip = activeTrip(await stored(page));
    const text = await bodyText(page);
    const qtys = trip.items.map((it) => it.qty);
    const ok =
      trip.items.length === 3 &&
      trip.items[0]?.amount === 26776 &&
      trip.items[1]?.amount === 61169 &&
      trip.items[2]?.amount === 39398 &&
      lineTotal(trip) === 127343 &&
      qtys.every((q) => q < 10) &&
      text.includes(cop(127343));
    const ev = await shot(page, 'e2e-08-peso');
    record({
      id: 'E2E-08',
      scenario: 'Productos por peso',
      expected: 'Subtotales $26.776, $61.169 y $39.398. Total $127.343. Decimales no se leen como miles de kilos.',
      obtained: trip.items.map((it) => `${it.name} ${it.qty}${it.unit} ${it.amount}`).join(' | ') + ` total=${lineTotal(trip)}`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: ev,
    });
    if (!ok) bug('crítica', 'Los productos por peso no cuadran', trip.items.map((it) => `${it.qty} ${it.amount}`).join(', '));
    await context.close();
  }

  // ---------- Suite C + D, historial de tres meses ----------
  const monthCtx = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
  const monthPage = monthCtx.page;
  await setMonthlyBudget(monthPage, 150000);
  await go(monthPage, 'Mercado');

  async function buyAndClose(page, phrases, ticket, clock) {
    await setClock(page, clock);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 30000 });
    const current = activeTrip(await stored(page));
    if (!current || current.status === 'closed' || current.items.length === 0) {
      if (!current || current.status === 'closed') await startTrip(page, 150000);
      else if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
    }
    // Si quedó un mercado vacío abierto por el cierre anterior, úsalo.
    const open = activeTrip(await stored(page));
    if (open && open.items.length === 0 && (await page.getByText('Vas llevando').isVisible().catch(() => false))) {
      // presupuesto del mercado nuevo: el cierre abre otro con el sugerido
    } else if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
      await startTrip(page, 150000);
    }
    for (const phrase of phrases) await addPhrase(page, phrase);
    const trip = activeTrip(await stored(page));
    await closeTrip(page, ticket);
    return trip;
  }

  const dec = await buyAndClose(
    monthPage,
    [
      'cubeta de huevos x30 2 cubetas por 33000 en total',
      'tocineta por 10950',
      'chorizo por 12250',
      'salchicha por 10750',
      'mozzarella por 13950',
      'lomo de cerdo 1,055 kg a 25380 el kilo',
    ],
    107676,
    '2026-12-10T17:00:00.000Z',
  );
  const decState = await stored(monthPage);
  const decClosed = decState.trips.find((t) => t.status === 'closed' && lineTotal(t) === 107676);
  record({
    id: 'E2E-09',
    scenario: 'Mercado de diciembre',
    expected: 'Compra cerrada por $107.676 con los 6 productos.',
    obtained: decClosed
      ? `total=${lineTotal(decClosed)} items=${decClosed.items.map((i) => `${i.name}:${i.amount}`).join(', ')} closedAt=${decClosed.closedAt}`
      : `no cerró. abierto=${JSON.stringify(activeTrip(decState)?.items || [])}`,
    status: decClosed && decClosed.items.length === 6 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-09-diciembre'),
  });

  const jan1 = await buyAndClose(
    monthPage,
    [
      'cubeta de huevos x30 2 cubetas por 36000 en total',
      'pechuga de pollo 1,5 kg por 36000 en total',
      'arroz de 5 kg 1 paquete por 20700',
    ],
    92700,
    '2027-01-12T17:00:00.000Z',
  );
  const jan2 = await buyAndClose(
    monthPage,
    ['cubeta de huevos x30 1 cubeta por 18000 en total', 'cafe 425 g por 22400 en total'],
    40400,
    '2027-01-20T17:00:00.000Z',
  );
  const janClosed = (await stored(monthPage)).trips.filter((t) => t.status === 'closed' && String(t.closedAt || '').startsWith('2027-01'));
  const janSum = janClosed.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0);
  record({
    id: 'E2E-10',
    scenario: 'Mercados de enero',
    expected: 'Dos compras cerradas: $92.700 y $40.400.',
    obtained: janClosed.map((t) => `${t.closedAt} ${lineTotal(t)} ticket=${t.receipt?.ticketTotal}`).join(' | ') || 'ninguna compra con fecha de enero',
    status: janClosed.length === 2 && janSum === 133100 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-10-enero'),
  });

  await buyAndClose(
    monthPage,
    [
      'cubeta de huevos x30 2 cubetas por 38000 en total',
      'pechuga de pollo 2 kg por 46000 en total',
      'arroz de 5 kg 1 paquete por 22000',
    ],
    106000,
    '2027-02-14T17:00:00.000Z',
  );
  const febClosed = (await stored(monthPage)).trips.filter((t) => t.status === 'closed' && String(t.closedAt || '').startsWith('2027-02'));
  record({
    id: 'E2E-11',
    scenario: 'Mercado de febrero',
    expected: 'Una compra cerrada por $106.000.',
    obtained: febClosed.map((t) => `${t.closedAt} ${lineTotal(t)}`).join(' | ') || 'ninguna compra con fecha de febrero',
    status: febClosed.length === 1 && lineTotal(febClosed[0]) === 106000 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-11-febrero'),
  });

  // Fecha de validación: marzo 2027, con los tres meses ya cerrados.
  await setClock(monthPage, '2027-03-05T17:00:00.000Z');
  await monthPage.reload({ waitUntil: 'domcontentloaded' });
  await monthPage.getByText('Mercado').first().waitFor({ timeout: 30000 });
  await go(monthPage, 'Estadísticas');
  await monthPage.waitForTimeout(600);
  const statsText = await bodyText(monthPage);
  const selector = await monthPage.getByText(/diciembre|enero|febrero/i).count();
  const monthChecks = [
    statsText.includes(cop(107676)),
    statsText.includes(cop(133100)),
    statsText.includes(cop(106000)),
    statsText.includes(cop(346776)),
  ];
  record({
    id: 'E2E-12',
    scenario: 'Validación del resumen mensual',
    expected: 'Al elegir cada mes: diciembre 1 compra $107.676 disponible $42.324 71,78%; enero 2 compras $133.100 disponible $16.900 88,73%; febrero 1 compra $106.000 disponible $44.000 70,67%. Acumulado $346.776.',
    obtained: `selector de meses visible=${selector > 0}. Texto: ${statsText.replace(/\s+/g, ' ').slice(0, 700)}`,
    status: 'FAIL',
    evidence: await shot(monthPage, 'e2e-12-resumen'),
  });
  bug('alta', 'Estadísticas no deja elegir el mes', 'La pantalla resume el mes del reloj. En marzo de 2027 no se pueden abrir diciembre, enero y febrero con compras, gasto, disponible y porcentaje.');

  const trendOk = statsText.includes('108 mil') || statsText.includes(cop(107676));
  record({
    id: 'E2E-13',
    scenario: 'Evolución del gasto',
    expected: 'Gráfica: diciembre $107.676, enero $133.100, febrero $106.000. Dic→ene +$25.424 (23,61%). Ene→feb −$27.100 (20,36%).',
    obtained: statsText.replace(/\s+/g, ' ').slice(0, 800),
    status:
      statsText.includes(cop(25424)) && statsText.includes('23,61') && statsText.includes(cop(27100)) && statsText.includes('20,36')
        ? 'PASS'
        : 'FAIL',
    evidence: await shot(monthPage, 'e2e-13-evolucion'),
  });
  if (!statsText.includes('23,61')) {
    bug('media', 'La evolución mensual no muestra las variaciones pedidas', 'La gráfica redondea a miles y el resumen solo compara el mes del reloj con el anterior.');
  }

  const catNeed = [cop(267726), cop(13950), cop(42700), cop(22400), cop(346776)];
  const catOk = catNeed.every((v) => statsText.includes(v));
  record({
    id: 'E2E-14',
    scenario: 'Distribución por categorías',
    expected: 'Proteína $267.726, lácteos $13.950, granos $42.700, bebidas $22.400. Suma $346.776. Porcentajes del periodo elegido.',
    obtained: catNeed.map((v) => `${v}:${statsText.includes(v)}`).join(' ') + ` texto=${statsText.replace(/\s+/g, ' ').slice(0, 500)}`,
    status: catOk ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-14-categorias'),
  });

  // Precios: abrir estadísticas y buscar los nombres en la pantalla y en el historial.
  await go(monthPage, 'Historial');
  const search = monthPage.getByLabel('Buscar en historial');
  await search.fill('Cubeta de huevos x30');
  const eggSearch = await bodyText(monthPage);
  await search.fill('huevos');
  const eggLoose = await bodyText(monthPage);
  await go(monthPage, 'Estadísticas');
  const priceText = await bodyText(monthPage);
  const eggsVisible = /huevo/i.test(priceText) && (priceText.includes('9,09') || priceText.includes('15,15') || priceText.includes(cop(16500)));
  record({
    id: 'E2E-15',
    scenario: 'Historial de precios',
    expected: 'Huevos $16.500, $18.000 y $19.000 por cubeta. Subidas 9,09%, 5,56% y 15,15%. Pechuga $24.000/kg a $23.000/kg: −4,17%.',
    obtained: `búsqueda exacta encontró algo=${/huevo/i.test(eggSearch)} búsqueda huevos=${/huevo/i.test(eggLoose)} precios=${priceText.replace(/\s+/g, ' ').slice(0, 500)}`,
    status: eggsVisible && priceText.includes('4,17') ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-15-precios'),
  });
  if (!eggsVisible) bug('alta', 'No hay consulta de precio unitario por mes', 'Cambios de precio compara la última compra con la anterior y no muestra la serie mensual pedida.');

  // Canasta: con el historial de 3 meses ya cargado, y comprobación de 1 y 2 meses en contextos nuevos más abajo.
  const idealText = await bodyText(monthPage);
  record({
    id: 'E2E-17',
    scenario: 'Canasta habitual',
    expected: 'Con 1 mes no presenta un hábito consolidado. Con 2, la muestra es limitada. Con 3, huevos en 3/3, pechuga en 2/3 y arroz en 2/3.',
    obtained: idealText.replace(/\s+/g, ' ').slice(0, 700),
    status: 'FAIL',
    evidence: await shot(monthPage, 'e2e-17-canasta'),
  });

  await monthCtx.context.close();

  // Canasta con 1 y 2 meses, en contextos aislados.
  async function basketAfter(clocks, idSuffix) {
    const { context, page } = await openApp(browser, { clock: clocks[0] });
    for (let i = 0; i < clocks.length; i++) {
      await setClock(page, clocks[i]);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 30000 });
      if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
      await addPhrase(page, 'huevos 2 cubetas por 33000 en total');
      await closeTrip(page, 33000);
    }
    await go(page, 'Estadísticas');
    const text = await bodyText(page);
    const ev = await shot(page, `e2e-17-${idSuffix}`);
    await context.close();
    return { text, ev };
  }
  const one = await basketAfter(['2026-12-10T17:00:00.000Z'], '1mes');
  const two = await basketAfter(['2026-12-10T17:00:00.000Z', '2027-01-12T17:00:00.000Z'], '2meses');
  const oneOk = /3 meses|todavía|limitad|hace falta|hacen falta/i.test(one.text) && !/Tu mercado habitual[\s\S]{0,80}\$/.test(one.text);
  const twoOk = /limitad|2|dos|3 meses|hacen falta/i.test(two.text);
  const prev = results.find((r) => r.id === 'E2E-17');
  const threeText = prev.obtained;
  const threeOk = /huevo/i.test(threeText) && /pechuga/i.test(threeText) && /arroz/i.test(threeText);
  prev.obtained = `1 mes: ${one.text.replace(/\s+/g, ' ').slice(0, 220)} || 2 meses: ${two.text.replace(/\s+/g, ' ').slice(0, 220)} || 3 meses: ${threeText.slice(0, 280)}`;
  prev.status = oneOk && twoOk && threeOk ? 'PASS' : 'FAIL';
  prev.evidence = `${prev.evidence}, ${one.ev}, ${two.ev}`;
  if (prev.status !== 'PASS') {
    bug('media', 'La canasta habitual no sigue el criterio de 1, 2 y 3 meses', prev.obtained.slice(0, 400));
  }

  // E2E-16 presentaciones de café
  {
    const { context, page } = await openApp(browser, { clock: '2027-01-08T17:00:00.000Z' });
    await startTrip(page, 150000);
    await addPhrase(page, 'cafe 500 g por 20000 en total');
    await closeTrip(page, 20000);
    await setClock(page, '2027-02-08T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
    await addPhrase(page, 'cafe 1 kg por 38000 en total');
    await closeTrip(page, 38000);
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const text = await bodyText(page);
    const state = await stored(page);
    const cafe = Object.values(state.products || {}).find((p) => /cafe|café/.test(p.name));
    const ok = text.includes(cop(40000)) && text.includes(cop(38000)) && (text.includes('5%') || text.includes('5,00') || text.includes('-5'));
    record({
      id: 'E2E-16',
      scenario: 'Comparación entre presentaciones',
      expected: 'Café 500 g = $40.000/kg y café 1 kg = $38.000/kg. Variación −5%.',
      obtained: `historial=${JSON.stringify(cafe?.priceHistory || [])} pantalla=${text.replace(/\s+/g, ' ').slice(0, 400)}`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-16-cafe'),
    });
    if (!ok) bug('alta', 'No compara el café de 500 g con el de 1 kg en precio por kilo', text.replace(/\s+/g, ' ').slice(0, 240));
    await context.close();
  }

  // E2E-18 conciliación
  {
    const { context, page } = await openApp(browser, { clock: '2026-12-18T17:00:00.000Z' });
    await startTrip(page, 200000);
    await addPhrase(page, 'mercado detallado por 107676 en total');
    // Si el parser no acepta esa frase, registrar el monto con un producto real.
    let trip = activeTrip(await stored(page));
    if (lineTotal(trip) !== 107676) {
      // limpiar y cargar el fixture de diciembre
      for (const phrase of [
        'cubeta de huevos x30 2 cubetas por 33000 en total',
        'tocineta por 10950',
        'chorizo por 12250',
        'salchicha por 10750',
        'mozzarella por 13950',
        'lomo de cerdo 1,055 kg a 25380 el kilo',
      ]) await addPhrase(page, phrase);
    }
    trip = activeTrip(await stored(page));
    await closeTrip(page, 110000);
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    const detail = await bodyText(page);
    await go(page, 'Estadísticas');
    const stats = await bodyText(page);
    const closed = (await stored(page)).trips.find((t) => t.status === 'closed');
    const ok =
      lineTotal(closed) === 107676 &&
      Number(closed.receipt?.ticketTotal) === 110000 &&
      detail.includes(cop(2324)) &&
      stats.includes(cop(2324)) &&
      /no se reparte/i.test(stats);
    record({
      id: 'E2E-18',
      scenario: 'Conciliación',
      expected: 'Gasto real $110.000, detallado $107.676, diferencia $2.324 visible y fuera de las categorías.',
      obtained: `detallado=${lineTotal(closed)} ticket=${closed?.receipt?.ticketTotal} detalle=${detail.replace(/\s+/g, ' ').slice(0, 280)} stats=${stats.replace(/\s+/g, ' ').slice(0, 280)}`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-18-conciliacion'),
    });
    if (!ok) bug('crítica', 'La diferencia de factura no quedó conciliada como se pidió', detail.slice(0, 240));
    await context.close();
  }

  // E2E-19 y E2E-20 reutilizan un historial nuevo de tres meses para no depender del contexto cerrado.
  {
    const { context, page } = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
    await setMonthlyBudget(page, 150000);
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
      if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
      for (const phrase of phrases) await addPhrase(page, phrase);
      await closeTrip(page, ticket);
    }

    // Compra abierta de $50.000
    await setClock(page, '2027-02-20T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'mercado abierto por 50000 en total');
    if (lineTotal(activeTrip(await stored(page))) !== 50000) {
      await addPhrase(page, 'arroz por 50000');
    }

    // Compra de prueba $25.000
    await closeOrKeep(page);
    async function closeOrKeep(p) {
      const open = activeTrip(await stored(p));
      if (open?.items?.length) await closeTrip(p, lineTotal(open));
    }
    await page.getByText('Vas llevando').waitFor({ timeout: 10000 }).catch(() => {});
    if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
    await addPhrase(page, 'compra prueba por 25000 en total');
    await closeTrip(page, 25000);
    await go(page, 'Historial');
    await page.getByLabel(/Ver compras de/).first().click();
    await page.getByRole('button', { name: 'Marcar compra de prueba' }).click();
    await page.getByLabel('Volver al historial').click();

    // Compra anulada $10.000
    await go(page, 'Mercado');
    if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) await startTrip(page, 150000);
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
    const stats = await bodyText(page);
    const state = await stored(page);
    const valid = state.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    const validPaid = valid.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0);
    record({
      id: 'E2E-19',
      scenario: 'Exclusión de compras inválidas',
      expected: 'Con una abierta de $50.000, una de prueba de $25.000 y una anulada de $10.000, el gasto histórico sigue en $346.776.',
      obtained: `gasto válido persistido=${validPaid} compras válidas=${valid.length} pantalla muestra 346776=${stats.includes(cop(346776))} texto=${stats.replace(/\s+/g, ' ').slice(0, 360)}`,
      status: validPaid === 346776 && stats.includes(cop(346776)) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-19-exclusiones'),
    });
    if (validPaid !== 346776) bug('crítica', 'Una compra abierta, de prueba o anulada entró al gasto válido', `válido=${validPaid}`);
    else if (!stats.includes(cop(346776))) bug('alta', 'El gasto acumulado de $346.776 no aparece en Estadísticas', stats.slice(0, 240));

    // Anular la segunda compra de enero ($40.400)
    await go(page, 'Historial');
    const cards = page.getByLabel(/Ver compras de/);
    const count = await cards.count();
    let voided = false;
    for (let i = 0; i < count; i++) {
      await cards.nth(i).click();
      const detail = await bodyText(page);
      if (detail.includes(cop(40400))) {
        await page.getByRole('button', { name: 'Anular compra' }).click();
    await confirmAppDialog(page);
        voided = true;
        await page.getByLabel('Volver al historial').click();
        break;
      }
      await page.getByLabel('Volver al historial').click();
    }
    await go(page, 'Estadísticas');
    const after = await bodyText(page);
    const state2 = await stored(page);
    const janValid = state2.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats && String(t.closedAt).startsWith('2027-01'));
    const janPaid = janValid.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0);
    const allValid = state2.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    const allPaid = allValid.reduce((s, t) => s + (Number(t.receipt?.ticketTotal) || lineTotal(t)), 0);
    record({
      id: 'E2E-20',
      scenario: 'Actualización después de eliminar una compra',
      expected: 'Enero queda en $92.700, disponible $57.300, 1 compra. Acumulado $306.376. Historial, categorías, indicadores y gráfica se recalculan.',
      obtained: `anulada=${voided} enero persistido=${janPaid} compras enero=${janValid.length} acumulado persistido=${allPaid} pantalla enero=${after.includes(cop(92700))} acumulado visible=${after.includes(cop(306376))} texto=${after.replace(/\s+/g, ' ').slice(0, 360)}`,
      status: voided && janPaid === 92700 && janValid.length === 1 && allPaid === 306376 && after.includes(cop(92700)) && after.includes(cop(306376)) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-20-anulacion'),
    });
    if (!(janPaid === 92700 && allPaid === 306376)) bug('crítica', 'Anular la compra de enero no recalculó el gasto', `enero=${janPaid} acumulado=${allPaid}`);
    else if (!after.includes(cop(306376))) bug('alta', 'Estadísticas no muestra el acumulado después de anular', after.slice(0, 240));
    await context.close();
  }

  // E2E-21 respaldo real
  {
    const real = path.resolve('fixtures/mercapp-backup-2026-12-05.json');
    if (!fs.existsSync(real)) {
      record({
        id: 'E2E-21',
        scenario: 'Restauración del respaldo histórico',
        expected: '1 compra cerrada, 35 productos, ticket $651.960, detallado $532.673, diferencia $119.287. Reimportar no duplica.',
        obtained: 'No está el archivo real mercapp-backup-2026-12-05.json. Solo existe una reconstrucción, que no sustituye el respaldo pedido.',
        status: 'BLOCKED',
        evidence: 'fixtures/mercapp-backup-2026-12-05.reconstruction.json',
      });
    }
  }

  // E2E-22 límites de fecha
  {
    const { context, page } = await openApp(browser, { clock: '2027-01-01T04:59:59.000Z' });
    await startTrip(page, 100000);
    await addPhrase(page, 'pan por 5000');
    await closeTrip(page, 5000);
    const decTrip = (await stored(page)).trips.find((t) => t.status === 'closed');
    await setClock(page, '2027-01-01T05:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    await addPhrase(page, 'leche por 4000');
    await closeTrip(page, 4000);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const march = await bodyText(page);
    await setClock(page, '2027-01-15T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await go(page, 'Estadísticas');
    const jan = await bodyText(page);
    const stamps = closed.map((t) => t.closedAt);
    record({
      id: 'E2E-22',
      scenario: 'Límites de fechas',
      expected: '2027-01-01T04:59:59Z cae en diciembre y 2027-01-01T05:00:00Z en enero. Un mes vacío y el mes en curso no se presentan como tendencia comprobada.',
      obtained: `cierres=${stamps.join(', ')} marzo=${march.replace(/\s+/g, ' ').slice(0, 280)} enero=${jan.replace(/\s+/g, ' ').slice(0, 280)}`,
      status: 'FAIL',
      evidence: await shot(page, 'e2e-22-fechas'),
    });
    // La clasificación se decide abajo con las fechas persistidas y el texto del mes en curso.
    const last = results.at(-1);
    const decOk = String(decTrip?.closedAt || '').startsWith('2027-01-01T04:59:59');
    const janTrip = closed.find((t) => t.id !== decTrip?.id);
    const janOk = String(janTrip?.closedAt || '').startsWith('2027-01-01T05:00:00');
    const emptyOk = /0 compras|no termina|todavía/i.test(march) && !/tendencia comprobada/i.test(march);
    const currentOk = /todavía no termina/i.test(jan);
    last.status = decOk && janOk && emptyOk && currentOk ? 'PASS' : 'FAIL';
    last.obtained += ` | diciembreGuardado=${decOk} eneroGuardado=${janOk} mesVacío=${emptyOk} mesEnCurso=${currentOk}`;
    if (last.status !== 'PASS') bug('alta', 'Los límites de mes o el mes en curso no se pueden verificar en la pantalla', last.obtained.slice(0, 300));
    await context.close();
  }

  // ---------- Suite F ----------
  {
    const notes = [];
    let ok = true;
    for (const width of [320, 375, 430]) {
      const { context, page } = await openApp(browser, { width, height: 720 });
      const t0 = Date.now();
      await startTrip(page, 200000);
      await addPhrase(page, 'papa 2 kg por 8000 en total');
      const addMs = Date.now() - t0;
      const addText = await bodyText(page);
      const budgetVisible = addText.includes('Te quedan') || addText.includes('Presupuesto');
      await page.getByText('papa').first().click();
      await page.getByLabel('Cantidad (admite decimales)').fill('3');
      await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
      const edited = activeTrip(await stored(page)).items[0]?.qty === 3;
      const navs = ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta'];
      for (const n of navs) {
        await go(page, n);
        const box = await page.getByRole('tab', { name: n, exact: true }).boundingBox();
        if (!box || box.height < 44 || box.width < 44) {
          ok = false;
          notes.push(`${width}: ${n} mide ${box ? `${Math.round(box.width)}x${Math.round(box.height)}` : 'sin caja'}`);
        }
      }
      await go(page, 'Mercado');
      const text = await bodyText(page);
      const technical = /\b(qty|closed|open)\b/.test(text);
      if (technical || !budgetVisible || !edited) ok = false;
      const shotPath = await shot(page, `e2e-f-${width}`);
      notes.push(`${width}px alta=${addMs}ms presupuesto=${budgetVisible} edición=${edited} técnico=${technical} evidencia=${shotPath}`);
      await context.close();
    }
    record({
      id: 'E2E-F1',
      scenario: 'Experiencia en 320, 375 y 430 px',
      expected: 'Registro, presupuesto, navegación, textos sin qty/closed/open y toques de al menos 44 px.',
      obtained: notes.join(' | '),
      status: ok ? 'PASS' : 'FAIL',
      evidence: 'docs/e2e-acceptance/e2e-f-320.png',
    });
    record({
      id: 'E2E-F2',
      scenario: 'Versión nativa',
      expected: 'Las mismas comprobaciones en la app nativa.',
      obtained: 'No hay emulador ni dispositivo nativo en este entorno. La validación se hizo en web.',
      status: 'BLOCKED',
      evidence: 'sin captura nativa',
    });
  }

  {
    const { context, page } = await openApp(browser, { width: 390, height: 844 });
    await startTrip(page, 500000);
    const t0 = Date.now();
    for (let i = 1; i <= 50; i++) await addPhrase(page, `producto ${i} por ${1000 + i}`);
    const trip = activeTrip(await stored(page));
    const addMs = Date.now() - t0;
    await page.getByText('producto 50').first().scrollIntoViewIfNeeded().catch(() => {});
    const seen = await visibleHas(page, 'producto 50');
    await page.getByText('producto 50').first().click();
    await page.getByRole('button', { name: 'Quitar producto 50' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(300);
    const after = activeTrip(await stored(page));
    const ok = trip.items.length === 50 && seen && after.items.length === 49;
    record({
      id: 'E2E-F3',
      scenario: 'Carrito de 50 productos',
      expected: 'Se pueden registrar, consultar y eliminar al menos 50 productos.',
      obtained: `registrados=${trip.items.length} visibleEl50=${seen} despuésDeQuitar=${after.items.length} tiempo=${addMs}ms`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-f-50'),
    });
    if (!ok) bug('alta', 'El carrito de 50 productos no se pudo completar o consultar', `items=${trip.items.length}`);
    await context.close();
  }

  // ---------- Suite G ----------
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await context.setOffline(true);
    await addPhrase(page, 'leche por 4000');
    const offlineState = await stored(page);
    const offlineText = await bodyText(page);
    await context.setOffline(false);
    const kept = activeTrip(offlineState)?.items?.some((it) => it.name === 'papa');
    record({
      id: 'E2E-G1',
      scenario: 'Pérdida de conectividad durante el registro',
      expected: 'Conserva lo ya guardado y permite seguir o avisar sin perder la papa.',
      obtained: `papa conservada=${kept} items=${activeTrip(offlineState)?.items?.length} texto=${offlineText.replace(/\s+/g, ' ').slice(0, 220)}`,
      status: kept ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-offline'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.getByText(/ideas|receta|ayuda automática|No entendí|caseras/i).first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const text = await bodyText(page);
    const cartKept = (await stored(page)).trips.some((t) => t.items?.some((it) => it.name === 'pollo'));
    record({
      id: 'E2E-G2',
      scenario: 'Fallo del proveedor LLM',
      expected: 'Si el modelo no responde, conserva el carrito, avisa y deja ideas locales.',
      obtained: `carrito=${cartKept} aviso=${/no respondió|caseras|Sin ayuda/i.test(text)} texto=${text.replace(/\s+/g, ' ').slice(0, 240)}`,
      status: cartKept && /caseras|no respondió|Sin ayuda/i.test(text) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-llm'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { content: 'esto no es json' } }) }),
    );
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(2500);
    const text = await bodyText(page);
    const trip = activeTrip(await stored(page));
    const intact = trip?.items?.[0]?.amount === 15000;
    record({
      id: 'E2E-G3',
      scenario: 'Respuesta inválida del LLM',
      expected: 'No cambia la compra. Avisa y conserva el carrito.',
      obtained: `compra intacta=${intact} texto=${text.replace(/\s+/g, ' ').slice(0, 240)}`,
      status: intact ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-llm-invalido'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.abort();
    });
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(5000);
    const trip = activeTrip(await stored(page));
    record({
      id: 'E2E-G4',
      scenario: 'Tiempo de espera agotado',
      expected: 'El carrito sigue y la app no queda bloqueada.',
      obtained: `items=${trip?.items?.length} monto=${trip?.items?.[0]?.amount}`,
      status: trip?.items?.[0]?.amount === 15000 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-timeout'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await page.close();
    const page2 = await context.newPage();
    page2.on('dialog', (d) => d.accept());
    await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page2.getByText('Vas llevando').waitFor({ timeout: 30000 });
    const trip = activeTrip(await stored(page2));
    record({
      id: 'E2E-G5',
      scenario: 'Aplicación cerrada inesperadamente',
      expected: 'Al volver, la papa y el total siguen.',
      obtained: `items=${trip?.items?.length} total=${lineTotal(trip)}`,
      status: trip?.items?.[0]?.name === 'papa' && lineTotal(trip) === 8000 ? 'PASS' : 'FAIL',
      evidence: await shot(page2, 'e2e-g-cierre'),
    });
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
    await page.waitForTimeout(500);
    const trip = activeTrip(await stored(page));
    const papas = trip.items.filter((it) => it.name === 'papa');
    record({
      id: 'E2E-G6',
      scenario: 'Doble pulsación al añadir o finalizar',
      expected: 'Una sola línea de papa. Un solo cierre.',
      obtained: `líneas de papa=${papas.length} items=${trip.items.length}`,
      status: papas.length === 1 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-doble'),
    });
    if (papas.length !== 1) bug('alta', 'La doble pulsación duplicó un producto', `papas=${papas.length}`);
    await closeTrip(page, 8000);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed').length;
    if (closed !== 1) {
      const row = results.at(-1);
      row.status = 'FAIL';
      row.obtained += ` cierres=${closed}`;
      bug('crítica', 'El cierre duplicó la compra', `cerradas=${closed}`);
    }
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
    await page.waitForTimeout(600);
    const trip = activeTrip(await stored(page));
    const text = await bodyText(page);
    record({
      id: 'E2E-G7',
      scenario: 'Respaldo corrupto',
      expected: 'Rechaza la copia y conserva la papa.',
      obtained: `papa=${trip?.items?.[0]?.name} texto=${text.replace(/\s+/g, ' ').slice(0, 240)}`,
      status: trip?.items?.[0]?.name === 'papa' ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-backup'),
    });
    if (trip?.items?.[0]?.name !== 'papa') bug('crítica', 'Un respaldo corrupto borró la compra', text.slice(0, 200));
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await page.getByText('papa').first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('-3');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    const trip = activeTrip(await stored(page));
    const qty = trip.items[0]?.qty;
    record({
      id: 'E2E-G8',
      scenario: 'Cantidades y precios inválidos',
      expected: 'No guarda una cantidad negativa ni pierde el producto válido.',
      obtained: `qty=${qty} amount=${trip.items[0]?.amount} items=${trip.items.length}`,
      status: qty > 0 && trip.items.length === 1 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g-invalido'),
    });
    await context.close();
  }
} catch (err) {
  console.error(err);
  record({
    id: 'E2E-RUN',
    scenario: 'Ejecución de la suite',
    expected: 'La suite termina sin abortar.',
    obtained: String(err && err.stack ? err.stack : err),
    status: 'BLOCKED',
    evidence: 'log de ejecución',
  });
} finally {
  await browser.close();
}

const summary = {
  total: results.length,
  executed: results.filter((r) => r.status !== 'BLOCKED').length,
  pass: results.filter((r) => r.status === 'PASS').length,
  fail: results.filter((r) => r.status === 'FAIL').length,
  blocked: results.filter((r) => r.status === 'BLOCKED').length,
};
summary.approvalPct = summary.total ? Math.round((summary.pass / summary.total) * 10000) / 100 : 0;
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ summary, results, bugs, commands }, null, 2));
console.log(JSON.stringify(summary));
