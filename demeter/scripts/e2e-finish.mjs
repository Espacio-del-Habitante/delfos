/**
 * Cierre de la validación E2E: fechas, carrito largo, UX y resiliencia.
 * Cada contexto usa almacenamiento vacío.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8081/';
const OUT = path.resolve('docs/e2e-acceptance');
const notes = { commands: ['node scripts/e2e-finish.mjs'] };
fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return `docs/e2e-acceptance/${name}.png`;
}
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

async function openApp(browser, { width = 390, height = 844 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  });
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.addInitScript(() => {
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 45000 });
  return { context, page };
}
async function freeze(page, iso) {
  await page.evaluate((fixedIso) => {
    const fixed = Date.parse(fixedIso);
    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...args) {
        if (!args.length) super(fixed);
        else super(...args);
      }
      static now() {
        return fixed;
      }
    }
    window.Date = FakeDate;
  }, iso);
}
async function go(page, label) {
  await page.getByRole('tab', { name: label }).click();
  await page.waitForTimeout(350);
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
  if (!(await input.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Agregar producto' }).click();
  }
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(280);
}
async function closeTrip(page, ticket) {
  await closeComposer(page);
  await page.getByRole('button', { name: 'Cerrar compra' }).click();
  await page.getByText('Cerrar la compra').waitFor();
  await page.getByPlaceholder('Lo que marcó la caja').fill(String(ticket));
  await page.getByRole('button', { name: 'Cerrar y guardar la compra' }).click();
  await page.waitForTimeout(400);
}

function contrastRatio(fg, bg) {
  const lum = (rgb) => {
    const c = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const a = lum(fg);
  const b = lum(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}
function parseRgb(value) {
  const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--no-sandbox'],
});

try {
  // E2E-22: congelar el reloj después del arranque, justo en el límite de Bogotá.
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 100000);
    await addPhrase(page, 'pan por 5000');
    await freeze(page, '2027-01-01T04:59:59.000Z');
    await closeTrip(page, 5000);
    await startTrip(page, 100000);
    await addPhrase(page, 'leche por 4000');
    await freeze(page, '2027-01-01T05:00:00.000Z');
    await closeTrip(page, 4000);
    const closed = (await stored(page)).trips
      .filter((t) => t.status === 'closed')
      .map((t) => ({ closedAt: t.closedAt, createdAt: t.createdAt, ticket: t.receipt?.ticketTotal }));
    await freeze(page, '2026-12-20T17:00:00.000Z');
    await go(page, 'Estadísticas');
    const dec = await bodyText(page);
    await page.getByText('Gasto mensual').scrollIntoViewIfNeeded().catch(() => {});
    const decShot = await shot(page, 'e2e-22-diciembre');
    await freeze(page, '2027-01-15T17:00:00.000Z');
    await go(page, 'Mercado');
    await go(page, 'Estadísticas');
    const jan = await bodyText(page);
    const janShot = await shot(page, 'e2e-22-enero');
    await freeze(page, '2027-02-10T17:00:00.000Z');
    await go(page, 'Mercado');
    await go(page, 'Estadísticas');
    const feb = await bodyText(page);
    const febShot = await shot(page, 'e2e-22-febrero');
    await freeze(page, '2027-03-10T17:00:00.000Z');
    await go(page, 'Mercado');
    await go(page, 'Estadísticas');
    const mar = await bodyText(page);
    const marShot = await shot(page, 'e2e-22-marzo');
    await go(page, 'Historial');
    const history = await bodyText(page);
    notes.e22 = {
      closed,
      dec: dec.slice(0, 420),
      jan: jan.slice(0, 420),
      feb: feb.slice(0, 420),
      mar: mar.slice(0, 420),
      history: history.slice(0, 420),
      shots: [decShot, janShot, febShot, marShot],
    };
    await context.close();
  }

  // Carrito de 50 productos: consultar por búsqueda y quitar uno.
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 500000);
    const t0 = Date.now();
    for (let i = 1; i <= 50; i++) await addPhrase(page, `producto ${i} por ${1000 + i}`);
    await closeComposer(page);
    const before = activeTrip(await stored(page));
    await page.getByRole('button', { name: 'Buscar en tu carrito' }).click();
    await page.getByLabel('Nombre del producto').fill('producto 50');
    await page.waitForTimeout(300);
    const seen = (await bodyText(page)).includes('producto 50');
    const searchShot = await shot(page, 'e2e-f-50');
    await page.getByText('producto 50', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Quitar producto 50' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(400);
    const after = activeTrip(await stored(page));
    notes.fifty = {
      count: before?.items?.length || 0,
      seen,
      after: after?.items?.length || 0,
      stillThere: (after?.items || []).some((i) => i.name === 'producto 50'),
      ms: Date.now() - t0,
      shot: searchShot,
    };
    await context.close();
  }

  // Suite F: criterios de control, contraste y línea base.
  {
    const ux = [];
    for (const width of [320, 375, 430]) {
      const { context, page } = await openApp(browser, { width, height: 720 });
      const addStart = Date.now();
      let addClicks = 0;
      await startTrip(page, 200000);
      addClicks += 2;
      await addPhrase(page, 'papa 2 kg por 8000 en total');
      addClicks += 3;
      await closeComposer(page);
      const addMs = Date.now() - addStart;
      const budgetStart = Date.now();
      const budgetText = await bodyText(page);
      const budgetVisible = budgetText.includes('Te quedan') || budgetText.includes('Presupuesto');
      const budgetMs = Date.now() - budgetStart;
      const editStart = Date.now();
      await page.getByText('papa 2 kg', { exact: true }).first().click();
      await page.getByLabel('Cantidad (admite decimales)').fill('3');
      await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
      await page.waitForTimeout(300);
      const editMs = Date.now() - editStart;
      const edited = activeTrip(await stored(page))?.items?.[0]?.qty === 3;
      const closeVisibleWithComposer = await (async () => {
        await page.getByRole('button', { name: 'Agregar producto' }).click();
        const visible = await page.getByRole('button', { name: 'Cerrar compra' }).isVisible().catch(() => false);
        await closeComposer(page);
        return visible;
      })();
      const sizes = {};
      for (const name of ['Agregar producto', 'Cerrar compra']) {
        const box = await page.getByRole('button', { name }).boundingBox();
        sizes[name] = box ? { w: Math.round(box.width), h: Math.round(box.height) } : null;
      }
      for (const label of ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta']) {
        const box = await page.getByRole('tab', { name: label }).boundingBox();
        sizes[label] = box ? { w: Math.round(box.width), h: Math.round(box.height) } : null;
      }
      const colors = await page.evaluate(() => {
        const pick = (el) => {
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { color: cs.color, bg: cs.backgroundColor, text: (el.textContent || '').trim().slice(0, 40) };
        };
        const nodes = [...document.querySelectorAll('div,span,p')];
        const total = nodes.find((n) => (n.textContent || '').trim() === 'Vas llevando');
        const left = nodes.find((n) => (n.textContent || '').includes('Te quedan'));
        return { total: pick(total), left: pick(left) };
      });
      const ratios = {};
      for (const [key, sample] of Object.entries(colors)) {
        const fg = parseRgb(sample?.color);
        const bg = parseRgb(sample?.bg);
        ratios[key] = fg && bg && sample.bg !== 'rgba(0, 0, 0, 0)' ? Number(contrastRatio(fg, bg).toFixed(2)) : null;
      }
      const closeStart = Date.now();
      await closeTrip(page, 12000);
      const closeMs = Date.now() - closeStart;
      const closed = (await stored(page)).trips.filter((t) => t.status === 'closed').length;
      const monthStart = Date.now();
      await go(page, 'Estadísticas');
      const stats = await bodyText(page);
      const monthMs = Date.now() - monthStart;
      const monthSelectable = /diciembre|enero|febrero|Elegir mes|selector/i.test(stats) && stats.includes('107');
      ux.push({
        width,
        addMs,
        addClicks,
        editMs,
        budgetMs,
        closeMs,
        monthMs,
        budgetVisible,
        edited,
        closed,
        technical: /\b(qty|closed|open)\b/.test(stats + budgetText),
        closeVisibleWithComposer,
        sizes,
        ratios,
        previousMonthReachable: monthSelectable,
        stats: stats.slice(0, 180),
        shot: await shot(page, `e2e-f-${width}-cierre`),
      });
      await context.close();
    }
    notes.ux = ux;
  }

  // G1 sin conexión
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await closeComposer(page);
    await context.setOffline(true);
    let offlineError = null;
    try {
      await addPhrase(page, 'leche por 4000');
      await closeComposer(page);
    } catch (e) {
      offlineError = String(e.message || e);
    }
    const trip = activeTrip(await stored(page));
    notes.offline = {
      names: (trip?.items || []).map((i) => i.name),
      total: lineTotal(trip),
      offlineError,
      text: (await bodyText(page)).slice(0, 240),
      shot: await shot(page, 'e2e-g-offline'),
    };
    await context.setOffline(false);
    await context.close();
  }

  // G2 fallo del proveedor local
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.getByText('Ideas caseras del carrito').or(page.getByText('ayuda automática')).first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    notes.llm = {
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 320),
      shot: await shot(page, 'e2e-g-llm'),
    };
    await context.close();
  }

  // G3 respuesta inválida
  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: { content: 'esto no es json' } }),
      }),
    );
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(4000);
    notes.llmBad = {
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 280),
      shot: await shot(page, 'e2e-g-llm-invalido'),
    };
    await context.close();
  }

  // G4 tiempo de espera: la petición no responde. El cliente corta a 45 s y reintenta una vez.
  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', () => {});
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.getByText('Ideas caseras del carrito').or(page.getByText('se enredó')).or(page.getByText('tard')).first().waitFor({ timeout: 110000 }).catch(() => {});
    notes.timeout = {
      ms: Date.now() - t0,
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 280),
      shot: await shot(page, 'e2e-g-timeout'),
    };
    await context.close();
  }

  // G5 cierre inesperado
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
    notes.crash = {
      name: trip?.items?.[0]?.name,
      total: lineTotal(trip),
      text: (await bodyText(page2)).slice(0, 180),
      shot: await shot(page2, 'e2e-g-cierre'),
    };
    await context.close();
  }

  // G6 doble pulsación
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
    await closeComposer(page);
    await page.getByRole('button', { name: 'Cerrar compra' }).click();
    await page.getByPlaceholder('Lo que marcó la caja').fill('8000');
    const save = page.getByRole('button', { name: 'Cerrar y guardar la compra' });
    await save.click();
    await save.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(500);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    notes.dbl = {
      papas: (afterAdd?.items || []).filter((i) => i.name === 'papa').length,
      closed: closed.length,
      tickets: closed.map((t) => t.receipt?.ticketTotal),
      shot: await shot(page, 'e2e-g-doble'),
    };
    await context.close();
  }

  // G7 respaldo corrupto
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await closeComposer(page);
    await go(page, 'Cuenta');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.getByPlaceholder('Pega aquí el texto de la copia').fill('{esto no es un respaldo');
    await page.getByRole('button', { name: 'Recuperar copia pegada' }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(600);
    const trip = activeTrip(await stored(page));
    notes.backup = {
      name: trip?.items?.[0]?.name,
      amount: trip?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 280),
      shot: await shot(page, 'e2e-g-backup'),
    };
    await context.close();
  }

  // G8 cantidades y precios inválidos
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'papa por 8000');
    await closeComposer(page);
    await page.getByText('papa', { exact: true }).first().click();
    await page.getByLabel('Cantidad (admite decimales)').fill('-3');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    const afterQty = activeTrip(await stored(page))?.items?.[0];
    const qtyText = await bodyText(page);
    await page.getByText('papa', { exact: true }).first().click();
    await page.getByLabel('Precio total').fill('0');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    const afterPrice = activeTrip(await stored(page))?.items?.[0];
    notes.invalid = {
      qty: afterQty?.qty,
      amountAfterQty: afterQty?.amount,
      qtyMessage: qtyText.slice(0, 220),
      priceAmount: afterPrice?.amount,
      priceQty: afterPrice?.qty,
      text: (await bodyText(page)).slice(0, 220),
      shot: await shot(page, 'e2e-g-invalido'),
    };
    await context.close();
  }
} catch (err) {
  notes.error = String(err && err.stack ? err.stack : err);
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT, 'finish.json'), JSON.stringify(notes, null, 2));
console.log(notes.error || JSON.stringify({ e22: notes.e22?.closed, fifty: notes.fifty, dbl: notes.dbl, invalid: notes.invalid, timeoutMs: notes.timeout?.ms }, null, 2));
