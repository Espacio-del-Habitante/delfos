/**
 * Continúa la validación: carrito de 50 nombres distintos, UX y resiliencia.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8081/';
const OUT = path.resolve('docs/e2e-acceptance');
const prev = JSON.parse(fs.readFileSync(path.join(OUT, 'finish.json'), 'utf8'));
const notes = { e22: prev.e22, commands: ['node scripts/e2e-finish.mjs', 'node scripts/e2e-rest.mjs'] };

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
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
  const context = await browser.newContext({ viewport: { width, height }, locale: 'es-CO', timezoneId: 'America/Bogota' });
  const page = await context.newPage();
  await acceptAppConfirm(page);
  await page.addInitScript(() => localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed'));
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByText('¿Listos para el mercado?').or(page.getByText('Vas llevando')).first().waitFor({ timeout: 45000 });
  return { context, page };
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
  if (!(await input.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Agregar producto' }).click();
  await input.fill(phrase);
  await input.press('Enter');
  await page.waitForTimeout(220);
  const confirm = page.getByRole('button', { name: 'El precio era el total' });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
}
async function closeTrip(page, ticket) {
  await closeComposer(page);
  await page.getByRole('button', { name: 'Cerrar compra' }).click();
  await page.getByText('Cerrar la compra').waitFor();
  await page.getByPlaceholder('Lo que marcó la caja').fill(String(ticket));
  await page.getByRole('button', { name: 'Cerrar y guardar la compra' }).click();
  await page.waitForTimeout(400);
}
function itemName(i) {
  const a = String.fromCharCode(97 + Math.floor(i / 26));
  const b = String.fromCharCode(97 + (i % 26));
  return `item${a}${b}`;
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
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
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
  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 500000);
    const t0 = Date.now();
    for (let i = 0; i < 50; i++) await addPhrase(page, `${itemName(i)} por ${2000 + i}`);
    await closeComposer(page);
    const before = activeTrip(await stored(page));
    const target = itemName(49);
    await page.getByRole('button', { name: 'Buscar en tu carrito' }).click();
    await page.getByLabel('Nombre del producto').fill(target);
    await page.waitForTimeout(300);
    const seen = (await bodyText(page)).includes(target);
    const searchShot = await shot(page, 'e2e-f-50');
    await page.getByText(target, { exact: true }).first().click();
    await page.getByRole('button', { name: `Quitar ${target}` }).click();
    await confirmAppDialog(page);
    await page.waitForTimeout(400);
    const after = activeTrip(await stored(page));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Vas llevando').waitFor({ timeout: 30000 });
    const reloaded = activeTrip(await stored(page));
    notes.fifty = {
      count: before?.items?.length || 0,
      names: (before?.items || []).map((i) => i.name),
      seen,
      after: after?.items?.length || 0,
      stillThere: (after?.items || []).some((i) => i.name === target),
      reloaded: reloaded?.items?.length || 0,
      ms: Date.now() - t0,
      shot: searchShot,
    };
    await context.close();
  }

  {
    const ux = [];
    for (const width of [320, 375, 430]) {
      const { context, page } = await openApp(browser, { width, height: 720 });
      const addStart = Date.now();
      await startTrip(page, 200000);
      await addPhrase(page, 'papa 2 kg por 8000 en total');
      await closeComposer(page);
      const addMs = Date.now() - addStart;
      const budgetStart = Date.now();
      const budgetText = await bodyText(page);
      const budgetVisible = /Te quedan|Te queda poco|Presupuesto/.test(budgetText);
      const budgetMs = Date.now() - budgetStart;
      const editStart = Date.now();
      await page.getByText('papa 2 kg', { exact: true }).first().click();
      await page.getByLabel('Cantidad (admite decimales)').fill('3');
      await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
      await page.waitForTimeout(300);
      const editMs = Date.now() - editStart;
      const edited = activeTrip(await stored(page))?.items?.[0]?.qty === 3;
      await page.getByRole('button', { name: 'Agregar producto' }).click();
      const closeVisibleWithComposer = await page.getByRole('button', { name: 'Cerrar compra' }).isVisible().catch(() => false);
      await closeComposer(page);
      const sizes = {};
      for (const name of ['Agregar producto', 'Cerrar compra']) {
        const box = await page.getByRole('button', { name }).boundingBox();
        sizes[name] = box ? { w: Math.round(box.width), h: Math.round(box.height) } : null;
      }
      for (const label of ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta']) {
        const box = await page.getByRole('tab', { name: label }).boundingBox();
        sizes[label] = box ? { w: Math.round(box.width), h: Math.round(box.height) } : null;
        await go(page, label);
      }
      await go(page, 'Mercado');
      const colors = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('div,span')];
        const left = nodes.find((n) => (n.textContent || '').includes('Te quedan') && (n.textContent || '').length < 40);
        if (!left) return null;
        const cs = getComputedStyle(left);
        let bg = cs.backgroundColor;
        let el = left;
        while (el && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
          el = el.parentElement;
          if (!el) break;
          bg = getComputedStyle(el).backgroundColor;
        }
        return { color: cs.color, bg, text: left.textContent.trim() };
      });
      const fg = parseRgb(colors?.color);
      const bg = parseRgb(colors?.bg);
      const ratio = fg && bg ? Number(contrastRatio(fg, bg).toFixed(2)) : null;
      const closeStart = Date.now();
      const ticket = activeTrip(await stored(page));
      await closeTrip(page, lineTotal(ticket) || 8000);
      const closeMs = Date.now() - closeStart;
      const closed = (await stored(page)).trips.filter((t) => t.status === 'closed').length;
      const monthStart = Date.now();
      await go(page, 'Estadísticas');
      const stats = await bodyText(page);
      const monthMs = Date.now() - monthStart;
      ux.push({
        width,
        addMs,
        editMs,
        budgetMs,
        closeMs,
        monthMs,
        budgetVisible,
        edited,
        closed,
        technical: /\b(qty|closed|open)\b/.test(`${stats} ${budgetText}`),
        closeVisibleWithComposer,
        sizes,
        contrast: { sample: colors, ratio },
        previousMonthControl: /Elegir mes|diciembre 2026|enero 2027/.test(stats),
        stats: stats.slice(0, 160),
        shot: await shot(page, `e2e-f-${width}-cierre`),
      });
      await context.close();
    }
    notes.ux = ux;
  }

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

  {
    const { context, page } = await openApp(browser);
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.getByText(/Ideas caseras|ayuda automática|se enredó|No pude|conexión/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(800);
    notes.llm = {
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 360),
      shot: await shot(page, 'e2e-g-llm'),
    };
    await context.close();
  }

  {
    const { context, page } = await openApp(browser);
    await page.route('http://127.0.0.1:11434/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { content: 'esto no es json' } }) }),
    );
    await startTrip(page, 200000);
    await addPhrase(page, 'pollo por 15000');
    await closeComposer(page);
    await go(page, 'Recetas');
    await page.getByRole('button', { name: 'Proponer recetas' }).click();
    await page.waitForTimeout(5000);
    notes.llmBad = {
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 320),
      shot: await shot(page, 'e2e-g-llm-invalido'),
    };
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
    await page.getByText(/Ideas caseras|se enredó|tard|demor/i).first().waitFor({ timeout: 110000 }).catch(() => {});
    notes.timeout = {
      ms: Date.now() - t0,
      amount: activeTrip(await stored(page))?.items?.[0]?.amount,
      text: (await bodyText(page)).slice(0, 320),
      shot: await shot(page, 'e2e-g-timeout'),
    };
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
    notes.crash = {
      name: trip?.items?.[0]?.name,
      total: lineTotal(trip),
      text: (await bodyText(page2)).slice(0, 180),
      shot: await shot(page2, 'e2e-g-cierre'),
    };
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
    await closeComposer(page);
    await page.getByRole('button', { name: 'Cerrar compra' }).click();
    await page.getByPlaceholder('Lo que marcó la caja').fill('8000');
    const save = page.getByRole('button', { name: 'Cerrar y guardar la compra' });
    await save.click();
    await save.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(500);
    const closed = (await stored(page)).trips.filter((t) => t.status === 'closed');
    notes.dbl = {
      items: (afterAdd?.items || []).map((i) => ({ name: i.name, qty: i.qty, amount: i.amount })),
      closed: closed.length,
      tickets: closed.map((t) => t.receipt?.ticketTotal),
      shot: await shot(page, 'e2e-g-doble'),
    };
    await context.close();
  }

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
      text: (await bodyText(page)).slice(0, 320),
      shot: await shot(page, 'e2e-g-backup'),
    };
    await context.close();
  }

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
    const sheetStillOpen = await page.getByLabel('Cantidad (admite decimales)').isVisible().catch(() => false);
    if (!sheetStillOpen) await page.getByText('papa', { exact: true }).first().click();
    await page.getByLabel('Precio total').fill('0');
    await page.getByRole('dialog').getByRole('button', { name: 'Listo', exact: true }).click();
    await page.waitForTimeout(400);
    const afterPrice = activeTrip(await stored(page))?.items?.[0];
    notes.invalid = {
      qty: afterQty?.qty,
      amountAfterQty: afterQty?.amount,
      sheetStillOpen,
      qtyMessage: qtyText.slice(0, 240),
      priceAmount: afterPrice?.amount,
      priceQty: afterPrice?.qty,
      text: (await bodyText(page)).slice(0, 240),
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
console.log(notes.error || 'rest ok');
console.log(JSON.stringify({ fifty: notes.fifty && { count: notes.fifty.count, seen: notes.fifty.seen, after: notes.fifty.after, reloaded: notes.fifty.reloaded }, ux: notes.ux, offline: notes.offline, llm: notes.llm?.text, llmBad: notes.llmBad?.text, timeout: notes.timeout, crash: notes.crash, dbl: notes.dbl, backup: notes.backup, invalid: notes.invalid }, null, 2));
