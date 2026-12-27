// Capturas reproducibles antes/después. Uso: node scripts/visual-design.mjs <directorio>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || '/tmp/mercapp-visual');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const widths = (process.env.VISUAL_WIDTHS || '320,430').split(',').map(Number);
const states = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/evolution/states.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const clock = '2026-12-15T10:00:00-05:00';
const state = structuredClone(states.inflation);
const item = (id, name, qty, unit, amount, category, extra = {}) => ({
  id, name, qty, unit, amount, category, createdAt: '2026-12-15T14:00:00.000Z', needsReview: false, ...extra,
});
state.activeTripId = 'active';
state.trips.push({
  id: 'active', createdAt: '2026-12-15T14:00:00.000Z', closedAt: null, storeName: 'Tienda de prueba',
  budget: 100000, status: 'open', receipt: null, sync: null,
  items: [
    item('a1', 'arroz', 3, 'kg', 23000, 'granos'),
    item('a2', 'carne', 0.75, 'kg', 18750, 'proteina'),
    item('a3', 'yogur', 1, 'und', 12000, 'lacteos', {
      expiryBatches: [{ id: 'lote1', date: '2026-12-16', qty: 1, status: 'available' }],
    }),
  ],
});

const browser = await chromium.launch({
  executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable',
  headless: true,
});
const report = [];
try {
  for (const width of widths) {
    for (const mode of ['data', 'empty']) {
      const context = await browser.newContext({
        viewport: { width, height: width >= 1000 ? 900 : 844 },
        locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce',
      });
      await context.addInitScript(({ state, clock }) => {
        localStorage.setItem('demeter_mercado_v1', JSON.stringify(state));
        localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
        const RealDate = Date;
        const offset = Date.parse(clock) - RealDate.now();
        class FakeDate extends RealDate {
          constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + offset); }
          static now() { return RealDate.now() + offset; }
        }
        window.Date = FakeDate;
      }, { state: mode === 'data' ? state : states.empty, clock });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('http://127.0.0.1:11434/**', (r) => r.abort());
      await page.goto(BASE);
      await page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor({ timeout: 90000 });
      await page.waitForTimeout(1200);

      const capture = async (name) => {
        await page.waitForTimeout(500);
        const file = `${width}-${name}.jpg`;
        await page.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 75 });
        const info = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
          text: document.body.innerText,
        }));
        report.push({ width, name, file, ...info });
      };
      const tab = async (name) => {
        await page.getByRole('tab', { name, exact: true }).click();
        await page.waitForTimeout(400);
      };
      const close = async () => {
        const dialog = page.getByRole('dialog').last();
        await dialog.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
        await page.waitForTimeout(400);
      };
      const run = async (name, fn) => {
        try { await fn(); await capture(name); }
        catch (e) { report.push({ width, name, error: String(e.message || e) }); console.log('ERROR', width, name, e.message); }
      };

      if (mode === 'empty') {
        await run('mercado-vacio', async () => {});
        await run('historial-vacio', () => tab('Historial'));
        await run('estadisticas-vacio', () => tab('Estadísticas'));
      } else {
        await run('mercado', async () => {});
        await run('mercado-carrito', async () => {
          await page.getByText('yogur', { exact: true }).last().scrollIntoViewIfNeeded();
        });
        await run('editar-producto', async () => {
          await page.getByText('yogur', { exact: true }).last().click();
          await page.getByRole('dialog').last().waitFor();
        });
        await page.keyboard.press('Escape');
        await page.reload();
        await page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor();
        await page.waitForTimeout(800);
        await run('propuesta', async () => {
          await page.getByRole('button', { name: 'Proponer mi mercado', exact: true }).click();
          await page.getByRole('dialog').last().waitFor();
        });
        await close().catch(() => {});
        await run('comparar', async () => {
          await page.getByRole('button', { name: 'Comparar productos', exact: true }).click();
          await page.getByRole('dialog').last().waitFor();
        });
        await close().catch(() => {});
        await run('vencimientos', async () => {
          await page.getByRole('button', { name: 'Ver y gestionar vencimientos', exact: true }).click();
          await page.getByRole('dialog').last().getByRole('button', { name: /^Ver yogur, vencimiento/ }).first().click();
          await page.getByRole('dialog').last().waitFor();
        });
        await page.keyboard.press('Escape');
        await page.reload();
        await page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor();
        await page.waitForTimeout(800);
        for (const [label, name] of [['Recetas', 'recetas'], ['Historial', 'historial'], ['Estadísticas', 'estadisticas'], ['Ajustes', 'ajustes']]) {
          await run(name, () => tab(label));
        }
      }
      if (errors.length) report.push({ width, name: 'page-errors', error: errors.join('\n') });
      await context.close();
    }
  }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(`Capturas: ${report.filter((r) => r.file).length}; errores: ${report.filter((r) => r.error).length}`);
if (report.some((r) => r.error)) process.exitCode = 1;
