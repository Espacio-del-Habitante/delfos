/**
 * Reejecución de los 34 escenarios de aceptación sobre la versión remediada.
 * Los criterios de dinero siguen en $0. Los porcentajes visibles usan la política
 * de presentación: presupuesto con hasta 2 decimales y variaciones con 2.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || 'docs/e2e-acceptance/remediation');
const CHROME = '/usr/bin/google-chrome-stable';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function cop(n) {
  return `$${Math.round(n).toLocaleString('es-CO')}`;
}
function record(row) {
  results.push(row);
  console.log(`${row.status} ${row.id} ${row.scenario}`);
  if (row.status !== 'PASS') console.log(`  ${String(row.obtained).slice(0, 500)}`);
}
async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return process.env.E2E_OUT ? file : `docs/e2e-acceptance/remediation/${name}.png`;
}
async function bodyText(page) {
  return page.locator('body').innerText();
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
function paid(trip) {
  const ticket = Number(trip?.receipt?.ticketTotal);
  return Number.isFinite(ticket) && ticket > 0 ? ticket : lineTotal(trip);
}

async function openApp(browser, { width = 390, height = 844, clock, speech } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  });
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.addInitScript(({ initialClock, speechOn }) => {
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
    if (speechOn) {
      class FakeSpeechRecognition {
        start() {
          const transcript = window.__say || '';
          const result = [{ transcript, confidence: 1 }];
          result.isFinal = true;
          const ev = { results: [result], resultIndex: 0 };
          setTimeout(() => {
            this.onresult?.(ev);
            for (const fn of this._l?.result || []) fn(ev);
            this.onend?.({});
            for (const fn of this._l?.end || []) fn({});
          }, 40);
        }
        stop() {}
        abort() {}
        addEventListener(name, fn) {
          this._l = this._l || {};
          (this._l[name] ||= []).push(fn);
        }
        removeEventListener() {}
      }
      window.webkitSpeechRecognition = FakeSpeechRecognition;
      window.SpeechRecognition = FakeSpeechRecognition;
    }
    if (initialClock && !sessionStorage.getItem('e2e-clock')) sessionStorage.setItem('e2e-clock', initialClock);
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
  }, { initialClock: clock || '', speechOn: Boolean(speech) });
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 60000 });
  await freezeClock(page);
  return { context, page };
}
async function setClock(page, iso) {
  await page.evaluate((value) => sessionStorage.setItem('e2e-clock', value), iso);
}
async function freezeClock(page) {
  await page.evaluate(() => {
    const iso = sessionStorage.getItem('e2e-clock');
    if (!iso) return;
    const fixed = Date.parse(iso);
    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixed);
        else super(...args);
      }
      static now() {
        return fixed;
      }
    }
    window.Date = FakeDate;
  });
}
async function startTrip(page, budget) {
  if (await page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
    await page.getByLabel('Presupuesto de este mercado').fill(String(budget));
    await page.getByRole('button', { name: '¡Empezar!' }).click();
    await page.getByText('Vas llevando').waitFor({ timeout: 15000 });
  }
}
async function saveSheet(page) {
  await page.getByRole('dialog').getByText('Listo', { exact: true }).click();
}
async function closeComposer(page) {
  const close = page.getByRole('button', { name: 'Cerrar barra de escritura' });
  if (await close.isVisible().catch(() => false)) await close.click();
}
async function addPhrase(page, phrase, { confirmTotal = true } = {}) {
  const input = page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Agregar producto' }).click();
  }
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(350);
  if (confirmTotal) {
    const confirm = page.getByRole('button', { name: 'El precio era el total' });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
  }
  await page.waitForTimeout(200);
}
async function go(page, label) {
  await page.getByRole('tab', { name: label }).click();
  await page.waitForTimeout(400);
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
  await page.getByText('Compra guardada').waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(350);
}
async function setMonthlyBudget(page, amount) {
  await go(page, 'Cuenta');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const month = page.getByText('Presupuesto del mes').locator('xpath=following::input[1]');
  await month.fill(String(amount));
  await page.getByText('Guardar', { exact: true }).click();
  await page.waitForTimeout(400);
}
async function chooseMonth(page, label) {
  const direct = page.getByRole('button', { name: `Elegir mes ${label}` });
  if (!(await direct.count())) await page.getByRole('button', { name: 'Elegir periodo' }).click();
  await page.getByRole('button', { name: `Elegir mes ${label}` }).click();
  await page.waitForTimeout(300);
}
async function openMonthChip(page, pattern) {
  let chip = page.getByRole('button', { name: pattern });
  if (!(await chip.count())) {
    await page.getByRole('button', { name: 'Elegir periodo' }).click();
    chip = page.getByRole('button', { name: pattern });
    await chip.first().waitFor({ timeout: 3000 }).catch(() => {});
  }
  const found = (await chip.count()) > 0;
  if (found) await chip.first().click();
  await page.waitForTimeout(200);
  return found;
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

try {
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
      const total = lineTotal(activeTrip(await stored(page)));
      const text = await bodyText(page);
      acc.push(`${phrase} → ${total}`);
      if (total !== expected || !text.includes(cop(expected))) ok = false;
    }
    const trip = activeTrip(await stored(page));
    const text = await bodyText(page);
    const pct = (text.match(/(\d+(?:[.,]\d+)?)%\s*utilizado/) || [])[1] || '';
    const pass = ok && trip.items.length === 6 && lineTotal(trip) === 391700 && text.includes('$8.300') && (pct === '97,93' || pct === '97.93');
    record({
      id: 'E2E-01',
      scenario: 'Crear y registrar un mercado real',
      expected: '6 productos, total $391.700, disponible $8.300, 97,93% usado.',
      obtained: `${acc.join(' | ')} pct=${pct} nombres=${trip.items.map((i) => i.name).join(',')}`,
      status: pass ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-01'),
    });

    await addPhrase(page, 'café por 22400');
    const over = activeTrip(await stored(page));
    const overText = await bodyText(page);
    const overPct = (overText.match(/(\d+(?:[.,]\d+)?)%\s*utilizado/) || [])[1] || '';
    const overOk = over.items.length === 7 && lineTotal(over) === 414100 && overText.includes('Te pasaste por $14.100') && (overPct === '103,53' || overPct === '103.53');
    record({
      id: 'E2E-02',
      scenario: 'Superar el presupuesto',
      expected: '7 productos, $414.100, exceso $14.100, 103,53%.',
      obtained: `productos=${over.items.length} total=${lineTotal(over)} pct=${overPct}`,
      status: overOk ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-02'),
    });

    await closeComposer(page);
    await page.getByText(/cafe|café/).first().click();
    await page.getByRole('button', { name: /Quitar cafe/ }).click();
    await confirmAppDialog(page);
    let mid = activeTrip(await stored(page));
    const removed = lineTotal(mid) === 391700 && mid.items.length === 6;
    await page.getByText(/huevos/).first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('3');
    await saveSheet(page);
    await page.waitForTimeout(300);
    mid = activeTrip(await stored(page));
    const eggs = mid.items.find((it) => /huevo/.test(it.name));
    const edited = eggs?.qty === 3 && lineTotal(mid) === 402200;
    await page.getByText(/huevos/).first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('2');
    await saveSheet(page);
    await page.waitForTimeout(300);
    mid = activeTrip(await stored(page));
    const restored = lineTotal(mid) === 391700 && mid.items.length === 6;
    record({
      id: 'E2E-03',
      scenario: 'Eliminar y corregir productos',
      expected: 'Quitar café vuelve a $391.700. Huevos a 3 da $402.200. Volver a 2 restaura $391.700.',
      obtained: `quitar=${removed} editar=${edited} volver=${restored} total=${lineTotal(mid)}`,
      status: removed && edited && restored ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-03'),
    });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    const persisted = activeTrip(await stored(page));
    const persistOk = persisted.items.length === 6 && lineTotal(persisted) === 391700 && persisted.budget === 400000;
    record({
      id: 'E2E-04',
      scenario: 'Persistencia durante la compra',
      expected: 'Tras recargar: 6 productos, $391.700, presupuesto $400.000.',
      obtained: `productos=${persisted.items.length} total=${lineTotal(persisted)} presupuesto=${persisted.budget}`,
      status: persistOk ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-04'),
    });

    await closeTrip(page, 391700);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    await closeComposer(page);
    const fresh = activeTrip(await stored(page));
    await page.getByRole('button', { name: 'Cerrar compra' }).click({ timeout: 3000 }).catch(() => {});
    const stillOne = (await stored(page)).trips.filter((t) => t.status === 'closed').length === 1;
    const closeOk = closed.length === 1 && lineTotal(closed[0]) === 391700 && fresh.items.length === 0 && stillOne;
    record({
      id: 'E2E-05',
      scenario: 'Finalización de compra',
      expected: 'Una compra cerrada de $391.700, carrito nuevo vacío, sin duplicar.',
      obtained: `cerradas=${closed.length} total=${lineTotal(closed[0])} nuevo=${fresh?.items?.length} sigueUna=${stillOne}`,
      status: closeOk ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-05'),
    });
    await context.close();
  }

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
    await startTrip(page, 800000);
    const notes = [];
    let all = true;
    for (const [phrase, expected] of phrases) {
      const before = lineTotal(activeTrip(await stored(page)));
      const input = page.getByPlaceholder('Ej: papa 8 mil');
      if (!(await input.isVisible().catch(() => false))) {
        await page.getByRole('button', { name: 'Agregar producto' }).click();
      }
      await input.fill(phrase);
      await input.press('Enter');
      await page.waitForTimeout(350);
      const confirm = page.getByRole('button', { name: 'El precio era el total' });
      const asked = await confirm.isVisible().catch(() => false);
      if (asked) await confirm.click();
      await page.waitForTimeout(200);
      const trip = activeTrip(await stored(page));
      const delta = lineTotal(trip) - before;
      const added = trip.items.at(-1);
      if (delta !== expected) all = false;
      notes.push(`${phrase} → delta=${delta} preguntó=${asked} ${added?.name} ${added?.qty}${added?.unit} ${added?.amount}`);
    }
    record({
      id: 'E2E-06',
      scenario: 'Interpretación de entradas reales',
      expected: 'Las 8 frases dejan el subtotal pedido.',
      obtained: notes.join(' | '),
      status: all ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-06'),
    });
    await context.close();
  }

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
    const { context, page } = await openApp(browser, { speech: true });
    await startTrip(page, 800000);
    const notes = [];
    let all = true;
    for (const [phrase, expected] of phrases) {
      await page.getByRole('button', { name: 'Agregar producto' }).click();
      const before = lineTotal(activeTrip(await stored(page)));
      await page.evaluate((text) => {
        window.__say = text;
      }, phrase);
      await page.getByRole('button', { name: 'Dictar con la voz' }).click();
      await page.waitForTimeout(700);
      const confirm = page.getByRole('button', { name: 'El precio era el total' });
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      const delta = lineTotal(activeTrip(await stored(page))) - before;
      if (delta !== expected) all = false;
      notes.push(`${phrase} → ${delta}`);
      await closeComposer(page);
    }
    record({
      id: 'E2E-06V',
      scenario: 'Dictado por voz de las entradas reales',
      expected: 'Las mismas frases dictadas producen los mismos subtotales.',
      obtained: notes.join(' | '),
      status: all ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-06v'),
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
      await addPhrase(page, phrase, { confirmTotal: false });
      const text = await bodyText(page);
      const after = activeTrip(await stored(page)).items.length;
      const asked = /total|cada uno|mil|kilo/i.test(text) && after === before;
      if (!asked) ok = false;
      notes.push(`${phrase} → ${before}->${after} preguntó=${asked}`);
    }
    record({
      id: 'E2E-07',
      scenario: 'Entradas ambiguas',
      expected: 'Pide aclaración y no crea un registro sin confirmación.',
      obtained: notes.join(' | '),
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-07'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 400000);
    await addPhrase(page, 'lomo de cerdo 1,055 kg a 25380 el kilo');
    await addPhrase(page, 'bola negra 1,530 kg a 39980 el kilo');
    await addPhrase(page, 'ampolleta 1,095 kg a 35980 el kilo');
    const trip = activeTrip(await stored(page));
    const ok = trip.items[0]?.amount === 26776 && trip.items[1]?.amount === 61169 && trip.items[2]?.amount === 39398 && lineTotal(trip) === 127343;
    record({
      id: 'E2E-08',
      scenario: 'Productos por peso',
      expected: '$26.776, $61.169, $39.398. Total $127.343.',
      obtained: trip.items.map((it) => `${it.name} ${it.qty}${it.unit} ${it.amount}`).join(' | '),
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-08'),
    });
    await context.close();
  }

  const monthApp = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
  const monthPage = monthApp.page;
  await setMonthlyBudget(monthPage, 150000);
  await go(monthPage, 'Mercado');

  async function buyAndClose(phrases, ticket, clock) {
    await setClock(monthPage, clock);
    await monthPage.reload({ waitUntil: 'domcontentloaded' });
    await monthPage.getByText('¿Listos para el mercado?').or(monthPage.getByText('Vas llevando')).first().waitFor({ timeout: 30000 });
    await freezeClock(monthPage);
    await startTrip(monthPage, 150000);
    for (const phrase of phrases) await addPhrase(monthPage, phrase);
    const trip = activeTrip(await stored(monthPage));
    await closeTrip(monthPage, ticket);
    return trip;
  }

  const decPlan = [
    'cubeta de huevos x30 2 cubetas por 33000 en total',
    'tocineta por 10950',
    'chorizo por 12250',
    'salchicha por 10750',
    'mozzarella por 13950',
    'lomo de cerdo 1,055 kg a 25380 el kilo',
  ];
  await buyAndClose(decPlan, 107676, '2026-12-10T17:00:00.000Z');
  const decClosed = (await stored(monthPage)).trips.find((t) => t.status === 'closed' && lineTotal(t) === 107676);
  record({
    id: 'E2E-09',
    scenario: 'Mercado de diciembre',
    expected: 'Compra cerrada por $107.676 con 6 productos.',
    obtained: decClosed ? `total=${lineTotal(decClosed)} items=${decClosed.items.length} closedAt=${decClosed.closedAt}` : 'no cerró',
    status: decClosed && decClosed.items.length === 6 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-09'),
  });

  await buyAndClose(
    ['cubeta de huevos x30 2 cubetas por 36000 en total', 'pechuga de pollo 1,5 kg por 36000 en total', 'arroz de 5 kg 1 paquete por 20700'],
    92700,
    '2027-01-12T17:00:00.000Z',
  );
  await buyAndClose(
    ['cubeta de huevos x30 1 cubeta por 18000 en total', 'cafe 425 g por 22400 en total'],
    40400,
    '2027-01-20T17:00:00.000Z',
  );
  const janClosed = (await stored(monthPage)).trips.filter((t) => t.status === 'closed' && String(t.closedAt || '').startsWith('2027-01'));
  const janSum = janClosed.reduce((s, t) => s + paid(t), 0);
  record({
    id: 'E2E-10',
    scenario: 'Mercados de enero',
    expected: 'Dos compras cerradas: $92.700 y $40.400.',
    obtained: janClosed.map((t) => `${t.closedAt} ${paid(t)}`).join(' | '),
    status: janClosed.length === 2 && janSum === 133100 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-10'),
  });

  await buyAndClose(
    ['cubeta de huevos x30 2 cubetas por 38000 en total', 'pechuga de pollo 2 kg por 46000 en total', 'arroz de 5 kg 1 paquete por 22000'],
    106000,
    '2027-02-14T17:00:00.000Z',
  );
  const febClosed = (await stored(monthPage)).trips.filter((t) => t.status === 'closed' && String(t.closedAt || '').startsWith('2027-02'));
  record({
    id: 'E2E-11',
    scenario: 'Mercado de febrero',
    expected: 'Una compra cerrada por $106.000.',
    obtained: febClosed.map((t) => `${t.closedAt} ${lineTotal(t)}`).join(' | '),
    status: febClosed.length === 1 && lineTotal(febClosed[0]) === 106000 ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-11'),
  });

  await setClock(monthPage, '2027-03-05T17:00:00.000Z');
  await monthPage.reload({ waitUntil: 'domcontentloaded' });
  await monthPage.getByText('Vas llevando').or(monthPage.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
  await freezeClock(monthPage);
  await go(monthPage, 'Estadísticas');
  const monthExpect = [
    ['diciembre de 2026', 107676, 42324, '71,78', 1],
    ['enero de 2027', 133100, 16900, '88,73', 2],
    ['febrero de 2027', 106000, 44000, '70,67', 1],
  ];
  const monthNotes = [];
  let monthsOk = true;
  for (const [label, spend, available, pct, count] of monthExpect) {
    const chip = await openMonthChip(monthPage, new RegExp(`Elegir mes .*${label.split(' ')[0]}`, 'i'));
    if (!chip) monthsOk = false;
    await monthPage.waitForTimeout(300);
    const text = await bodyText(monthPage);
    const ok = text.includes(cop(spend)) && text.includes(cop(available)) && text.includes(pct) && text.includes(`${count} compra`);
    if (!ok) monthsOk = false;
    monthNotes.push(`${label}: gasto=${text.includes(cop(spend))} disponible=${text.includes(cop(available))} pct=${text.includes(pct)} compras=${text.includes(`${count} compra`)}`);
  }
  const marchText = await bodyText(monthPage);
  record({
    id: 'E2E-12',
    scenario: 'Validación del resumen mensual',
    expected: 'Diciembre $107.676 disponible $42.324 71,78%. Enero $133.100 disponible $16.900 88,73%. Febrero $106.000 disponible $44.000 70,67%. Acumulado $346.776.',
    obtained: `${monthNotes.join(' | ')} acumulado=${marchText.includes(cop(346776))}`,
    status: monthsOk && marchText.includes(cop(346776)) ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-12'),
  });

  await monthPage.getByText('Gasto mensual').scrollIntoViewIfNeeded();
  const trendBits = [];
  for (const label of ['dic', 'ene', 'feb']) {
    const point = monthPage.getByRole('button', { name: new RegExp(`Ver gasto de ${label}`, 'i') });
    if (await point.count()) await point.first().click();
    await monthPage.waitForTimeout(200);
    trendBits.push(await bodyText(monthPage));
  }
  const trend = trendBits.join(' ');
  const trendOk = trend.includes(cop(107676)) && trend.includes(cop(133100)) && trend.includes(cop(106000)) && trend.includes(cop(25424)) && trend.includes('23,61') && trend.includes(cop(27100)) && trend.includes('20,36');
  record({
    id: 'E2E-13',
    scenario: 'Evolución del gasto',
    expected: 'Diciembre $107.676, enero $133.100, febrero $106.000. +$25.424 (23,61%) y −$27.100 (20,36%).',
    obtained: (trend.split('Gasto mensual')[1] || trend).replace(/\s+/g, ' ').slice(0, 500),
    status: trendOk ? 'PASS' : 'FAIL',
    evidence: await monthPage.getByText('Gasto mensual').scrollIntoViewIfNeeded().then(() => shot(monthPage, 'e2e-13')),
  });

  await monthPage.getByRole('button', { name: 'Ver todo el historial' }).click();
  await monthPage.waitForTimeout(300);
  const cats = await bodyText(monthPage);
  const catNeed = [cop(267726), cop(13950), cop(42700), cop(22400), cop(346776)];
  record({
    id: 'E2E-14',
    scenario: 'Distribución por categorías',
    expected: 'Proteína $267.726, lácteos $13.950, granos $42.700, bebidas $22.400. Suma $346.776.',
    obtained: catNeed.map((v) => `${v}:${cats.includes(v)}`).join(' '),
    status: catNeed.every((v) => cats.includes(v)) ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-14'),
  });

  await go(monthPage, 'Historial');
  await monthPage.getByLabel('Buscar en historial').fill('huevos');
  await monthPage.getByLabel(/Ver compras de/).first().click();
  const eggSearch = await bodyText(monthPage);
  await monthPage.getByLabel('Volver al historial').click();
    await go(monthPage, 'Estadísticas');
    await monthPage.getByText('Cambios de precio').scrollIntoViewIfNeeded();
    const priceHistoryButton = (pattern) =>
      monthPage.getByText('Cambios de precio', { exact: true })
        .locator('xpath=following::button[@role="button"]')
        .and(monthPage.getByRole('button', { name: pattern }));
    const eggBtn = priceHistoryButton(/Ver historial de .*huevo/i);
    if (await eggBtn.count()) await eggBtn.first().click();
    const eggHist = await bodyText(monthPage);
    const backFromEgg = monthPage.getByRole('button', { name: 'Volver' });
    if (await backFromEgg.count()) await backFromEgg.click();
    const chickenBtn = priceHistoryButton(/Ver historial de .*pechuga/i);
    if (await chickenBtn.count()) await chickenBtn.first().click();
    const chickenHist = await bodyText(monthPage);
    const backFromChicken = monthPage.getByRole('button', { name: 'Volver' });
    if (await backFromChicken.count()) await backFromChicken.click();
    const priceText = `${eggHist} ${chickenHist}`;
  const priceOk = priceText.includes(cop(16500)) && priceText.includes(cop(18000)) && priceText.includes(cop(19000)) && priceText.includes('9,09') && priceText.includes('5,56') && priceText.includes('15,15') && priceText.includes('4,17') && /huevo/i.test(eggSearch);
  record({
    id: 'E2E-15',
    scenario: 'Historial de precios',
    expected: 'Huevos $16.500, $18.000 y $19.000. 9,09%, 5,56% y 15,15%. Pechuga −4,17%.',
    obtained: `busqueda=${/huevo/i.test(eggSearch)} precios=${(priceText.split('Cambios de precio')[1] || priceText).replace(/\s+/g, ' ').slice(0, 500)}`,
    status: priceOk ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-15'),
  });

  await monthPage.getByText('Tu mercado habitual', { exact: true }).scrollIntoViewIfNeeded();
  const idealText = await bodyText(monthPage);
  const threeOk = idealText.includes(cop(94500)) && idealText.includes(cop(38000)) && idealText.includes(cop(34500)) && idealText.includes(cop(22000)) && /3 de 3/.test(idealText) && /2 de 3/.test(idealText);
  record({
    id: 'E2E-17',
    scenario: 'Canasta habitual',
    expected: 'Con 3 meses: huevos 2 × $19.000, pechuga 1,5 kg × $23.000, arroz 1 × $22.000. Total $94.500. Huevos 3/3, pechuga y arroz 2/3.',
    obtained: (idealText.split('Tu mercado habitual')[1] || idealText).replace(/\s+/g, ' ').slice(0, 500),
    status: threeOk ? 'PASS' : 'FAIL',
    evidence: await shot(monthPage, 'e2e-17'),
  });
  await monthApp.context.close();

  async function basketAfter(clocks) {
    const { context, page } = await openApp(browser, { clock: clocks[0] });
    for (const clock of clocks) {
      await setClock(page, clock);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 30000 });
      await freezeClock(page);
      await startTrip(page, 150000);
      await addPhrase(page, 'huevos 2 cubetas por 33000 en total');
      await closeTrip(page, 33000);
    }
    await go(page, 'Estadísticas');
    await page.getByText('Tu mercado habitual', { exact: true }).scrollIntoViewIfNeeded().catch(() => {});
    const text = await bodyText(page);
    await shot(page, clocks.length === 1 ? 'e2e-17-1mes' : 'e2e-17-2meses');
    await context.close();
    return text;
  }
  const one = await basketAfter(['2026-12-10T17:00:00.000Z']);
  const two = await basketAfter(['2026-12-10T17:00:00.000Z', '2027-01-12T17:00:00.000Z']);
  const prev = results.find((r) => r.id === 'E2E-17');
  const oneOk = /3 meses|limitad|hacen falta/i.test(one) && !one.includes(cop(94500));
  const twoOk = /limitad/i.test(two) && !two.includes(cop(94500));
  const basketBit = (text) => (text.split('Tu mercado habitual')[1] || text).replace(/\s+/g, ' ').slice(0, 220);
  prev.obtained = `1 mes: ${basketBit(one)} || 2 meses: ${basketBit(two)} || 3 meses: ${String(prev.obtained).slice(0, 280)}`;
  prev.status = prev.status === 'PASS' && oneOk && twoOk ? 'PASS' : 'FAIL';
  prev.evidence = 'docs/e2e-acceptance/remediation/e2e-17.png, e2e-17-1mes.png, e2e-17-2meses.png';

  {
    const { context, page } = await openApp(browser, { clock: '2027-01-08T17:00:00.000Z' });
    await startTrip(page, 150000);
    await addPhrase(page, 'cafe 500 g por 20000 en total');
    await closeTrip(page, 20000);
    await setClock(page, '2027-02-08T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
    await startTrip(page, 150000);
    await addPhrase(page, 'cafe 1 kg por 38000 en total');
    await closeTrip(page, 38000);
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
    await go(page, 'Estadísticas');
    await page.getByText('Cambios de precio').scrollIntoViewIfNeeded().catch(() => {});
    const text = await bodyText(page);
    const ok = text.includes(cop(40000)) && text.includes(cop(38000)) && (text.includes('-5%') || text.includes('-5,00%') || text.includes('−5%') || text.includes('−5,00%'));
    record({
      id: 'E2E-16',
      scenario: 'Comparación entre presentaciones',
      expected: 'Café 500 g = $40.000/kg y café 1 kg = $38.000/kg. Variación −5%.',
      obtained: (text.split('Cambios de precio')[1] || text).replace(/\s+/g, ' ').slice(0, 400),
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-16'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser, { clock: '2026-12-18T17:00:00.000Z' });
    await startTrip(page, 200000);
    for (const phrase of decPlan) await addPhrase(page, phrase);
    await closeTrip(page, 110000);
    await go(page, 'Estadísticas');
    const initialStats = await bodyText(page);
    await page.getByRole('button', { name: 'Cómo se calculan los porcentajes', exact: true }).click();
    const stats = await bodyText(page);
    const closed = (await stored(page)).trips.find((t) => t.status === 'closed');
    const ok = lineTotal(closed) === 107676 && Number(closed.receipt?.ticketTotal) === 110000 && initialStats.includes(cop(2324)) && /no se reparten/i.test(stats);
    record({
      id: 'E2E-18',
      scenario: 'Conciliación',
      expected: 'Gasto real $110.000, detallado $107.676, diferencia $2.324 fuera de las categorías.',
      obtained: `detallado=${lineTotal(closed)} ticket=${closed?.receipt?.ticketTotal} stats=${stats.replace(/\s+/g, ' ').slice(0, 280)}`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-18'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser, { clock: '2026-12-10T17:00:00.000Z' });
    await setMonthlyBudget(page, 150000);
    await go(page, 'Mercado');
    const plan = [
      ['2026-12-10T17:00:00.000Z', decPlan, 107676],
      ['2027-01-12T17:00:00.000Z', ['cubeta de huevos x30 2 cubetas por 36000 en total', 'pechuga de pollo 1,5 kg por 36000 en total', 'arroz de 5 kg 1 paquete por 20700'], 92700],
      ['2027-01-20T17:00:00.000Z', ['cubeta de huevos x30 1 cubeta por 18000 en total', 'cafe 425 g por 22400 en total'], 40400],
      ['2027-02-14T17:00:00.000Z', ['cubeta de huevos x30 2 cubetas por 38000 en total', 'pechuga de pollo 2 kg por 46000 en total', 'arroz de 5 kg 1 paquete por 22000'], 106000],
    ];
    for (const [clock, phrases, ticket] of plan) {
      await setClock(page, clock);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
      await freezeClock(page);
      await startTrip(page, 150000);
      for (const phrase of phrases) await addPhrase(page, phrase);
      await closeTrip(page, ticket);
    }
    await setClock(page, '2027-02-20T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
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

    // La compra de $50.000 se cerró para poder seguir. Se reabre el escenario dejando una compra abierta nueva.
    await go(page, 'Mercado');
    await startTrip(page, 150000);
    await addPhrase(page, 'compra abierta por 50000 en total');

    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
    await go(page, 'Estadísticas');
    const stats = await bodyText(page);
    const state = await stored(page);
    const valid = state.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats);
    const validPaid = valid.reduce((s, t) => s + paid(t), 0);
    const open = activeTrip(state);
    record({
      id: 'E2E-19',
      scenario: 'Exclusión de compras inválidas',
      expected: 'Abierta $50.000, prueba $25.000 y anulada $10.000. El gasto histórico sigue en $346.776.',
      obtained: `válido=${validPaid} abierta=${lineTotal(open)} pantalla=${stats.includes(cop(346776))}`,
      status: validPaid === 346776 && lineTotal(open) === 50000 && stats.includes(cop(346776)) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-19'),
    });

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
    await openMonthChip(page, /Elegir mes .*enero/i);
    await page.waitForTimeout(300);
    const after = await bodyText(page);
    const state2 = await stored(page);
    const janValid = state2.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats && String(t.closedAt).startsWith('2027-01'));
    const janPaid = janValid.reduce((s, t) => s + paid(t), 0);
    const allPaid = state2.trips.filter((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats).reduce((s, t) => s + paid(t), 0);
    record({
      id: 'E2E-20',
      scenario: 'Actualización después de anular una compra',
      expected: 'Enero $92.700, disponible $57.300, 1 compra. Acumulado $306.376.',
      obtained: `anulada=${voided} enero=${janPaid} compras=${janValid.length} acumulado=${allPaid} pantallaEnero=${after.includes(cop(92700))} disponible=${after.includes(cop(57300))} acumuladoVisible=${after.includes(cop(306376))}`,
      status: voided && janPaid === 92700 && janValid.length === 1 && allPaid === 306376 && after.includes(cop(92700)) && after.includes(cop(57300)) && after.includes(cop(306376)) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-20'),
    });
    await context.close();
  }

  {
    const real = path.resolve('fixtures/mercapp-backup-2026-12-05.json');
    record({
      id: 'E2E-21',
      scenario: 'Restauración del respaldo histórico',
      expected: '1 compra, 35 productos, ticket $651.960, detallado $532.673, diferencia $119.287.',
      obtained: fs.existsSync(real)
        ? 'El archivo real está presente y debe restaurarse.'
        : 'No está el archivo real mercapp-backup-2026-12-05.json. La búsqueda en el repositorio y en GitHub no lo encontró.',
      status: fs.existsSync(real) ? 'FAIL' : 'BLOCKED',
      evidence: 'fixtures/mercapp-backup-2026-12-05.reconstruction.json',
    });
  }

  {
    const { context, page } = await openApp(browser, { clock: '2027-01-01T04:59:59.000Z' });
    await startTrip(page, 100000);
    await addPhrase(page, 'pan por 5000');
    await closeTrip(page, 5000);
    await setClock(page, '2027-01-01T05:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
    await startTrip(page, 100000);
    await addPhrase(page, 'leche por 4000');
    await closeTrip(page, 4000);
    await go(page, 'Historial');
    const hist = await bodyText(page);
    await setClock(page, '2027-03-05T17:00:00.000Z');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').or(page.getByText('¿Listos para el mercado?')).first().waitFor({ timeout: 30000 });
    await freezeClock(page);
    await go(page, 'Estadísticas');
    const march = await bodyText(page);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    const decOk = closed.some((t) => String(t.closedAt).startsWith('2027-01-01T04:59:59'));
    const janOk = closed.some((t) => String(t.closedAt).startsWith('2027-01-01T05:00:00'));
    const historyOk = /1.*ene.*2027/i.test(hist) && /31.*dic.*2026/i.test(hist);
    const febVisible = await openMonthChip(page, /Elegir mes .*febrero/i);
    await page.waitForTimeout(250);
    const febText = await bodyText(page);
    const emptyOk = febVisible && /no tiene compras|no hay tendencia/i.test(febText) && !/-100%/.test(febText) && /sigue en curso|todavía no termina|no tiene compras|no hay tendencia/i.test(march) && !/-100%/.test(march);
    record({
      id: 'E2E-22',
      scenario: 'Límites de fechas',
      expected: 'El cierre de las 04:59:59Z cae en diciembre y el de las 05:00:00Z en enero. El historial usa la fecha de cierre. Un mes vacío no se muestra como −100%.',
      obtained: `cierres=${closed.map((t) => t.closedAt).join(',')} historial=${hist.replace(/\s+/g, ' ').slice(0, 220)} febreroElegible=${febVisible} febrero=${febText.replace(/\s+/g, ' ').slice(0, 180)} marzo=${march.replace(/\s+/g, ' ').slice(0, 180)}`,
      status: decOk && janOk && historyOk && emptyOk ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-22'),
    });
    await context.close();
  }

  {
    const notes = [];
    let ok = true;
    for (const width of [320, 375, 430]) {
      const { context, page } = await openApp(browser, { width, height: 720 });
      await startTrip(page, 200000);
      await addPhrase(page, 'papa 2 kg por 8000 en total');
      const closeVisible = await page.getByRole('button', { name: 'Cerrar compra' }).isVisible().catch(() => false);
      const alertBox = await page.locator('[role="alert"]').boundingBox().catch(() => null);
      const clipped = alertBox ? alertBox.x < 0 || alertBox.x + alertBox.width > width + 1 : false;
      await shot(page, `e2e-f-${width}-barra`);
      await closeComposer(page);
      await page.getByText(/papa/).first().click();
      await page.getByLabel('Cantidad (admite decimales)').fill('3');
      await saveSheet(page);
      const edited = activeTrip(await stored(page)).items[0]?.qty === 3;
      for (const label of ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta']) {
        const box = await page.getByRole('tab', { name: label }).boundingBox();
        if (!box || box.height < 44 || box.width < 44) ok = false;
      }
      if (!closeVisible || clipped || !edited) ok = false;
      notes.push(`${width}: cierreVisible=${closeVisible} avisoRecortado=${clipped} edicion=${edited}`);
      await shot(page, `e2e-f-${width}`);
      await context.close();
    }
    record({
      id: 'E2E-F1',
      scenario: 'Experiencia en 320, 375 y 430 px',
      expected: 'Registrar, corregir, navegar y mantener Cerrar compra visible con la barra abierta, sin recortar el aviso.',
      obtained: notes.join(' | '),
      status: ok ? 'PASS' : 'FAIL',
      evidence: 'docs/e2e-acceptance/remediation/e2e-f-320.png',
    });
  }

  record({
    id: 'E2E-F2',
    scenario: 'Versión nativa',
    expected: 'Repetir los flujos en la app nativa si la plataforma objetivo lo permite.',
    obtained: 'La plataforma de esta validación es web. No hay /dev/kvm, adb ni emulador Android o iOS.',
    status: 'BLOCKED',
    evidence: 'entorno Linux sin emulador',
  });

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 500000);
    for (let i = 1; i <= 50; i++) await addPhrase(page, `producto ${i} por ${1000 + i}`);
    const trip = activeTrip(await stored(page));
    await page.getByText('producto 50').first().scrollIntoViewIfNeeded().catch(() => {});
    const seen = await page.getByText('producto 50').first().isVisible().catch(() => false);
    record({
      id: 'E2E-F3',
      scenario: 'Carrito de 50 productos',
      expected: 'Registrar y consultar al menos 50 productos.',
      obtained: `registrados=${trip.items.length} visible50=${seen} nombres=${trip.items.slice(0, 3).map((i) => i.name).join(',')}`,
      status: trip.items.length === 50 && seen ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-f-50'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await context.setOffline(true);
    await addPhrase(page, 'leche por 4000');
    const trip = activeTrip(await stored(page));
    record({
      id: 'E2E-G1',
      scenario: 'Pérdida de conectividad',
      expected: 'Conservar datos y permitir seguir.',
      obtained: `total=${lineTotal(trip)} items=${trip.items.length}`,
      status: trip.items.length === 2 && lineTotal(trip) === 12000 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g1'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    const recovered = await page.getByText(/no respondió|ideas caseras|se enredó|No pude/i).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    const amount = activeTrip(await stored(page))?.items?.[0]?.amount;
    const text = await bodyText(page);
    record({
      id: 'E2E-G2',
      scenario: 'Fallo del proveedor LLM',
      expected: 'Conservar el carrito, comunicar el fallo y permitir seguir.',
      obtained: `recuperó=${recovered} amount=${amount} texto=${text.replace(/\s+/g, ' ').slice(0, 280)}`,
      status: recovered && amount === 15000 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g2'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { content: 'esto no es json' } }) }));
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    const recovered = await page.getByText(/se enredó|ideas caseras|no respondió/i).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    const amount = activeTrip(await stored(page))?.items?.[0]?.amount;
    record({
      id: 'E2E-G3',
      scenario: 'Respuesta inválida del LLM',
      expected: 'Conservar datos y no romper el flujo.',
      obtained: `recuperó=${recovered} amount=${amount} texto=${(await bodyText(page)).replace(/\s+/g, ' ').slice(0, 220)}`,
      status: recovered && amount === 15000 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g3'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', () => {});
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    const recovered = await page.getByText(/no respondió|ideas caseras|se enredó|tardó|demor/i).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    const ms = Date.now() - t0;
    const amount = activeTrip(await stored(page))?.items?.[0]?.amount;
    record({
      id: 'E2E-G4',
      scenario: 'Tiempo de espera agotado',
      expected: 'Recuperar el flujo sin bloquear el carrito. La espera debe ser menor que los 90 s anteriores.',
      obtained: `recuperó=${recovered} ms=${ms} amount=${amount} texto=${(await bodyText(page)).replace(/\s+/g, ' ').slice(0, 220)}`,
      status: recovered && amount === 15000 && ms < 20000 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g4'),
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
      scenario: 'Cierre inesperado',
      expected: 'No perder la compra abierta.',
      obtained: `total=${lineTotal(trip)}`,
      status: lineTotal(trip) === 8000 ? 'PASS' : 'FAIL',
      evidence: await shot(page2, 'e2e-g5'),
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
    await page.waitForTimeout(400);
    const afterAdd = activeTrip(await stored(page));
    await closeTrip(page, 8000);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    record({
      id: 'E2E-G6',
      scenario: 'Doble pulsación',
      expected: 'No duplicar el producto ni la compra cerrada.',
      obtained: `items=${afterAdd.items.length} total=${lineTotal(afterAdd)} cerradas=${closed.length}`,
      status: afterAdd.items.length === 1 && lineTotal(afterAdd) === 8000 && closed.length === 1 ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g6'),
    });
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
    const trip = activeTrip(await stored(page));
    const text = await bodyText(page);
    record({
      id: 'E2E-G7',
      scenario: 'Respaldo corrupto',
      expected: 'Conservar los datos y comunicar el error.',
      obtained: `total=${lineTotal(trip)} texto=${text.replace(/\s+/g, ' ').slice(0, 180)}`,
      status: lineTotal(trip) === 8000 && /no se entiende/i.test(text) ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g7'),
    });
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await closeComposer(page);
    await page.getByText(/papa/).first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('-3');
    await saveSheet(page);
    await page.waitForTimeout(300);
    const qtyText = await bodyText(page);
    const afterQty = activeTrip(await stored(page)).items[0];
    if (!(await page.getByLabel('Cantidad (admite decimales)').isVisible().catch(() => false))) {
      await page.getByText(/papa/).first().click();
    }
    await page.getByLabel('Precio total').fill('0');
    await saveSheet(page);
    await page.waitForTimeout(300);
    const afterPrice = activeTrip(await stored(page)).items[0];
    const priceText = await bodyText(page);
    const ok = afterQty.qty === 1 && afterQty.amount === 8000 && afterPrice.amount === 8000 && /no cuadra/i.test(`${qtyText} ${priceText}`);
    record({
      id: 'E2E-G8',
      scenario: 'Cantidades y precios inválidos',
      expected: 'Rechazar -3 y el precio 0, conservar papa en $8.000 y comunicar el error.',
      obtained: `qty=${afterQty.qty} amount=${afterQty.amount} precio=${afterPrice.amount} aviso=${/no cuadra/i.test(`${qtyText} ${priceText}`)}`,
      status: ok ? 'PASS' : 'FAIL',
      evidence: await shot(page, 'e2e-g8'),
    });
    await context.close();
  }
} catch (err) {
  record({
    id: 'RUN',
    scenario: 'Ejecución',
    expected: 'Terminar los 34 escenarios',
    obtained: String(err?.stack || err),
    status: 'FAIL',
    evidence: '',
  });
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
const blocked = results.filter((r) => r.status === 'BLOCKED').length;
const summary = {
  defined: 34,
  recorded: results.filter((r) => r.id !== 'RUN').length,
  passed,
  failed,
  blocked,
  approval: `${((passed / 34) * 100).toFixed(2).replace('.', ',')}%`,
  results,
};
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ passed, failed, blocked, approval: summary.approval, recorded: summary.recorded }));
await browser.close();
