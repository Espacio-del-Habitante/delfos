/**
 * Cuenta: navegación, 320 dp, Ajustes separado de la IA y ausencia de desborde.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8473/ node scripts/e2e-account.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8473/';
const browser = await chromium.launch({
  executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable',
  args: ['--no-sandbox'],
});

async function open(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Cuenta' }).click();
  await page.getByRole('heading', { name: 'Mi cuenta' }).waitFor();
  return { context, page };
}

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

for (const [width, height] of [[320, 720], [390, 844]]) {
  const { context, page } = await open(width, height);
  const home = await page.locator('body').innerText();
  assert.match(home, /Mi cuenta/);
  assert.doesNotMatch(home, /Ayuda automática|Clave de acceso|Notificaciones|Invitar/);
  await page.locator('img[src*="account/profile"]').waitFor();
  assert.equal(await page.locator('img[src*="account/profile"]').count(), 1, `falta el icono de perfil en ${width}`);
  assert.equal(await overflow(page), 0, `desborde en Cuenta ${width}`);

  await page.getByRole('button', { name: 'Presupuesto' }).click();
  await page.getByRole('heading', { name: 'Presupuesto' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Mercado' }).count(), 0, `Presupuesto repite el título Mercado en ${width}`);
  assert.equal(await overflow(page), 0, `desborde en Presupuesto ${width}`);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: 'Personalización' }).click();
  await page.getByRole('heading', { name: 'Personalización' }).waitFor();
  await page.getByRole('radio').last().scrollIntoViewIfNeeded();
  const styleBox = await page.getByRole('radio').last().boundingBox();
  const styleNav = await page.getByRole('tab', { name: 'Cuenta' }).boundingBox();
  assert.ok(styleBox && styleNav && styleBox.y + styleBox.height <= styleNav.y + 1, `estilo de sugerencias tapado en ${width}`);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: 'Datos y respaldo' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Datos y respaldo' }).click();
  await page.getByRole('heading', { name: 'Datos y respaldo' }).waitFor();
  await page.getByRole('button', { name: 'Borrar mercados registrados' }).scrollIntoViewIfNeeded();
  const danger = page.getByRole('button', { name: 'Borrar mercados registrados' });
  const box = await danger.boundingBox();
  const nav = await page.getByRole('tab', { name: 'Cuenta' }).boundingBox();
  assert.ok(box && nav && box.y + box.height <= nav.y + 1, `acción de datos tapada por la barra en ${width}`);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('heading', { name: 'Ajustes' }).waitFor();
  await page.getByRole('heading', { name: 'Ayuda automática' }).scrollIntoViewIfNeeded();
  assert.equal(await page.getByLabel('Clave de acceso').count(), 0);
  await page.getByRole('switch', { name: 'Permitir servicio en internet' }).click();
  await page.getByRole('radio', { name: 'Gemini' }).click();
  await page.getByLabel('Clave de acceso').scrollIntoViewIfNeeded();
  assert.equal(await page.getByLabel('Clave de acceso').inputValue(), '');
  assert.equal(await overflow(page), 0, `desborde en Ajustes ${width}`);
  await context.close();
}

const email = process.env.E2E_ACCOUNT_EMAIL;
const password = process.env.E2E_ACCOUNT_PASSWORD;
if (email && password) {
  const { context, page } = await open(390, 844);
  await page.getByLabel('Correo').fill(email);
  await page.getByRole('textbox', { name: 'Clave' }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByText('Editar perfil').waitFor({ timeout: 20000 });
  const signed = await page.locator('body').innerText();
  assert.match(signed, /Mi cuenta/);
  assert.match(signed, /Administrar hogar/);
  assert.doesNotMatch(signed, /Ayuda automática|Clave de acceso/);
  await page.locator('img[src*="account/household."]').waitFor();
  assert.equal(await page.locator('img[src*="account/household."]').count(), 1);
  assert.equal(await overflow(page), 0, 'desborde en Cuenta con sesión');

  await page.getByRole('button', { name: 'Editar perfil' }).click();
  await page.getByRole('heading', { name: 'Información personal' }).waitFor();
  await page.locator('img[src*="account/personal-info"]').waitFor();
  assert.equal(await page.locator('img[src*="account/personal-info"]').count(), 1);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: /Administrar hogar/ }).click();
  await page.getByRole('heading', { name: 'Mi hogar' }).waitFor();
  await page.locator('img[src*="account/household-members"]').waitFor();
  assert.equal(await page.locator('img[src*="account/household-members"]').count(), 1);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: 'Privacidad y seguridad' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Privacidad y seguridad' }).click();
  await page.getByRole('heading', { name: 'Privacidad y seguridad' }).waitFor();
  await page.locator('img[src*="account/security"]').waitFor();
  assert.equal(await page.locator('img[src*="account/security"]').count(), 1);
  await page.getByRole('button', { name: 'Atrás' }).click();

  await page.getByRole('button', { name: 'Cerrar sesión' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByText('¿Cerrar sesión?').waitFor();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByText('Editar perfil').waitFor();
  await context.close();
}

await browser.close();
console.log('e2e-account ok');
