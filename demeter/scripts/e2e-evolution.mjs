/**
 * Aceptación E2E de MercApp: E01–E29. E30 (suite histórica) la ejecuta el coordinador.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8081/ E2E_ONLY=E01,E02 node scripts/e2e-evolution.mjs
 * Las respuestas del LLM y las notificaciones son simuladas; las acciones se hacen en la interfaz.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8081/';
const OUT = path.resolve(process.env.E2E_OUT || path.join(ROOT, 'docs/e2e-acceptance/evolution'));
const CHROME = process.env.E2E_CHROME || '/usr/bin/google-chrome-stable';
const FIX = path.join(ROOT, 'fixtures/evolution');
const states = JSON.parse(fs.readFileSync(path.join(FIX, 'states.json'), 'utf8'));
const llm = JSON.parse(fs.readFileSync(path.join(FIX, 'llm.json'), 'utf8'));
const DEFAULT_CLOCK = '2026-12-15T10:00:00-05:00';
const EXPIRY_CLOCK = '2027-01-10T10:00:00-05:00';
const AI_HOST = 'http://127.0.0.1:11434';

const tests = [];
const test = (id, scenario, fn) => tests.push({ id, scenario, fn });
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const clone = (v) => structuredClone(v);

async function until(fn, message = 'Condición no cumplida', timeout = 8000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${message}${last instanceof Error ? `: ${last.message}` : ''}`);
}

async function open(t, opts = {}) {
  const state = clone(states[opts.state || 'empty']);
  if (opts.cloud) {
    state.settings.ai = {
      ...state.settings.ai,
      cloud_enabled: true,
      provider: 'compatible',
      base_url: AI_HOST,
      api_key: '',
    };
  }
  const context = await browser.newContext({
    viewport: { width: opts.width || 375, height: opts.height || 812 },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  t.contexts.push(context);
  const a = {
    t, context, page: null,
    ai: {
      mode: opts.ai || 'ok',
      proposal: clone(llm.proposal),
      recipes: clone(llm.recipes),
      photo: clone(llm.coffeeA),
      override: undefined,
      requests: [],
    },
  };
  await context.addInitScript(({ state, clock, notifications, cloud }) => {
    if (window !== window.top || location.protocol === 'about:') return;
    const RealDate = Date;
    if (!localStorage.getItem('__e2e_initialized')) {
      localStorage.setItem('demeter_mercado_v1', JSON.stringify(state));
      localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
      localStorage.setItem('__e2e_clock', String(Date.parse(clock) - RealDate.now()));
      localStorage.setItem('__e2e_notifications', '[]');
      if (cloud) localStorage.setItem('mercapp_ai_api_key_web', 'e2e-fake-key');
      localStorage.setItem('__e2e_initialized', '1');
    }
    const fixed = () => RealDate.now() + Number(localStorage.getItem('__e2e_clock'));
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixed());
        else super(...args);
      }
      static now() { return fixed(); }
    }
    window.Date = FakeDate;

    let permission = notifications === 'denied' ? 'denied' : 'default';
    if (localStorage.getItem('__e2e_permission')) permission = localStorage.getItem('__e2e_permission');
    window.__notifications = [];
    class FakeNotification {
      static get permission() { return permission; }
      static requestPermission(callback) {
        permission = notifications === 'denied' || notifications === 'deny-request' ? 'denied' : 'granted';
        localStorage.setItem('__e2e_permission', permission);
        localStorage.setItem('__e2e_permission_requests', String(Number(localStorage.getItem('__e2e_permission_requests') || 0) + 1));
        if (callback) callback(permission);
        return Promise.resolve(permission);
      }
      constructor(title, options = {}) {
        if (permission !== 'granted') throw new Error('Permission denied');
        this.title = title;
        this.body = options.body;
        this.tag = options.tag;
        this.closed = false;
        this.at = new Date().toISOString();
        window.__notifications.push(this);
        const log = JSON.parse(localStorage.getItem('__e2e_notifications') || '[]');
        log.push({ title, body: this.body, tag: this.tag, at: this.at });
        localStorage.setItem('__e2e_notifications', JSON.stringify(log));
      }
      close() { this.closed = true; }
    }
    Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true, writable: true });
  }, { state, clock: opts.clock || DEFAULT_CLOCK, notifications: opts.notifications || 'granted', cloud: !!opts.cloud });

  const baseOrigin = new URL(BASE).origin;
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    if (url.startsWith(AI_HOST)) {
      // Las respuestas simuladas de Playwright no respetan la emulación sin conexión.
      if (a.ai.mode === 'offline') return route.abort('internetdisconnected').catch(() => {});
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      let body = {};
      try { body = req.postDataJSON() || {}; } catch {}
      let prompt = '';
      let image = false;
      if (body.messages) {
        const user = body.messages.filter((m) => m.role === 'user').at(-1);
        if (typeof user?.content === 'string') prompt = user.content;
        else if (Array.isArray(user?.content)) {
          prompt = user.content.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
          image = user.content.some((p) => p.type === 'image_url' && !!p.image_url?.url);
        }
        if (Array.isArray(user?.images) && user.images.length && user.images[0].length > 100) image = true;
      }
      const kind = prompt.startsWith('Lee la fotografía') ? 'photo'
        : prompt.startsWith('Eres chef') ? 'recipes'
        : prompt.startsWith('Eres asistente de mercado') ? 'proposal' : 'other';
      a.ai.requests.push({ kind, image, prompt, mode: a.ai.mode });
      if (a.ai.mode === 'unavailable') return route.fulfill({ status: 503, headers: cors, body: 'unavailable' }).catch(() => {});
      if (a.ai.mode === 'timeout') {
        // La respuesta tardía no debe guardarse después del timeout.
        await new Promise((r) => setTimeout(r, 100));
        a.ai.pending = a.ai.pending || [];
        a.ai.pending.push(route);
        return;
      }
      let value = a.ai.override !== undefined ? a.ai.override
        : kind === 'photo' ? a.ai.photo
        : kind === 'recipes' ? a.ai.recipes
        : kind === 'proposal' ? a.ai.proposal : {};
      const content = typeof value === 'string' ? value : JSON.stringify(value);
      return route.fulfill({
        status: 200, headers: cors, contentType: 'application/json',
        body: JSON.stringify({ message: { content }, choices: [{ message: { content } }] }),
      }).catch(() => {});
    }
    if (url.startsWith(baseOrigin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.abort('internetdisconnected').catch(() => {});
  });

  a.attach = async (page) => {
    a.page = page;
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(60000);
    await acceptAppConfirm(page);
    page.on('pageerror', (e) => t.pageErrors.push(e.message));
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await ready(a);
  };
  await a.attach(await context.newPage());
  t.current = a;
  return a;
}

async function ready(a) {
  await a.page.getByRole('tab', { name: 'Mercado', exact: true }).waitFor({ timeout: 60000 });
  await a.page.waitForTimeout(250);
}
async function reload(a) {
  await a.page.reload({ waitUntil: 'domcontentloaded' });
  await ready(a);
}
const stored = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('demeter_mercado_v1') || 'null'));
const planning = async (a) => (await stored(a))?.planning || { profile: null, proposal: null, savedRecipes: [], meals: [], reminders: { enabled: false, daysBefore: 3 } };
async function cart(a) {
  const s = await stored(a);
  return s.trips.find((x) => x.id === s.activeTripId)?.items || [];
}
const dialog = (a) => a.page.getByRole('dialog').last();
function control(a, name, role = 'button', scope) {
  return (scope || a.page).getByRole(role, { name, exact: typeof name === 'string' });
}
async function click(a, name, role = 'button', scope) {
  await control(a, name, role, scope).click();
}
const field = (a, name) => a.page.getByLabel(name, { exact: true });
async function text(a, scope) {
  return norm(await (scope || a.page.locator('body')).innerText());
}
async function see(a, expected, scope, timeout = 8000) {
  let actual = '';
  try {
    await until(async () => {
      actual = await text(a, scope);
      return expected instanceof RegExp ? expected.test(actual) : actual.includes(norm(expected));
    }, '', timeout);
  } catch {
    throw new Error(`No se encontró ${String(expected)} en la interfaz. Texto visible: ${actual.slice(0, 1800)}`);
  }
}
async function absent(a, expected, scope) {
  const actual = await text(a, scope);
  const found = expected instanceof RegExp ? expected.test(actual) : actual.includes(norm(expected));
  assert.equal(found, false, `Texto inesperado ${String(expected)}. Texto visible: ${actual.slice(0, 1200)}`);
}
async function tab(a, name) {
  await click(a, name, 'tab');
  await a.page.waitForTimeout(200);
}
async function closeDialog(a) {
  const d = dialog(a);
  await d.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await a.page.waitForTimeout(200);
}
async function settle(a) {
  await a.page.waitForTimeout(350);
}

async function shot(t, name) {
  const a = t.current;
  if (!a || a.page.isClosed()) return;
  const file = path.join(OUT, `${t.id}${name ? '-' + name : ''}.jpg`);
  let buffer;
  for (const quality of [65, 45, 25]) {
    buffer = await a.page.screenshot({ type: 'jpeg', quality, fullPage: false, animations: 'disabled', timeout: 10000 });
    if (buffer.length <= 150 * 1024) break;
  }
  assert.ok(buffer.length <= 150 * 1024, `La captura ${path.basename(file)} supera 150 KB`);
  fs.writeFileSync(file, buffer);
  const rel = path.basename(file);
  if (!t.screenshots.includes(rel)) t.screenshots.push(rel);
}

async function accessibility(a, label) {
  const cdp = await a.context.newCDPSession(a.page);
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const roles = new Set(['button', 'checkbox', 'radio', 'textbox', 'searchbox', 'combobox', 'tab', 'slider', 'switch', 'link', 'spinbutton']);
    const controls = nodes.filter((n) => !n.ignored && roles.has(n.role?.value));
    const unnamed = controls.filter((n) => !norm(n.name?.value)).map((n) => ({
      role: n.role.value, description: n.description?.value || '', backendDOMNodeId: n.backendDOMNodeId,
    }));
    a.t.accessibility.push({ screen: label, controls: controls.length, unnamed });
    assert.ok(controls.length > 0, `No se encontraron controles en ${label}`);
    assert.deepEqual(unnamed, [], `Controles sin nombre accesible en ${label}`);
  } finally {
    await cdp.detach().catch(() => {});
  }
}

/** Recorre con Tab hasta encontrar el control; no asigna el foco por código. */
async function tabTo(a, locator, max = 100) {
  await locator.waitFor({ state: 'visible' });
  for (let i = 0; i < max; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return i;
    await a.page.keyboard.press('Tab');
  }
  if (await locator.evaluate((el) => el === document.activeElement)) return max;
  throw new Error(`No se alcanzó con Tab: ${locator}`);
}

async function startTrip(a) {
  if (await a.page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
    await a.page.getByLabel('Presupuesto de este mercado').fill('400000');
    await click(a, '¡Empezar!');
    await a.page.getByText('Vas llevando').waitFor();
  }
}
async function addPhrase(a, phrase) {
  const input = a.page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) await click(a, 'Agregar producto');
  await input.fill(phrase);
  await input.press('Enter');
  await a.page.waitForTimeout(400);
  const confirm = control(a, 'El precio era el total');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await settle(a);
}
async function closeComposer(a) {
  const close = control(a, 'Cerrar barra de escritura');
  if (await close.isVisible().catch(() => false)) await close.click();
}
async function closeTrip(a) {
  await closeComposer(a);
  await click(a, 'Cerrar compra');
  await a.page.getByText('Cerrar la compra').waitFor();
  const id = (await stored(a)).activeTripId;
  await click(a, /Cerrar y guardar la compra|Confirma otra vez|Cerrar de todas formas/);
  // Al cerrar, la aplicación inicia automáticamente una compra nueva y vacía.
  await until(async () => {
    const s = await stored(a);
    return s.trips.some((x) => x.id === id && x.status === 'closed') && s.activeTripId !== id;
  }, 'La compra no quedó cerrada');
  await settle(a);
  return id;
}

async function openProposal(a) {
  await tab(a, 'Mercado');
  await click(a, 'Proponer mi mercado');
  await dialog(a).waitFor();
  await a.page.getByRole('dialog').getByRole('heading').nth(1).waitFor();
}
async function onboard(a, o = {}) {
  await openProposal(a);
  await click(a, o.people || 'Dos personas', 'radio');
  await click(a, 'Siguiente');
  await click(a, o.days || 'Una semana', 'radio');
  await click(a, 'Siguiente');
  if (o.skip) {
    for (let i = 0; i < 3; i++) await click(a, 'Omitir esta pregunta');
  } else {
    if (o.diet) await click(a, o.diet, 'radio');
    await click(a, 'Siguiente');
    if (o.allergy) {
      const allergies = control(a, 'Alergias declaradas', 'checkbox');
      await tabTo(a, allergies);
      await a.page.keyboard.press('Space');
      await settle(a);
      assert.equal(await allergies.getAttribute('aria-checked'), 'true', 'Espacio debe marcar la casilla «Alergias declaradas»');
      await field(a, 'Alergias declaradas: escribe los alimentos').waitFor();
      await click(a, 'Maní: Alergias declaradas', 'checkbox');
    } else {
      await click(a, 'Ninguno', 'radio');
    }
    await click(a, 'Siguiente');
    if (o.style) await click(a, o.style, 'radio');
    if (o.budget) await field(a, 'Presupuesto total en pesos (opcional)').fill(String(o.budget));
    await click(a, 'Crear propuesta');
  }
}
async function proposalReady(a) {
  await a.page.getByRole('heading', { name: 'Tu mercado propuesto', exact: true }).waitFor({ timeout: 15000 });
}
async function selectProducts(a, names) {
  for (const n of names) await click(a, `Seleccionar ${n}`, 'checkbox');
  await click(a, `Agregar ${names.length} al carrito`);
  await see(a, `Agregué ${names.length} ${names.length === 1 ? 'producto' : 'productos'} al carrito`);
}

test('E01', 'Onboarding personalizado para dos personas y una semana', async (t) => {
  const a = await open(t);
  await openProposal(a);
  await accessibility(a, 'Onboarding');
  const two = control(a, 'Dos personas', 'radio');
  await tabTo(a, two);
  await a.page.keyboard.press('Space');
  await settle(a);
  assert.equal(await two.getAttribute('aria-checked'), 'true', 'Espacio debe seleccionar el radio «Dos personas»');
  await tabTo(a, control(a, 'Siguiente'));
  await a.page.keyboard.press('Enter');
  await click(a, 'Una semana', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Vegetariana', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Ninguno', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Económico', 'radio');
  await field(a, 'Presupuesto total en pesos (opcional)').fill('180000');
  await click(a, 'Crear propuesta');
  await proposalReady(a);
  await see(a, '2 personas · 1 semana · Vegetariana');
  await see(a, 'Recomendaciones con IA');
  for (const n of ['Arroz', 'Lentejas', 'Banano', 'Tomate']) await control(a, `Seleccionar ${n}`, 'checkbox').waitFor();
  const req = a.ai.requests.find((r) => r.kind === 'proposal');
  assert.ok(req, 'No se solicitó la propuesta');
  assert.match(req.prompt, /"people":2,"days":7,"diet":"vegetariana"/);
  const p = (await planning(a)).profile;
  assert.deepEqual(
    { people: p.people, days: p.days, diet: p.diet, style: p.style, budget: p.budget },
    { people: 2, days: 7, diet: 'vegetariana', style: 'economico', budget: 180000 },
  );
  assert.equal((await cart(a)).length, 0, 'La propuesta agregó productos sin confirmación');
  await accessibility(a, 'Propuesta');
  await shot(t);

  // La alternativa local debe escalar cantidades según personas y días.
  const local = await open(t, { ai: 'unavailable' });
  await onboard(local, { skip: true });
  await click(local, 'Usar recomendaciones locales');
  await proposalReady(local);
  const twoPeople = (await planning(local)).proposal.items;
  const single = await open(t, { ai: 'unavailable' });
  await onboard(single, { skip: true, people: 'Una persona' });
  await click(single, 'Usar recomendaciones locales');
  await proposalReady(single);
  const onePerson = (await planning(single)).proposal.items;
  const rice2 = twoPeople.find((i) => i.name === 'Arroz');
  const rice1 = onePerson.find((i) => i.name === 'Arroz');
  assert.ok(rice1 && rice2, 'Falta arroz en las propuestas locales');
  assert.ok(Math.abs(rice2.usage.need - rice1.usage.need * 2) < 0.1, 'La necesidad de arroz debe duplicarse');

  t.current = a;
  await reload(a);
  await tab(a, 'Cuenta');
  await click(a, 'Ajustes');
  await see(a, '2 personas · 7 días · Vegetariana');
});

test('E02', 'Alergia al maní y advertencia sobre etiquetas', async (t) => {
  const a = await open(t);
  a.ai.proposal = clone(llm.proposalAllergy);
  await onboard(a, { allergy: true });
  await proposalReady(a);
  await see(a, 'Alergias declaradas: Maní');
  await see(a, /Revisa siempre el empaque y sus etiquetas/);
  assert.equal(await control(a, /Seleccionar .*maní/i, 'checkbox').count(), 0);
  await control(a, 'Seleccionar Arroz', 'checkbox').waitFor();
  assert.deepEqual((await planning(a)).profile.allergies, ['Maní']);
  const req = a.ai.requests.find((r) => r.kind === 'proposal');
  assert.match(req.prompt, /"allergies":\["Maní"\]/);
  const count = (await planning(a)).proposal.items.length;
  await click(a, 'Seleccionar todos');
  await click(a, `Agregar ${count} al carrito`);
  await until(async () => (await cart(a)).length === count);
  const names = (await cart(a)).map((i) => i.name);
  assert.ok(names.includes('Arroz') && names.includes('Banano'));
  assert.ok(names.every((n) => !/man[ií]/i.test(n)));
  await shot(t);

  await reload(a);
  await openMeals(a);
  a.ai.recipes = clone(llm.allergyRecipes);
  await click(a, 'Generar recetas con IA');
  await see(a, 'Recetas sugeridas');
  assert.equal(await control(a, 'Ver receta Salsa incompatible de prueba').count(), 0);
  assert.equal(await control(a, 'Ver receta Banano con maní').count(), 0);
  await control(a, 'Ver receta Arroz compatible de prueba').waitFor();

  const local = await open(t, { ai: 'unavailable' });
  await onboard(local, { allergy: true });
  await click(local, 'Usar recomendaciones locales');
  await proposalReady(local);
  const items = (await planning(local)).proposal.items;
  assert.ok(items.length > 0);
  assert.ok(items.every((i) => !/man[ií]|cacahuate|cacahuete|peanut/i.test(i.name)));
  await see(local, /Revisa siempre el empaque y sus etiquetas/);
  t.current = a;
});

test('E03', 'Omitir preferencias opcionales', async (t) => {
  const a = await open(t);
  await onboard(a, { skip: true });
  await proposalReady(a);
  await see(a, '2 personas · 1 semana');
  const p = (await planning(a)).profile;
  assert.equal(p.people, 2);
  assert.equal(p.days, 7);
  assert.equal(p.restrictions, 'undisclosed');
  assert.deepEqual(p.allergies, []);
  assert.equal(p.budget, null);
  await shot(t);
  await click(a, 'Listo');
  await a.page.getByRole('dialog').waitFor({ state: 'hidden' });
});

test('E04', 'Agregar exactamente tres productos recomendados', async (t) => {
  const a = await open(t, { state: 'legacy' });
  a.ai.proposal.meals.push(clone(a.ai.proposal.meals[0]));
  // La respuesta con duplicados se rechaza; se continúa con una respuesta válida.
  await onboard(a, { skip: true });
  await see(a, /No pudimos validar la propuesta/);
  assert.equal((await cart(a)).length, 0);
  a.ai.proposal = clone(llm.proposal);
  await click(a, 'Reintentar');
  await proposalReady(a);
  assert.equal((await cart(a)).length, 0);
  for (const n of ['Arroz', 'Lentejas', 'Banano']) await click(a, `Seleccionar ${n}`, 'checkbox');
  await control(a, 'Agregar 3 al carrito').dblclick();
  await see(a, 'Agregué 3 productos al carrito');
  await settle(a);
  let items = await cart(a);
  assert.deepEqual(items.map((i) => i.name).sort(), ['Arroz', 'Banano', 'Lentejas']);
  const rice = items.find((i) => i.name === 'Arroz');
  assert.equal(rice.amount, null, 'El precio estimado se guardó como gasto real');
  const proposed = (await planning(a)).proposal.items;
  const planned = proposed.find((i) => i.name === 'Arroz');
  assert.equal(rice.estimatedAmount, Math.round(planned.qty * planned.usage.size * 4.8));
  for (const n of ['Arroz', 'Lentejas', 'Banano']) {
    const box = control(a, `Seleccionar ${n}`, 'checkbox');
    assert.ok((await box.getAttribute('aria-disabled')) === 'true' || await box.isDisabled());
  }
  await shot(t);
  await click(a, 'Ver perfil guardado');
  await click(a, 'Crear propuesta');
  await proposalReady(a);
  assert.equal(await control(a, 'Seleccionar todos').count(), 1);
  await click(a, 'Seleccionar todos');
  await click(a, `Agregar ${proposed.length - 3} al carrito`);
  await until(async () => (await cart(a)).length === proposed.length);
  items = await cart(a);
  assert.equal(new Set(items.map((i) => i.name.toLowerCase())).size, proposed.length);
  await click(a, 'Listo');
  await see(a, /Arroz/i);
});

test('E05', 'Recuperar y modificar preferencias', async (t) => {
  const a = await open(t);
  await onboard(a, { allergy: true, diet: 'Vegetariana', style: 'Económico', budget: 150000 });
  await proposalReady(a);
  await click(a, 'Listo');
  await reload(a);
  await openProposal(a);
  await see(a, 'Mi perfil de mercado');
  for (const s of ['2 personas', '1 semana', 'Vegetariana', 'Alergias declaradas: Maní', 'Económico', '$150.000']) await see(a, s, dialog(a));
  await click(a, 'Modificar preferencias');
  assert.equal(await control(a, 'Dos personas', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Tres personas', 'radio');
  await click(a, 'Siguiente');
  assert.equal(await control(a, 'Una semana', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Dos semanas', 'radio');
  await click(a, 'Siguiente');
  assert.equal(await control(a, 'Vegetariana', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Siguiente');
  assert.equal(await control(a, 'Alergias declaradas: escribe los alimentos', 'textbox').inputValue(), 'Maní');
  await click(a, 'Siguiente');
  assert.equal(await field(a, 'Presupuesto total en pesos (opcional)').inputValue(), '150000');
  await field(a, 'Presupuesto total en pesos (opcional)').fill('200000');
  await click(a, 'Crear propuesta');
  await proposalReady(a);
  await see(a, '3 personas · 2 semanas · Vegetariana');
  const p = (await planning(a)).profile;
  assert.equal(p.people, 3);
  assert.equal(p.days, 14);
  assert.equal(p.budget, 200000);
  assert.deepEqual(p.allergies, ['Maní']);
  await reload(a);
  await tab(a, 'Cuenta');
  await click(a, 'Ajustes');
  await click(a, 'Ver o cambiar mi perfil de mercado');
  await see(a, '3 personas', dialog(a));
  await see(a, '$200.000', dialog(a));
  await shot(t);
});

async function existingCart(a) {
  await startTrip(a);
  await addPhrase(a, 'papa 8 mil');
  await closeComposer(a);
  const items = await cart(a);
  assert.equal(items.length, 1);
  return items;
}

test('E06', 'LLM no disponible y alternativa local', async (t) => {
  const a = await open(t, { ai: 'unavailable' });
  const before = await existingCart(a);
  await onboard(a, { skip: true });
  await see(a, /No pudimos armar tu mercado con IA/);
  assert.deepEqual(await cart(a), before);
  await see(a, 'Usar recomendaciones locales');
  await shot(t);
  await click(a, 'Usar recomendaciones locales');
  await proposalReady(a);
  await see(a, 'Recomendaciones locales');
  assert.equal((await planning(a)).proposal.source, 'local');
  assert.deepEqual(await cart(a), before);
  await selectProducts(a, ['Arroz']);
  const after = await cart(a);
  assert.equal(after.length, 2);
  assert.deepEqual(after[0], before[0]);
});

async function openCompare(a) {
  await tab(a, 'Mercado');
  await click(a, 'Comparar productos');
  await see(a, 'Agrega el primer producto');
}
async function another(a) {
  if (await control(a, 'Agregar otro producto').isVisible().catch(() => false)) await click(a, 'Agregar otro producto');
}
async function upload(a, file, response) {
  if (response !== undefined) a.ai.photo = clone(response);
  await another(a);
  const [chooser] = await Promise.all([
    a.page.waitForEvent('filechooser'),
    click(a, 'Elegir de galería'),
  ]);
  await chooser.setFiles(path.isAbsolute(file) ? file : path.join(FIX, file));
}
const UNITS = { kg: 'kilo (kg)', g: 'gramo (g)', lt: 'litro (lt)', ml: 'mililitro (ml)' };
async function manualProduct(a, label, p) {
  await another(a);
  await click(a, 'Escribir producto');
  await field(a, `Nombre del producto, producto ${label}`).fill(p.name || 'Café');
  await field(a, `Precio total (COP), producto ${label}`).fill(String(p.price));
  await field(a, `Contenido neto, producto ${label}`).fill(String(p.content));
  await click(a, `Unidad: ${UNITS[p.unit]}, producto ${label}`, 'radio');
  if (p.packCount || p.basis) await click(a, 'Opciones avanzadas');
  if (p.packCount) await field(a, `Unidades por empaque, producto ${label}`).fill(String(p.packCount));
  if (p.basis) await click(a, `${p.basis === 'total' ? 'Total del empaque' : 'Por cada unidad'}, producto ${label}`, 'radio');
  await click(a, 'Guardar producto');
  await control(a, `Editar producto ${label}`).waitFor();
}
async function showComparison(a, n = 2) {
  await click(a, `Comparar (${n})`);
  await see(a, 'Resultado de la comparación');
}
async function coffeeComparison(a) {
  await openCompare(a);
  await upload(a, 'coffee-a.png', llm.coffeeA);
  await see(a, 'Revisa los datos');
  assert.equal(await field(a, 'Precio total (COP), producto A').inputValue(), '22400');
  assert.equal(await field(a, 'Contenido neto, producto A').inputValue(), '425');
  assert.equal(await control(a, 'Por cada unidad, producto A', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Guardar producto');
  await upload(a, 'coffee-b.png', llm.coffeeB);
  await field(a, 'Precio total (COP), producto B').waitFor();
  assert.equal(await field(a, 'Precio total (COP), producto B').inputValue(), '24000');
  assert.equal(await field(a, 'Contenido neto, producto B').inputValue(), '500');
  assert.equal(await control(a, 'Total del empaque, producto B', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Guardar producto');
  await showComparison(a);
}

test('E07', 'Comparar fotografías de cafés', async (t) => {
  const a = await open(t);
  await coffeeComparison(a);
  const d = dialog(a);
  await see(a, 'Menor precio por kilo $48.000 / kg B · Café', d);
  await see(a, 'Menor precio total a pagar $22.400 A · Café', d);
  await see(a, 'B frente a A. Te ahorras 8,93 % por kilo. Pagas $1.600 más, pero llevas 75 gramos adicionales.', d);
  await see(a, '$52.705,88 por kilo', d);
  const photos = a.ai.requests.filter((r) => r.kind === 'photo');
  assert.equal(photos.length, 2);
  assert.ok(photos.every((r) => r.image), 'La solicitud no incluyó la fotografía');
  assert.equal((await cart(a)).length, 0);
  await accessibility(a, 'Comparación');
  await shot(t);
  t.notes.push('Extracción de fotografías simulada. No se evaluó la precisión de un LLM real.');
});

test('E08', 'Fotografía sin precio visible', async (t) => {
  const a = await open(t);
  await openCompare(a);
  await upload(a, 'coffee-no-price.png', llm.noPrice);
  await see(a, 'Revisa los datos');
  const price = field(a, 'Precio total (COP), producto A');
  assert.equal(await price.inputValue(), '');
  await see(a, 'Escribe el precio total del empaque.');
  await click(a, 'Es una sola unidad, producto A');
  await click(a, 'Guardar producto');
  await see(a, 'Completa o corrige los campos marcados para guardar el producto.');
  assert.equal(await price.inputValue(), '');
  await absent(a, /\$\s*\d/, dialog(a));
  assert.equal((await cart(a)).length, 0);
  await shot(t);
  await price.fill('23000');
  await click(a, 'Guardar producto');
  await see(a, '$23.000', dialog(a));
  await see(a, '$46.000 por kilo', dialog(a));

  // Las fotografías externas son opcionales para que la suite sea reproducible.
  const realDir = process.env.E2E_REAL_PHOTOS;
  if (realDir) {
    for (const [file, brand, content] of [['colcafe.jpg', 'Colcafé', 170], ['juan-valdez.jpg', 'Juan Valdez', 95]]) {
      const b = await open(t);
      await openCompare(b);
      await upload(b, path.resolve(realDir, file), {
        ...llm.noPrice, name: 'Café', brand, price: null, content, unit: 'g', packCount: 1, contentBasis: 'total',
      });
      await see(b, 'Revisa los datos');
      assert.equal(await field(b, 'Precio total (COP), producto A').inputValue(), '');
      assert.equal(await field(b, 'Contenido neto, producto A').inputValue(), String(content));
      await see(b, 'Escribe el precio total del empaque.');
      assert.ok(b.ai.requests.some((r) => r.kind === 'photo' && r.image));
      await shot(t, file.replace('.jpg', ''));
      await b.context.close();
    }
    t.notes.push('Se cargaron fotografías reales de Colcafé (170 g) y Juan Valdez (95 g). La extracción fue simulada con los datos impresos en los empaques, que no muestran precio.');
    t.current = a;
  }
});

test('E09', 'Comparar 500 g con 1 kg', async (t) => {
  const a = await open(t);
  await openCompare(a);
  await manualProduct(a, 'A', { name: 'Arroz', price: 3000, content: 500, unit: 'g' });
  await manualProduct(a, 'B', { name: 'Arroz', price: 5000, content: 1, unit: 'kg' });
  await showComparison(a);
  await see(a, '500 gramos (0,5 kg)', dialog(a));
  await see(a, '$6.000 por kilo', dialog(a));
  await see(a, '$5.000 por kilo', dialog(a));
  await see(a, 'llevas 500 gramos adicionales', dialog(a));
  await shot(t);
  await click(a, 'Agregar otro producto');
  await manualProduct(a, 'C', { name: 'Arroz', price: 6000, content: 250, unit: 'g', packCount: 4, basis: 'per_unit' });
  await manualProduct(a, 'D', { name: 'Arroz', price: 6000, content: 1000, unit: 'g', packCount: 4, basis: 'total' });
  // Al agregar productos desde el resultado, la comparación se actualiza automáticamente.
  await see(a, 'D · Arroz', dialog(a));
  await see(a, 'Resultado de la comparación', dialog(a));
  const body = await text(a, dialog(a));
  const c = body.slice(body.indexOf('C · Arroz', body.indexOf('Menor precio total')), body.indexOf('D · Arroz', body.indexOf('Menor precio total')));
  const d = body.slice(body.indexOf('D · Arroz', body.indexOf('Menor precio total')));
  assert.match(c, /1 kg|1\.000 g \(1 kg\)/);
  assert.match(c, /\$6\.000 por kilo/);
  assert.match(d, /\$6\.000 por kilo/);
});

test('E10', 'Impedir comparación entre kilogramos y litros', async (t) => {
  const a = await open(t);
  await openCompare(a);
  await manualProduct(a, 'A', { name: 'Producto', price: 5000, content: 1, unit: 'kg' });
  await manualProduct(a, 'B', { name: 'Producto', price: 4000, content: 1, unit: 'lt' });
  await showComparison(a);
  await see(a, 'Estas unidades no se pueden comparar directamente.', dialog(a));
  await absent(a, 'Menor precio por', dialog(a));
  await absent(a, /más económico|Te ahorras/, dialog(a));
  await shot(t);
  await click(a, 'Editar producto B');
  await click(a, 'Unidad: gramo (g), producto B', 'radio');
  await field(a, 'Contenido neto, producto B').fill('1000');
  await click(a, 'Guardar producto');
  await see(a, 'Menor precio por kilo', dialog(a));
});

async function inflation(a) {
  await tab(a, 'Estadísticas');
  const heading = a.page.getByRole('heading', { name: '¿Cuánto se ha encarecido tu mercado?', exact: true });
  await heading.waitFor();
  await heading.scrollIntoViewIfNeeded();
  await see(a, '¿Cómo se calcula?');
  return heading.locator('xpath=..');
}

test('E11', 'Inflación personal en Estadísticas', async (t) => {
  const a = await open(t, { state: 'inflation' });
  const card = await inflation(a);
  await see(a, 'Misma canasta: antes $69.000 · ahora $75.000', card);
  await see(a, '$6.000 más', card);
  await see(a, '+8,70 %', card);
  await shot(t);
  await accessibility(a, 'Estadísticas');
});

test('E12', 'Más cantidades al mismo precio', async (t) => {
  const a = await open(t, { state: 'moreQuantity' });
  const card = await inflation(a);
  await see(a, 'Misma canasta: antes $69.000 · ahora $69.000', card);
  await see(a, '0,00 % Variación de tu canasta', card);
  await see(a, 'Sin cambio de costo', card);
  await absent(a, /[+\-−]\d+,\d+ %/, card);
  await shot(t);
});

test('E13', 'Excluir productos sin precio comparable', async (t) => {
  for (const [state, total] of [['partialCoverage', 4], ['missingComparablePrice', 3]]) {
    const a = await open(t, { state });
    const card = await inflation(a);
    await see(a, 'Misma canasta: antes $69.000 · ahora $75.000', card);
    await see(a, '+8,70 %', card);
    await see(a, `Se compararon 2 de ${total} productos entre ambos meses. Cobertura: ${state === 'partialCoverage' ? '50,00' : '66,67'} %.`, card);
    await see(a, 'Cobertura parcial', card);
    await click(a, `Productos excluidos (${total - 2})`);
    await see(a, 'Estos productos quedaron fuera de los dos costos', card);
    await see(a, /leche/, card);
    if (state === 'partialCoverage') await see(a, /arroz/, card);
    await a.page.getByText('Estos productos quedaron fuera de los dos costos', { exact: false }).scrollIntoViewIfNeeded();
    await shot(t, state === 'partialCoverage' ? '' : 'precio-faltante');
  }
});

test('E14', 'Historial insuficiente para calcular tendencia', async (t) => {
  for (const state of ['empty', 'insufficient']) {
    const a = await open(t, { state });
    const card = await inflation(a);
    await see(a, 'Todavía falta historial para comparar', card);
    await see(a, 'al menos dos meses distintos', card);
    await absent(a, 'Variación de tu canasta', card);
    await absent(a, 'Evolución de la variación', card);
    await absent(a, /\d+(,\d+)?\s*%/, card);
    await shot(t, state);
  }
});

async function openMeals(a) {
  await tab(a, 'Recetas');
  await click(a, 'Recetas por porciones');
  await control(a, 'Generar recetas con IA').waitFor();
}
async function generateRecipes(a, recipes = llm.recipes) {
  a.ai.recipes = clone(recipes);
  await click(a, 'Generar recetas con IA');
  await see(a, 'Recetas sugeridas');
}
async function viewRecipe(a, title) {
  await click(a, `Ver receta ${title}`);
  await a.page.getByRole('heading', { name: title, exact: true }).waitFor();
}
async function planRecipe(a, title, slot) {
  await viewRecipe(a, title);
  await click(a, 'Agregar al plan');
  await click(a, slot, 'radio');
  await click(a, 'Agregar al plan');
  await see(a, 'Guardamos los cambios del plan.');
  await click(a, 'Recetas', 'radio');
}
async function saveRecipe(a) {
  await click(a, 'Guardar receta');
  await control(a, 'Receta guardada').waitFor();
}

test('E15', 'Duplicar una receta de dos a cuatro porciones', async (t) => {
  const a = await open(t);
  await openMeals(a);
  await generateRecipes(a);
  const r = llm.recipes.recipes[0];
  await viewRecipe(a, r.title);
  assert.equal(await field(a, 'Porciones').inputValue(), '2');
  await see(a, 'pechuga de pollo: 300 g (crudo)');
  await field(a, 'Porciones').fill('4');
  for (const s of ['pechuga de pollo: 600 g (crudo)', 'arroz: 400 g (crudo)', 'verduras: 200 g (crudo)']) await see(a, s);
  await saveRecipe(a);
  const saved = (await planning(a)).savedRecipes[0];
  assert.equal(saved.servings, 4);
  assert.deepEqual(saved.ingredients.map((i) => i.qty), r.ingredients.map((i) => i.qty * 2));
  await a.page.getByText('pechuga de pollo: 600 g (crudo)', { exact: true }).scrollIntoViewIfNeeded();
  await shot(t);
});

test('E16', 'Consolidar arroz de dos recetas', async (t) => {
  const a = await open(t);
  await openMeals(a);
  await generateRecipes(a);
  await planRecipe(a, llm.recipes.recipes[0].title, 'Almuerzo');
  await planRecipe(a, llm.recipes.recipes[1].title, 'Cena');
  await click(a, 'Planear mis comidas', 'radio');
  await click(a, /^Ver faltantes/);
  const rice = control(a, /^Seleccionar arroz,/i, 'checkbox');
  assert.equal(await rice.count(), 1);
  assert.equal(await rice.getAttribute('aria-label'), 'Seleccionar arroz, 500 g');
  assert.equal((await cart(a)).length, 0);
  await rice.click();
  await shot(t);
  await click(a, 'Agregar 1 al mercado');
  await until(async () => (await cart(a)).length === 1);
  const items = await cart(a);
  assert.equal(items[0].name.toLowerCase(), 'arroz');
  assert.equal(items[0].qty, 500);
  assert.equal(items[0].unit, 'g');
});

test('E17', 'Sumar energía estimada de tres comidas con datos USDA', async (t) => {
  const a = await open(t);
  await openMeals(a);
  const recipes = llm.energyRecipes.recipes;
  await generateRecipes(a, llm.energyRecipes);
  const slots = ['Desayuno', 'Almuerzo', 'Cena'];
  const observed = [];
  for (let i = 0; i < recipes.length; i++) {
    await viewRecipe(a, recipes[i].title);
    await see(a, `≈ ${llm.energyArithmetic[i]} kcal por porción`);
    await see(a, 'USDA FoodData Central');
    await absent(a, 'Cálculo parcial', dialog(a));
    const m = (await text(a, dialog(a))).match(/≈ ([\d.]+) kcal por porción/);
    observed.push(Number(m[1].replace(/\./g, '')));
    await click(a, 'Volver');
    await planRecipe(a, recipes[i].title, slots[i]);
  }
  assert.deepEqual(observed, [450, 650, 500]);
  assert.equal(observed.reduce((s, n) => s + n, 0), 1600);
  await click(a, 'Planear mis comidas', 'radio');
  await see(a, '≈ 1.600 kcal estimadas por persona');
  await see(a, 'Todas las porciones: ≈ 3.200 kcal estimadas');
  await see(a, 'Las calorías son una estimación');
  await a.page.getByText('≈ 1.600 kcal estimadas por persona', { exact: true }).scrollIntoViewIfNeeded();
  await shot(t);
});

test('E18', 'Indicar cálculo parcial sin información energética', async (t) => {
  const a = await open(t);
  await openMeals(a);
  await generateRecipes(a, llm.partialEnergyRecipes);
  const title = llm.partialEnergyRecipes.recipes[0].title;
  await viewRecipe(a, title);
  await see(a, 'Cálculo parcial: ≈ 180 kcal conocidas por porción');
  await see(a, 'Cálculo parcial: ≈ 360 kcal conocidas para toda la receta');
  await see(a, 'Sin información energética: condimento especial de la casa.');
  await see(a, 'Información energética desconocida');
  await shot(t);
  await click(a, 'Volver');
  await planRecipe(a, title, 'Almuerzo');
  await click(a, 'Planear mis comidas', 'radio');
  await see(a, 'Cálculo parcial: ≈ 180 kcal conocidas por persona');
});

async function openExpiry(a) {
  await tab(a, 'Mercado');
  await closeComposer(a);
  await click(a, 'Ver y gestionar vencimientos');
  await control(a, 'Registrar vencimiento de una compra').waitFor();
}
async function selectExpiryDate(a, n, date) {
  const [day, month, year] = date.split('/');
  await dialog(a).getByLabel(`Fecha de vencimiento del lote ${n}`, { exact: true }).fill(`${year}-${month}-${day}`);
}
async function addExpiryProduct(a, { name = 'leche', dates = [], price = 9000 } = {}) {
  await click(a, 'Agregar alimento nuevo', 'button', dialog(a));
  await field(a, 'Nombre del producto').fill(name);
  await field(a, 'Cantidad').fill(String(Math.max(1, dates.length)));
  await field(a, 'Precio total (opcional)').fill(String(price));
  for (let i = 0; i < dates.length; i++) {
    await click(a, i === 0 ? 'Agregar fecha de vencimiento' : 'Agregar lote');
    await selectExpiryDate(a, i + 1, dates[i]);
    await dialog(a).getByLabel(new RegExp(`^Cantidad del lote ${i + 1}, opcional`)).fill('1');
  }
  const before = (await cart(a)).length;
  await click(a, 'Agregar a la compra');
  await until(async () => (await cart(a)).length === before + 1, 'No se agregó el producto');
  await settle(a);
  await until(
    () => control(a, 'Registrar vencimiento de una compra', 'button', dialog(a)).isVisible(),
    'El panel de vencimientos debe permanecer abierto después de agregar el producto',
  );
}
async function showAllExpiry(a) {
  const all = control(a, 'Mis alimentos');
  if (await all.isVisible().catch(() => false)) await all.click();
}
async function expiryDetail(a, date, name = 'leche', batch = null) {
  await showAllExpiry(a);
  const suffix = batch ? `.*Lote ${batch}$` : '';
  await control(a, new RegExp(`^Ver ${name}, vencimiento ${date.replaceAll('/', '\\/')},${suffix}`), 'button', dialog(a)).click();
  await see(a, `Fecha de vencimiento: ${date}`);
}
async function backToExpiry(a) {
  await click(a, 'Volver', 'button', dialog(a));
  await control(a, 'Registrar vencimiento de una compra').waitFor();
}
async function enableReminders(a) {
  await click(a, 'Activar recordatorios');
  await until(async () => (await planning(a)).reminders.enabled);
  await settle(a);
}
const notificationLog = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('__e2e_notifications') || '[]'));
const activeNotifications = (a) => a.page.evaluate(() => window.__notifications.filter((n) => !n.closed).map((n) => ({ title: n.title, body: n.body, tag: n.tag })));
async function setTime(a, iso) {
  await a.page.evaluate((value) => localStorage.setItem('__e2e_clock', String(Date.parse(value) - performance.timeOrigin - performance.now())), iso);
  await reload(a);
  await settle(a);
}
async function batches(a) {
  return (await stored(a)).trips.flatMap((tr) => tr.items.flatMap((i) => i.expiryBatches || []));
}

test('E19', 'Comprar un producto sin fecha de vencimiento', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK });
  await startTrip(a);
  await addPhrase(a, 'leche 9000');
  await closeComposer(a);
  let items = await cart(a);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 9000);
  assert.equal((items[0].expiryBatches || []).length, 0);
  await openExpiry(a);
  await addExpiryProduct(a, { name: 'arroz', price: 5000 });
  await closeDialog(a);
  const id = await closeTrip(a);
  const s = await stored(a);
  const closed = s.trips.find((x) => x.id === id);
  assert.equal(closed.status, 'closed');
  assert.deepEqual(closed.items.map((i) => i.amount), [9000, 5000]);
  assert.deepEqual(await cart(a), []);
  assert.deepEqual(await batches(a), []);
  await reload(a);
  await tab(a, 'Historial');
  await see(a, /14\.000/);
  await tab(a, 'Mercado');
  await see(a, 'Por consumir pronto');
  assert.equal(await control(a, /^Ver .*, vencimiento/).count(), 0);
  assert.deepEqual(await notificationLog(a), []);
  await shot(t);
});

test('E20', 'Vencimiento en tres días en America/Bogota', async (t) => {
  // 22:00 del 10/01 en Bogotá ya es 11/01 en UTC.
  const a = await open(t, { clock: '2027-01-10T22:00:00-05:00' });
  assert.equal(await a.page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), 'America/Bogota');
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027'] });
  await see(a, 'vence en tres días', dialog(a));
  await enableReminders(a);
  await expiryDetail(a, '13/01/2027');
  await see(a, 'vence en tres días', dialog(a));
  assert.equal((await batches(a))[0].date, '2027-01-13');
  await shot(t);
  await reload(a);
  await see(a, 'vence en tres días');
  await setTime(a, '2027-01-11T00:01:00-05:00');
  await see(a, 'vence en dos días');
});

test('E21', 'Dos lotes con fechas y recordatorios independientes', async (t) => {
  const a = await open(t, { clock: '2027-01-10T08:00:00-05:00' });
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027', '17/01/2027'] });
  await enableReminders(a);
  const b = await batches(a);
  assert.equal(b.length, 2);
  assert.notEqual(b[0].id, b[1].id);
  assert.deepEqual(b.map((x) => x.date), ['2027-01-13', '2027-01-17']);
  assert.equal((await cart(a)).length, 1);
  await expiryDetail(a, '13/01/2027');
  await see(a, 'Recordatorio: 10/01/2027, 9:00 a. m.');
  await backToExpiry(a);
  await expiryDetail(a, '17/01/2027');
  await see(a, 'Recordatorio: 14/01/2027, 9:00 a. m.');
  await see(a, 'vence en siete días');
  await shot(t);
  assert.equal((await notificationLog(a)).length, 0);
  await setTime(a, '2027-01-10T09:01:00-05:00');
  await until(async () => (await notificationLog(a)).length === 1);
  assert.match((await notificationLog(a))[0].body, /13\/01\/2027/);
  await setTime(a, '2027-01-14T09:01:00-05:00');
  await until(async () => (await notificationLog(a)).length === 2);
  const log = await notificationLog(a);
  assert.match(log[1].body, /17\/01\/2027/);
  assert.notEqual(log[0].tag, log[1].tag);
});

test('E22', 'Consumir alimento y cancelar su recordatorio', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK });
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027', '13/01/2027', '20/01/2027'] });
  await enableReminders(a);
  await until(async () => (await activeNotifications(a)).length === 2);
  const first = (await batches(a))[0];
  await showAllExpiry(a);
  await see(a, 'Lote 1 · 13/01/2027', dialog(a));
  await see(a, 'Lote 2 · 13/01/2027', dialog(a));
  await expiryDetail(a, '13/01/2027', 'leche', 1);
  await click(a, 'Ya lo consumí');
  await until(async () => (await batches(a)).filter((b) => b.status === 'consumed').length === 1);
  const after = await batches(a);
  assert.equal(after.find((b) => b.id === first.id).status, 'consumed');
  assert.equal(after.filter((b) => b.status === 'available').length, 2);
  await until(async () => (await activeNotifications(a)).length === 1, 'No se cerró la notificación del lote consumido');
  await expiryDetail(a, '13/01/2027', 'leche', 2);
  await click(a, 'Ya lo consumí');
  await until(async () => (await batches(a)).filter((b) => b.status === 'consumed').length === 2);
  // Consumir también un lote cuyo recordatorio todavía no ha llegado.
  await expiryDetail(a, '20/01/2027', 'leche', 3);
  await see(a, 'Recordatorio: 17/01/2027, 9:00 a. m.');
  await click(a, 'Ya lo consumí');
  await until(async () => (await batches(a)).every((b) => b.status === 'consumed'));
  await until(async () => (await activeNotifications(a)).length === 0);
  await see(a, 'No tienes alimentos disponibles con fecha de vencimiento.', dialog(a));
  assert.equal(await control(a, /^Ver leche, vencimiento/).count(), 0);
  await shot(t);
  await setTime(a, '2027-01-17T10:00:00-05:00');
  assert.equal((await notificationLog(a)).length, 2, 'Se mostró una notificación de un alimento consumido');
  await see(a, 'Por consumir pronto');
  await absent(a, /\d+ alimentos? vence/);
  await see(a, 'Agrega una fecha de vencimiento cuando quieras');
  assert.equal(await control(a, /^Ver leche, vencimiento/).count(), 0);
});

test('E23', 'Cambiar vencimiento y reprogramar sin duplicados', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK });
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027'] });
  await enableReminders(a);
  await until(async () => (await notificationLog(a)).length === 1);
  const original = (await batches(a))[0];
  await expiryDetail(a, '13/01/2027');
  await click(a, 'Actualizar vencimientos');
  // El selector nativo no admite fechas inexistentes; una fecha vacía tampoco se guarda.
  await dialog(a).getByLabel('Fecha de vencimiento del lote 1', { exact: true }).fill('');
  await click(a, 'Guardar vencimientos');
  await see(a, /Revisa la fecha del lote 1/, dialog(a));
  assert.equal((await batches(a))[0].date, '2027-01-13');
  await selectExpiryDate(a, 1, '09/01/2027');
  await see(a, /La fecha 09\/01\/2027 ya pasó/, dialog(a));
  await selectExpiryDate(a, 1, '20/01/2027');
  const batchQty = dialog(a).getByLabel(/^Cantidad del lote 1, opcional/);
  await batchQty.fill('30');
  await see(a, /Los lotes suman/, dialog(a));
  await click(a, 'Guardar vencimientos');
  assert.equal((await batches(a))[0].date, '2027-01-13');
  assert.equal((await batches(a))[0].qty, 1);
  await batchQty.fill('1');
  await click(a, 'Guardar vencimientos');
  await until(async () => (await batches(a))[0].date === '2027-01-20');
  await see(a, 'Recordatorio: 17/01/2027, 9:00 a. m.');
  await until(async () => (await activeNotifications(a)).length === 0, 'La notificación anterior sigue visible');
  assert.equal((await batches(a)).length, 1);
  assert.equal((await batches(a))[0].id, original.id);
  await shot(t);
  await setTime(a, '2027-01-12T10:00:00-05:00');
  assert.equal((await notificationLog(a)).length, 1);
  await setTime(a, '2027-01-17T09:01:00-05:00');
  await until(async () => (await notificationLog(a)).length === 2);
  assert.match((await notificationLog(a))[1].body, /20\/01\/2027/);
  await reload(a);
  await settle(a);
  assert.equal((await notificationLog(a)).length, 2);
  await openExpiry(a);
  await showAllExpiry(a);
  assert.equal(await control(a, /^Ver leche, vencimiento/, 'button', dialog(a)).count(), 1);
});

test('E24', 'Denegar notificaciones y conservar avisos internos', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK, notifications: 'denied' });
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027'] });
  await enableReminders(a);
  await see(a, 'El navegador bloqueó las notificaciones. Verás los recordatorios dentro de MercApp.');
  await closeDialog(a);
  await see(a, 'Por consumir pronto');
  await see(a, '1 alimento vence en tres días');
  await see(a, 'vence en tres días');
  await reload(a);
  await see(a, 'Por consumir pronto');
  await see(a, '1 alimento vence en tres días');
  assert.deepEqual(await notificationLog(a), []);
  await shot(t);

  // También se deniega la solicitud cuando el permiso inicial aún no estaba decidido.
  const c = await open(t, { clock: EXPIRY_CLOCK, notifications: 'deny-request' });
  await reload(c);
  await openExpiry(c);
  await addExpiryProduct(c, { dates: ['13/01/2027'] });
  await enableReminders(c);
  assert.equal(await c.page.evaluate(() => localStorage.getItem('__e2e_permission_requests')), '1');
  await see(c, 'El navegador bloqueó las notificaciones.');
  await closeDialog(c);
  await see(c, 'Por consumir pronto');
  await see(c, '1 alimento vence en tres días');
  assert.deepEqual(await notificationLog(c), []);
  t.current = a;
});

test('E25', 'Persistencia tras recargar y cerrar inesperadamente', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK });
  await onboard(a, { allergy: true });
  await proposalReady(a);
  await selectProducts(a, ['Arroz']);
  await click(a, 'Listo');
  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027'] });
  await enableReminders(a);
  await closeDialog(a);
  await openMeals(a);
  await generateRecipes(a);
  await viewRecipe(a, llm.recipes.recipes[0].title);
  await saveRecipe(a);
  await click(a, 'Agregar al plan');
  await click(a, 'Agregar al plan');
  await see(a, 'Guardamos los cambios del plan.');

  const before = await stored(a);
  assert.ok(before.planning.profile);
  assert.equal(before.planning.savedRecipes.length, 1);
  assert.equal(before.planning.meals.length, 1);

  const verify = async () => {
    const s = await stored(a);
    assert.deepEqual(s.planning, before.planning);
    assert.deepEqual(s.trips, before.trips);
    await tab(a, 'Cuenta');
  await click(a, 'Ajustes');
    await see(a, '2 personas · 7 días');
    await tab(a, 'Mercado');
    await see(a, /arroz/i);
    await see(a, /leche/i);
    await see(a, 'vence en tres días');
    await openMeals(a);
    await click(a, 'Guardadas', 'radio');
    await viewRecipe(a, llm.recipes.recipes[0].title);
    await see(a, 'pechuga de pollo: 300 g');
  };
  await reload(a);
  await verify();

  // Cerrar la página sin salir de la pantalla ni guardar de nuevo.
  await a.page.close({ runBeforeUnload: false });
  await a.attach(await a.context.newPage());
  await verify();
  await shot(t);
});

test('E26', 'Funciones locales sin conexión', async (t) => {
  const a = await open(t, { clock: EXPIRY_CLOCK, cloud: true });
  await onboard(a, { skip: true });
  await proposalReady(a);
  await click(a, 'Listo');
  const before = await planning(a);

  await a.context.setOffline(true);
  // El proveedor simulado seguiría respondiendo: la aplicación debe evitar enviarle solicitudes.
  const offlineRequests = [];
  a.page.on('request', (r) => { if (r.url().startsWith(AI_HOST)) offlineRequests.push(r.url()); });
  assert.equal(await a.page.evaluate(() => navigator.onLine), false);
  await startTrip(a);
  await addPhrase(a, 'papa 8 mil');
  await closeComposer(a);
  const initial = await cart(a);
  assert.equal(initial.length, 1);

  await openProposal(a);
  await click(a, 'Crear propuesta');
  await see(a, /No hay conexión/);
  assert.deepEqual(await cart(a), initial);
  assert.deepEqual(await planning(a), before);
  await shot(t, 'ia');
  await click(a, 'Usar recomendaciones locales');
  await proposalReady(a);
  await see(a, 'Recomendaciones locales');
  await click(a, 'Listo');

  await openCompare(a);
  await upload(a, 'coffee-a.png', llm.coffeeA);
  await see(a, /No pudimos leer la foto/, undefined, 15000);
  assert.equal(await control(a, 'Escribir producto', 'button', dialog(a)).count(), 1);
  await click(a, 'Escribir producto', 'button', dialog(a));
  await field(a, 'Nombre del producto, producto A').fill('Café');
  await field(a, 'Precio total (COP), producto A').fill('10000');
  await field(a, 'Contenido neto, producto A').fill('500');
  await click(a, 'Unidad: gramo (g), producto A', 'radio');
  await click(a, 'Guardar producto');
  await manualProduct(a, 'B', { price: 18000, content: 1, unit: 'kg' });
  await showComparison(a);
  await see(a, '$18.000 / kg');
  await closeDialog(a);
  await click(a, 'Salir');
  await confirmAppDialog(a.page, { optional: true });

  await openMeals(a);
  await click(a, 'Generar recetas con IA');
  await see(a, 'No pudimos generar recetas con IA.', undefined, 15000);
  assert.deepEqual(offlineRequests, [], 'Se enviaron solicitudes al proveedor en la nube sin conexión');
  await viewRecipe(a, 'Pollo con arroz y verduras');
  await saveRecipe(a);
  await closeDialog(a);

  await openExpiry(a);
  await addExpiryProduct(a, { dates: ['13/01/2027'] });
  await closeDialog(a);
  await see(a, 'vence en tres días');
  await closeTrip(a);
  await tab(a, 'Historial');
  await see(a, /17\.000/);
  await shot(t, 'historial');
  t.notes.push('Se desconectó la red después de cargar la aplicación. No se comprobó la apertura inicial de la web sin conexión.');
});

test('E27', 'Preservar compras históricas anteriores a la actualización', async (t) => {
  const a = await open(t, { state: 'legacy' });
  const legacy = states.legacy.trips[0];
  await tab(a, 'Historial');
  await see(a, 'Éxito');
  await see(a, /13\.800/);
  await a.page.getByText('Éxito', { exact: false }).first().click();
  await see(a, /4\.800/);
  await see(a, /9\.000/);
  const historyText = await text(a);
  t.notes.push(`Historial visible: ${historyText.slice(0, 1200)}`);
  await shot(t);

  await reload(a);
  await onboard(a, { skip: true });
  await proposalReady(a);
  const planned = (await planning(a)).proposal.items.find((i) => i.name === 'Arroz');
  await see(a, `Estimado: $${Math.round(planned.qty * planned.usage.size * 4.8).toLocaleString('es-CO')}`);
  await selectProducts(a, ['Arroz']);
  await click(a, 'Listo');
  await reload(a);
  const after = (await stored(a)).trips.find((x) => x.id === legacy.id);
  assert.deepEqual(after, legacy);
  await tab(a, 'Historial');
  await see(a, 'Éxito');
  await see(a, /13\.800/);
});

async function layout(a, label, issues) {
  await a.page.waitForTimeout(200);
  const found = await a.page.evaluate((label) => {
    const width = window.innerWidth;
    const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].filter((e) => e.getClientRects().length);
    const root = dialogs.at(-1) || document.body;
    const problems = [];
    if (document.documentElement.scrollWidth > width + 1) problems.push(`${label}: documento de ${document.documentElement.scrollWidth}px en ${width}px`);
    const selector = 'button,[role="button"],[role="radio"],[role="checkbox"],[role="tab"],input,textarea,h1,h2,[dir="auto"]';
    for (const el of root.querySelectorAll(selector)) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      // Los carruseles horizontales intencionales permiten desplazar su contenido.
      let horizontal = false;
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if ((ps.overflowX === 'auto' || ps.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) horizontal = true;
      }
      if (horizontal) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 90);
      if (r.left < -1 || r.right > width + 1) {
        problems.push(`${label}: "${name}" fuera del ancho (${Math.round(r.left)}–${Math.round(r.right)} de ${width}px)`);
      }
      const isText = el.matches('[dir="auto"]') && el.children.length === 0;
      if (isText && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) &&
          (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) {
        problems.push(`${label}: texto recortado "${name}"`);
      }
    }
    return [...new Set(problems)];
  }, label);
  issues.push(...found);
}

async function reachable(a, locator, label, issues) {
  try {
    await locator.scrollIntoViewIfNeeded({ timeout: 5000 });
    const result = await locator.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return {
        ok: !!hit && (el === hit || el.contains(hit) || hit.contains(el)),
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
        hit: hit ? (hit.getAttribute('aria-label') || hit.textContent || hit.tagName).trim().slice(0, 80) : null,
      };
    });
    if (!result.ok) issues.push(`${label}: acción cubierta u oculta ${JSON.stringify(result)}`);
  } catch (e) {
    issues.push(`${label}: acción inaccesible: ${e.message.split('\n')[0]}`);
  }
}

test('E28', 'Resoluciones móviles y escritorio, accesibilidad y teclado', async (t) => {
  const issues = [];
  t.layoutIssues = issues;
  for (const width of [320, 375, 430, 1280]) {
    const a = await open(t, { state: 'inflation', width, height: width === 1280 ? 800 : 740 });
    const check = async (label, action) => {
      await layout(a, `${width}px ${label}`, issues);
      if (action) await reachable(a, action, `${width}px ${label}`, issues);
      try {
        await accessibility(a, `${width}px ${label}`);
      } catch (e) {
        issues.push(`${width}px ${label}: ${e.message}`);
      }
    };
    await check('Mercado', control(a, 'Proponer mi mercado'));
    await openProposal(a);
    await check('Onboarding', control(a, 'Siguiente'));
    await shot(t, `${width}-onboarding`);
    await click(a, 'Dos personas', 'radio');
    await click(a, 'Siguiente');
    await click(a, 'Una semana', 'radio');
    await click(a, 'Siguiente');
    await click(a, 'Omitir esta pregunta');
    await click(a, 'Alergias declaradas', 'checkbox');
    await click(a, 'Maní: Alergias declaradas', 'checkbox');
    await check('Alergias', control(a, 'Siguiente'));
    await click(a, 'Siguiente');
    await click(a, 'Crear propuesta');
    await proposalReady(a);
    await check('Propuesta', control(a, 'Listo'));
    await click(a, 'Listo');

    await coffeeComparison(a);
    await check('Comparación', control(a, 'Atrás'));
    await shot(t, `${width}-comparacion`);
    await click(a, 'Editar producto A');
    await check('Edición de producto', control(a, 'Guardar producto'));
    await closeDialog(a);
    await click(a, 'Salir');
    await confirmAppDialog(a.page, { optional: true });

    const card = await inflation(a);
    await check('Estadísticas', card.getByRole('radio', { name: 'Comparar precios: Todo' }));
    await shot(t, `${width}-estadisticas`);

    await openMeals(a);
    await generateRecipes(a);
    await viewRecipe(a, llm.recipes.recipes[0].title);
    await check('Receta', control(a, 'Agregar al plan'));
    await click(a, 'Agregar al plan');
    await click(a, 'Agregar al plan');
    await see(a, 'Guardamos los cambios del plan.');
    await check('Plan de comidas', control(a, /^Ver faltantes/));
    await closeDialog(a);

    await openExpiry(a);
    await addExpiryProduct(a, { dates: ['18/12/2026', '25/12/2026'] });
    await showAllExpiry(a);
    await check('Vencimientos', control(a, 'Agregar alimento nuevo', 'button', dialog(a)));
    await expiryDetail(a, '18/12/2026');
    await check('Detalle de vencimiento', control(a, 'Ya lo consumí'));
    await click(a, 'Actualizar vencimientos');
    await check('Edición de vencimientos', control(a, 'Guardar vencimientos'));
    await shot(t, `${width}-vencimientos`);
    await click(a, 'Cancelar');

    await reload(a);
    const stats = control(a, 'Estadísticas', 'tab');
    await tabTo(a, stats);
    await a.page.keyboard.press('Enter');
    await a.page.getByRole('heading', { name: '¿Cuánto se ha encarecido tu mercado?' }).waitFor();

    await tab(a, 'Mercado');
    await tabTo(a, control(a, 'Comparar productos'));
    await a.page.keyboard.press('Enter');
    await see(a, 'Agrega el primer producto');
    await tabTo(a, control(a, 'Escribir producto'));
    await a.page.keyboard.press('Enter');
    const name = field(a, 'Nombre del producto, producto A');
    await tabTo(a, name);
    await a.page.keyboard.type('Café');
    assert.equal(await name.inputValue(), 'Café');
    await tabTo(a, control(a, 'Guardar producto'));
    await a.page.keyboard.press('Enter');
    await see(a, 'Completa o corrige los campos marcados');
    await a.context.close();
    t.current = a;
  }
  t.layoutIssues = [...new Set(issues)];
  assert.deepEqual(t.layoutIssues, [], 'Problemas de diseño o accesibilidad');
});

async function releaseLate(a) {
  for (const route of a.ai.pending || []) {
    await route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'application/json',
      body: JSON.stringify({ message: { content: JSON.stringify({ invalid: true }) } }),
    }).catch(() => {});
  }
  a.ai.pending = [];
}

test('E29', 'Respuesta inválida y timeout del LLM', async (t) => {
  const a = await open(t);
  await onboard(a, { skip: true });
  await proposalReady(a);
  await selectProducts(a, ['Arroz']);
  await click(a, 'Ver perfil guardado');
  const before = await stored(a);

  const invalid = [
    ['JSON malformado', 'esto no es JSON'],
    ['contrato anterior', { items: [{ name: 'arroz', qty: 1, unit: 'kg', category: 'granos' }] }],
    ['comida incompleta', { meals: [{ slot: 'almuerzo', title: 'Arroz' }] }],
    ['estructura incorrecta', { meals: 'arroz' }],
  ];
  for (const [label, value] of invalid) {
    a.ai.override = value;
    await click(a, 'Crear propuesta');
    await see(a, 'No pudimos validar la propuesta.');
    assert.deepEqual(await stored(a), before, `Cambió el estado: ${label}`);
    await click(a, 'Ver perfil guardado');
  }

  a.ai.override = undefined;
  a.ai.mode = 'timeout';
  await click(a, 'Crear propuesta');
  await see(a, 'La IA tardó demasiado en responder.', undefined, 15000);
  await releaseLate(a);
  await settle(a);
  assert.deepEqual(await stored(a), before);
  await shot(t, 'propuesta');
  await click(a, 'Ver perfil guardado');
  await closeDialog(a);

  a.ai.mode = 'ok';
  await openCompare(a);
  await manualProduct(a, 'A', { price: 22400, content: 425, unit: 'g' });
  const missingBasis = clone(llm.coffeeB);
  delete missingBasis.contentBasis;
  for (const value of ['respuesta inválida', { ...llm.coffeeB, price: -100 }, missingBasis]) {
    a.ai.override = value;
    await upload(a, 'coffee-b.png');
    await see(a, 'La respuesta del análisis no es válida.');
    await click(a, 'Atrás', 'button', dialog(a));
    await see(a, 'A · Café', dialog(a));
    assert.equal(await control(a, 'Editar producto A').count(), 1);
    assert.equal(await control(a, 'Editar producto B').count(), 0);
    assert.deepEqual(await stored(a), before);
  }
  a.ai.override = undefined;
  a.ai.mode = 'timeout';
  await upload(a, 'coffee-b.png');
  await see(a, 'El análisis de la foto tardó demasiado.', undefined, 50000);
  await releaseLate(a);
  assert.deepEqual(await stored(a), before);
  await shot(t, 'foto');
  await click(a, 'Atrás', 'button', dialog(a));
  await see(a, 'A · Café', dialog(a));
  assert.equal(await control(a, 'Editar producto B').count(), 0);
  await closeDialog(a);
  await click(a, 'Salir');
  await confirmAppDialog(a.page, { optional: true });

  await openMeals(a);
  a.ai.mode = 'ok';
  a.ai.override = { recipes: [{ title: 'Receta inválida', servings: 2, ingredients: [] }] };
  await click(a, 'Generar recetas con IA');
  await see(a, 'No pudimos generar recetas con IA.');
  assert.equal(await control(a, 'Ver receta Receta inválida').count(), 0);
  assert.deepEqual(await stored(a), before);

  a.ai.override = undefined;
  a.ai.mode = 'timeout';
  await click(a, 'Generar recetas con IA');
  await until(() => (a.ai.pending || []).length > 0);
  await see(a, 'No pudimos generar recetas con IA.', undefined, 15000);
  await releaseLate(a);
  await settle(a);
  assert.deepEqual(await stored(a), before);
  await reload(a);
  assert.deepEqual((await stored(a)).planning, before.planning);
});

const requested = (process.env.E2E_ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const unknown = requested.filter((id) => !tests.some((t) => t.id === id));
if (unknown.length) {
  console.error(`Escenarios desconocidos: ${unknown.join(', ')}. Valores válidos: E01–E29.`);
  process.exit(2);
}
const selected = requested.length ? tests.filter((t) => requested.includes(t.id)) : tests;
fs.mkdirSync(OUT, { recursive: true });
// Elimina solo las capturas anteriores de los escenarios que se vuelven a ejecutar.
for (const file of fs.readdirSync(OUT)) {
  const id = file.match(/^(E\d{2})(?:-.*)?\.jpg$/)?.[1];
  if (id && selected.some((t) => t.id === id)) fs.unlinkSync(path.join(OUT, file));
}

let browser;
const results = [];
const startedAt = new Date().toISOString();
try {
  const response = await fetch(BASE);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
} catch (e) {
  for (const tc of selected) results.push({ id: tc.id, scenario: tc.scenario, status: 'BLOCKED', error: `No se pudo iniciar: ${e.message}` });
}

function saveResults() {
  const summary = { PASS: 0, FAIL: 0, BLOCKED: 0 };
  for (const r of results) summary[r.status]++;
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({
    startedAt,
    updatedAt: new Date().toISOString(),
    baseUrl: BASE,
    timezone: 'America/Bogota',
    evidence: 'Interfaz web real en Chrome; respuestas LLM, reloj y notificaciones simulados.',
    summary,
    results,
  }, null, 2) + '\n');
}

if (browser) {
  try {
    for (const tc of selected) {
      const t = { id: tc.id, contexts: [], current: null, screenshots: [], accessibility: [], notes: [], pageErrors: [] };
      const start = Date.now();
      let status = 'PASS';
      let error;
      try {
        await tc.fn(t);
        assert.deepEqual(t.pageErrors, [], 'Errores no controlados en la página');
      } catch (e) {
        status = 'FAIL';
        error = e.stack || String(e);
      }
      if (status === 'FAIL' || !t.screenshots.length) {
        try { await shot(t, status === 'FAIL' ? 'fallo' : ''); } catch (e) { t.notes.push(`No se pudo capturar: ${e.message}`); }
      }
      const row = {
        id: tc.id, scenario: tc.scenario, status, durationMs: Date.now() - start,
        ...(error ? { error } : {}),
        screenshots: t.screenshots, accessibility: t.accessibility, notes: t.notes,
        ...(t.layoutIssues ? { layoutIssues: t.layoutIssues } : {}),
        pageErrors: t.pageErrors,
      };
      results.push(row);
      console.log(`${status} ${tc.id} ${tc.scenario} (${Math.round(row.durationMs / 1000)} s)`);
      if (error) console.log(error.split('\n').slice(0, 12).join('\n'));
      saveResults();
      for (const c of t.contexts) await c.close().catch(() => {});
    }
  } finally {
    await browser.close();
  }
}
saveResults();
console.log(JSON.stringify(Object.fromEntries(['PASS', 'FAIL', 'BLOCKED'].map((s) => [s, results.filter((r) => r.status === s).length]))));
process.exitCode = results.some((r) => r.status !== 'PASS') ? 1 : 0;
