/**
 * Aceptación del rediseño en la interfaz web. Complementa e2e-evolution.mjs y e2e-remediation.mjs.
 * Uso: E2E_BASE_URL=http://127.0.0.1:8094/ E2E_OUT=/tmp/qa-design/design node scripts/e2e-design.mjs
 * E2E_ONLY=B01,F01 limita los escenarios. Todos los datos son ficticios.
 */
import { chromium } from 'playwright-core';
import { acceptAppConfirm, confirmAppDialog } from './accept-confirm.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:8094/';
const OUT = path.resolve(process.env.E2E_OUT || '/tmp/qa-design/design');
const WIDTHS = (process.env.VISUAL_WIDTHS || '320,375,390,430').split(',').map(Number);
const fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/evolution/states.json'), 'utf8'));
const llm = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/evolution/llm.json'), 'utf8'));
const AI = 'http://127.0.0.1:11434';
fs.mkdirSync(OUT, { recursive: true });

const tests = [];
const test = (id, scenario, fn) => tests.push({ id, scenario, fn });
const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const day = (month, d = 10) => `${month}-${String(d).padStart(2, '0')}T15:00:00.000Z`;
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthName = (key) => `${months[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`;

function line(name, amount, category = 'otros', extra = {}) {
  return { name, amount, category, qty: 1, unit: 'und', ...extra };
}
function fixture(budget = 450000) {
  const s = structuredClone(fixtures.empty);
  s.settings.monthlyBudget = budget;
  return s;
}
function addTrip(s, date, items, extra = {}) {
  const n = s.trips.length + 1;
  const id = `trip_fixture_${n}`;
  const trip = {
    id, createdAt: date, closedAt: date, storeName: `Tienda ficticia ${String.fromCharCode(64 + n)}`,
    budget: 450000, status: 'closed', receipt: null, sync: null,
    items: items.map((it, i) => ({
      id: `item_fixture_${n}_${i}`, createdAt: date, needsReview: false,
      unitPrice: it.amount == null ? null : Math.round(it.amount / it.qty), ...it,
    })),
    ...extra,
  };
  if (trip.status !== 'closed') {
    trip.closedAt = null;
    s.activeTripId = id;
  }
  s.trips.push(trip);
  if (trip.status === 'closed' && !trip.voided && !trip.excludeFromStats) {
    for (const it of trip.items) {
      const key = it.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
      const p = s.products[key] || { name: it.name, category: it.category, photos: [], priceHistory: [] };
      p.priceHistory.push({
        date, unitPrice: it.unitPrice, qty: it.qty, unit: it.unit, amount: it.amount, tripId: id,
        packQty: it.packQty ?? null, packUnit: it.packUnit ?? null,
      });
      s.products[key] = p;
    }
  }
  return trip;
}
const simple = (amount, name = 'compra', category = 'otros') => [line(name, amount, category)];
const b01 = () => {
  const s = fixture(100000);
  addTrip(s, day('2026-12', 15), [
    line('arroz', 23000, 'granos'), line('carne', 18750, 'proteina'), line('yogur', 12000, 'lacteos'),
  ], { status: 'open', budget: 100000 });
  return s;
};
const monthly = () => {
  const s = fixture(150000);
  addTrip(s, day('2026-12'), simple(107676, 'diciembre', 'granos'));
  addTrip(s, day('2027-01', 5), simple(92700, 'enero uno', 'proteina'));
  addTrip(s, day('2027-01', 20), simple(40400, 'enero dos', 'lacteos'));
  addTrip(s, day('2027-02'), simple(106000, 'febrero', 'frutas'));
  return s;
};
const proteinItems = () => [
  line('pechuga', 24000, 'proteina'), line('huevos', 19500, 'proteina'), line('carne', 18750, 'proteina'),
  line('arroz', 23000, 'granos'), line('leche', 21800, 'lacteos'), line('tomate', 12300, 'verduras'),
  line('pan', 6900, 'harinas'), line('jabón', 6000, 'aseo'), line('banano', 4500, 'frutas'),
];
const prices = () => {
  const s = fixture();
  [18000, 19000, 19000, 19500].forEach((p, i) => {
    const items = [line('huevos x30', p, 'proteina', { unit: 'cubeta', packQty: 30, packUnit: 'und' })];
    if (i === 0) {
      items.push(line('café', 20000, 'bebidas', { packQty: 500, packUnit: 'g' }));
      items.push(line('arroz', 5000, 'granos', { unit: 'kg' }));
      items.push(line('sal', 2000, 'otros'));
    }
    if (i === 3) {
      items.push(line('café', 38000, 'bebidas', { packQty: 1, packUnit: 'kg' }));
      items.push(line('arroz', 5000, 'granos', { unit: 'kg' }));
    }
    addTrip(s, day('2026-11', i + 1), items);
  });
  return s;
};

let browser;
async function until(fn, message = 'Condición no cumplida', timeout = 8000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${message}${last instanceof Error ? `: ${last.message}` : ''}`);
}

async function open(t, o = {}) {
  const state = o.state || fixture();
  const context = await browser.newContext({
    viewport: { width: o.width || 375, height: o.height || 844 },
    locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: o.motion || 'reduce',
    hasTouch: true,
  });
  t.contexts.push(context);
  const a = { t, context, page: null, ai: { mode: 'ok', value: undefined, requests: [], pending: [] }, external: [], errors: [] };
  await context.addInitScript(({ state, clock, tour, safe }) => {
    if (window !== window.top || location.protocol === 'about:') return;
    const RealDate = Date;
    if (!localStorage.getItem('__qa_init')) {
      if (state) localStorage.setItem('demeter_mercado_v1', JSON.stringify(state));
      if (!tour) localStorage.setItem('@tour_guide:mercapp-welcome-v3', 'completed');
      localStorage.setItem('__qa_clock', String(Date.parse(clock) - RealDate.now()));
      localStorage.setItem('__qa_init', '1');
    }
    const now = () => RealDate.now() + Number(localStorage.getItem('__qa_clock'));
    class FakeDate extends RealDate {
      constructor(...args) { if (args.length) super(...args); else super(now()); }
      static now() { return now(); }
    }
    window.Date = FakeDate;
    if (safe) {
      // Emulación del área segura que lee react-native-safe-area-context en web.
      const apply = () => {
        const style = document.createElement('style');
        style.textContent = ':root { --safe-area-inset-top: 20px; --safe-area-inset-bottom: 34px; }';
        document.documentElement.appendChild(style);
      };
      apply();
    }
  }, { state: o.fresh ? null : state, clock: o.clock || '2026-12-20T10:00:00-05:00', tour: !!o.tour, safe: !!o.safe });

  const origin = new URL(BASE).origin;
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(AI)) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      let body = {};
      try { body = req.postDataJSON() || {}; } catch {}
      const user = body.messages?.filter((m) => m.role === 'user').at(-1);
      const prompt = typeof user?.content === 'string' ? user.content
        : Array.isArray(user?.content) ? user.content.filter((p) => p.type === 'text').map((p) => p.text).join('\n') : '';
      const kind = prompt.startsWith('Lee la fotografía') ? 'photo' : prompt.startsWith('Eres chef') ? 'recipes' : 'proposal';
      a.ai.requests.push(kind);
      if (a.ai.mode === 'timeout') { a.ai.pending.push(route); return; }
      if (a.ai.mode === 'error') return route.fulfill({ status: 500, headers: cors, body: 'InternalError: stack trace' }).catch(() => {});
      const value = a.ai.value !== undefined ? a.ai.value : kind === 'photo' ? llm.coffeeA : kind === 'recipes' ? llm.recipes : llm.proposal;
      const content = typeof value === 'string' ? value : JSON.stringify(value);
      return route.fulfill({
        status: 200, headers: cors, contentType: 'application/json',
        body: JSON.stringify({ message: { content }, choices: [{ message: { content } }] }),
      }).catch(() => {});
    }
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    a.external.push(url);
    return route.abort('internetdisconnected').catch(() => {});
  });
  a.page = await context.newPage();
  a.page.setDefaultTimeout(8000);
  a.page.setDefaultNavigationTimeout(60000);
  await acceptAppConfirm(a.page);
  a.page.on('pageerror', (e) => t.pageErrors.push(e.message));
  t.current = a;
  await a.page.goto(BASE, { waitUntil: 'domcontentloaded' });
  if (!o.tour) await ready(a);
  else await a.page.waitForTimeout(2500);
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
async function cart(a) {
  const s = await stored(a);
  return s?.trips.find((x) => x.id === s.activeTripId)?.items || [];
}
const dialog = (a) => a.page.getByRole('dialog').last();
const control = (a, name, role = 'button', scope) => (scope || a.page).getByRole(role, { name, exact: typeof name === 'string' });
async function click(a, name, role = 'button', scope) {
  await control(a, name, role, scope).click();
  await a.page.waitForTimeout(150);
}
async function text(a, scope) { return norm(await (scope || a.page.locator('body')).innerText()); }
async function see(a, expected, scope, timeout = 8000) {
  let actual = '';
  try {
    await until(async () => {
      actual = await text(a, scope);
      return expected instanceof RegExp ? expected.test(actual) : actual.includes(norm(expected));
    }, '', timeout);
  } catch {
    throw new Error(`No se encontró ${String(expected)}. Texto visible: ${actual.slice(0, 2200)}`);
  }
}
async function seeAll(a, values, scope) { for (const v of values) await see(a, v, scope); }
async function tab(a, name) {
  await click(a, name, 'tab');
  await a.page.waitForTimeout(200);
}
async function shot(a, name) {
  const file = path.join(OUT, `${a.t.id}-${name}.jpg`);
  await a.page.screenshot({ path: file, type: 'jpeg', quality: 70, animations: 'disabled', timeout: 10000 });
  if (!a.t.screenshots.includes(file)) a.t.screenshots.push(file);
  return file;
}
async function start(a, budget) {
  if (await a.page.getByText('¿Listos para el mercado?').isVisible().catch(() => false)) {
    await a.page.getByLabel('Presupuesto de este mercado').fill(String(budget));
    await click(a, '¡Empezar!');
    await a.page.getByText('Vas llevando').waitFor();
  }
}
async function enter(a, phrase) {
  const input = a.page.getByPlaceholder('Ej: papa 8 mil');
  if (!(await input.isVisible().catch(() => false))) await click(a, 'Agregar producto');
  await input.fill(phrase);
  await input.press('Enter');
  await a.page.waitForTimeout(450);
}
async function add(a, phrase) {
  const before = (await cart(a)).length;
  await enter(a, phrase);
  const confirm = control(a, 'El precio era el total');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await until(async () => (await cart(a)).length === before + 1, `No se agregó: ${phrase}`);
}
async function closeComposer(a) {
  const c = control(a, 'Cerrar barra de escritura');
  if (await c.isVisible().catch(() => false)) await c.click();
}
async function month(a, key) {
  await click(a, 'Elegir periodo');
  await click(a, `Elegir mes ${monthName(key)}`);
}
const section = (a, heading) => a.page.getByRole('heading', { name: heading, exact: true })
  .locator(heading === 'Cambios de precio' ? 'xpath=../..' : 'xpath=..');
async function summary(a) {
  // El resumen mensual es el contenedor de la superficie principal y sus indicadores.
  return text(a, a.page.getByRole('progressbar', { name: 'Presupuesto utilizado' }).locator('xpath=../../..').first());
}
async function checkMonth(a, key, values) {
  await month(a, key);
  const hero = a.page.getByRole('progressbar').first().locator('xpath=../../..');
  await seeAll(a, values, hero);
  const value = await text(a, hero);
  a.t.notes.push(`${monthName(key)}: ${value}`);
  return value;
}
async function edit(a, name) {
  await closeComposer(a);
  const product = a.page.getByText(new RegExp(`^${name}$`, 'i')).last();
  if (!(await product.isVisible().catch(() => false))) await scrollEnd(a);
  await product.click();
  await dialog(a).waitFor();
}
async function saveEdit(a) {
  await dialog(a).getByText('Listo', { exact: true }).click();
  await a.page.waitForTimeout(300);
}
async function scrollEnd(a) {
  await a.page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter((e) => e.getClientRects().length);
    const root = dialogs.at(-1) || document.body;
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const cs = getComputedStyle(el);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await a.page.waitForTimeout(250);
}

/** Auditoría automática del contenido visible. Los hallazgos se revisan después en las capturas. */
async function audit(a, label) {
  await a.page.waitForTimeout(350);
  const result = await a.page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter((e) => e.getClientRects().length);
    const root = dialogs.at(-1) || document.body;
    const W = innerWidth, H = innerHeight;
    const parse = (c) => {
      const m = String(c).match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const blend = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
    const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      for (let p = el; p; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      }
      return true;
    };
    const name = (el) => (el.getAttribute('aria-label') || el.innerText || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 100);
    const out = { overflow: document.documentElement.scrollWidth > W + 1, clipped: [], contrast: [], smallTargets: [], unnamed: [], overlaps: [], technical: [], images: [], text: root.innerText };
    const texts = [];
    for (const el of root.querySelectorAll('*')) {
      if (!visible(el)) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      if (!own) continue;
      const cs = getComputedStyle(el);
      const svg = el instanceof SVGElement;
      if (el.closest('[aria-hidden="true"]') && !/[a-zA-Záéíóúñ0-9$]{2}/.test(own)) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = svg ? el.getBoundingClientRect() : range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let horizontal = false;
      for (let p = el; p; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if ((ps.overflowX === 'auto' || ps.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) horizontal = true;
      }
      if (!horizontal && (r.left < -1 || r.right > W + 1)) out.clipped.push({ text: own, reason: 'fuera del ancho', left: Math.round(r.left), right: Math.round(r.right) });
      let scrollX = false, scrollY = false;
      for (let p = el; p && p !== root.parentElement; p = p.parentElement) {
        const ps = getComputedStyle(p);
        const pr = p.getBoundingClientRect();
        if (p !== el && ['auto', 'scroll'].includes(ps.overflowX) && p.scrollWidth > p.clientWidth + 1) scrollX = true;
        if (p !== el && (['auto', 'scroll'].includes(ps.overflowY) || (ps.overflowY === 'hidden' && p.scrollHeight > p.clientHeight + 4)) && p.scrollHeight > p.clientHeight + 4) scrollY = true;
        if (!scrollX && ['hidden', 'clip'].includes(ps.overflowX) && (r.left < pr.left - 2 || r.right > pr.right + 2)) {
          out.clipped.push({ text: own, reason: 'recorte horizontal' }); break;
        }
        if (!scrollY && ['hidden', 'clip'].includes(ps.overflowY) && (r.top < pr.top - 3 || r.bottom > pr.bottom + 3)) {
          out.clipped.push({ text: own, reason: 'recorte vertical' }); break;
        }
      }
      if ((cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) &&
          (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
        out.clipped.push({ text: own, reason: 'texto truncado' });
      }
      const disabled = el.closest('[disabled],[aria-disabled="true"]');
      if (!disabled && /[\p{L}\p{N}$]/u.test(own)) {
        let fg = parse(svg ? cs.fill : cs.color);
        let bg = [255, 255, 255, 1];
        const chain = [];
        for (let p = el; p; p = p.parentElement) chain.unshift(p);
        let gradient = false;
        let opacity = 1;
        for (const p of chain) {
          const ps = getComputedStyle(p);
          const c = parse(ps.backgroundColor);
          if (c && c[3] > 0) { bg = blend(c, bg); gradient = false; }
          if (ps.backgroundImage && ps.backgroundImage !== 'none') gradient = true;
          opacity *= Number(ps.opacity);
        }
        if (fg) {
          fg = [fg[0], fg[1], fg[2], fg[3] * opacity];
          const value = ratio(blend(fg, bg), bg);
          const size = parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          if (value < 4.5) out.contrast.push({
            text: own.slice(0, 100), ratio: Math.round(value * 100) / 100, large, gradient,
            color: svg ? cs.fill : cs.color, background: `rgb(${bg.slice(0, 3).map(Math.round).join(',')})`, size,
          });
        }
      }
      if (!svg && r.bottom > 0 && r.top < H) texts.push({ el, own, r });
    }
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const x = texts[i], y = texts[j];
        if (x.el.contains(y.el) || y.el.contains(x.el)) continue;
        const w = Math.min(x.r.right, y.r.right) - Math.max(x.r.left, y.r.left);
        const h = Math.min(x.r.bottom, y.r.bottom) - Math.max(x.r.top, y.r.top);
        if (w > 4 && h > 4) {
          const floating = (e) => {
            for (let p = e; p; p = p.parentElement) {
              const cs = getComputedStyle(p);
              if (cs.position === 'fixed' || cs.position === 'absolute' && p.querySelector('[role="tablist"]')) return true;
            }
            return false;
          };
          // El contenido que pasa por debajo de elementos flotantes al desplazarse es esperado.
          if (floating(x.el) !== floating(y.el)) continue;
          const cx = Math.max(x.r.left, y.r.left) + w / 2, cy = Math.max(x.r.top, y.r.top) + h / 2;
          const hit = document.elementFromPoint(cx, cy);
          if (!hit) continue;
          // Ignora textos ocultos por el desplazamiento dentro de otra sección.
          const clippedAt = (e) => {
            for (let p = e.parentElement; p; p = p.parentElement) {
              const cs = getComputedStyle(p);
              const b = p.getBoundingClientRect();
              if (cs.overflowY !== 'visible' && (cy < b.top || cy > b.bottom)) return true;
              if (cs.overflowX !== 'visible' && (cx < b.left || cx > b.right)) return true;
            }
            return false;
          };
          if (clippedAt(x.el) || clippedAt(y.el)) continue;
          out.overlaps.push([x.own.slice(0, 70), y.own.slice(0, 70)]);
        }
      }
    }
    for (const el of root.querySelectorAll('button,[role="button"],[role="radio"],[role="checkbox"],[role="tab"],[role="switch"],[role="link"],input:not([type="hidden"]),textarea,select')) {
      if (!visible(el) || el.closest('[aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.smallTargets.push({ name: name(el), width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 });
    }
    const body = root.innerText;
    const patterns = [/\b(qty|closed|open|undefined|null|NaN)\b/g, /\b(TypeError|ReferenceError|SyntaxError|InternalError|Failed to fetch|Network request failed)\b/g,
      /\b(?:trip|item|lote)_[a-z0-9_]+\b/gi, /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi];
    for (const p of patterns) for (const m of body.matchAll(p)) out.technical.push(body.slice(Math.max(0, m.index - 35), m.index + m[0].length + 35).replace(/\s+/g, ' '));
    for (const img of root.querySelectorAll('img')) {
      // React Native Web muestra la imagen como fondo del contenedor y oculta el elemento img.
      const wrapper = img.closest('[role="img"]') || img.parentElement?.parentElement;
      if (!visible(img) && !(wrapper && visible(wrapper))) continue;
      const r = img.getBoundingClientRect();
      const cs = getComputedStyle(img);
      out.images.push({
        src: img.currentSrc.replace(location.origin, '').slice(0, 180), alt: img.getAttribute('alt'),
        hidden: !!img.closest('[aria-hidden="true"]'), loaded: img.complete && img.naturalWidth > 0,
        fit: cs.objectFit, width: Math.round(r.width), height: Math.round(r.height),
        naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
      });
    }
    return out;
  });
  const cdp = await a.context.newCDPSession(a.page);
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const roles = new Set(['button', 'checkbox', 'radio', 'textbox', 'searchbox', 'combobox', 'tab', 'slider', 'switch', 'link', 'spinbutton']);
    result.unnamed = nodes.filter((n) => !n.ignored && roles.has(n.role?.value) && !norm(n.name?.value))
      .map((n) => ({ role: n.role.value, description: n.description?.value || '' }));
  } finally { await cdp.detach().catch(() => {}); }
  const width = a.page.viewportSize().width;
  const file = await shot(a, `${width}-${label}`);
  a.t.audits.push({ width, screen: label, file, ...result });
  return result;
}

test('B01', 'Registrar tres productos, verificar presupuesto y persistencia', async (t) => {
  const a = await open(t);
  await start(a, 100000);
  for (const p of ['arroz por 23000 en total', 'carne por 18750 en total', 'yogur por 12000 en total']) await add(a, p);
  await closeComposer(a);
  const verify = async () => {
    await seeAll(a, ['$53.750', '$46.250', /53,75\s*%/, '$23.000', '$18.750', '$12.000']);
    assert.deepEqual((await cart(a)).map((i) => [i.name, i.amount]), [['arroz', 23000], ['carne', 18750], ['yogur', 12000]]);
  };
  await verify();
  await reload(a);
  await verify();
});

test('B02', 'Registrar carne por kilos y dos cubetas de huevos', async (t) => {
  const a = await open(t);
  await start(a, 400000);
  await add(a, '10 kg de carne a 30000 el kilo');
  await add(a, '2 cubetas de huevos x30 a 10500 cada una');
  await closeComposer(a);
  await seeAll(a, ['$300.000', '$21.000', '$321.000', '$79.000', /80,25\s*%/, /10\s*(kg|kilos)/, /2\s*cubetas/]);
  const items = await cart(a);
  assert.deepEqual(items.map((i) => [i.qty, i.unit, i.amount]), [[10, 'kg', 300000], [2, 'cubeta', 21000]]);
  assert.deepEqual([items[1].name, items[1].packQty, items[1].packUnit], ['huevos', 30, 'und']);
  await see(a, 'huevos');
  t.notes.push(`La presentación de 30 huevos se conserva separada del nombre del producto. Producto: ${JSON.stringify(items[1])}`);
  t.notes.push(`La interfaz muestra explícitamente 60 huevos: ${(await text(a)).includes('60 huevos') ? 'sí' : 'no'}.`);
  await reload(a);
  assert.deepEqual(await cart(a), items);
});

test('B03', 'Convertir 750 gramos desde el precio por kilo', async (t) => {
  for (const phrase of ['750 g de carne a 32000 el kilo', '750 g de carne a $32.000/kg']) {
    const a = await open(t);
    await start(a, 100000);
    await add(a, phrase);
    await closeComposer(a);
    assert.equal((await cart(a))[0].amount, 24000);
    await see(a, '$24.000');
    await reload(a);
    assert.equal((await cart(a))[0].amount, 24000);
  }
});

test('B04', 'Aclarar precio total o por kilo antes de guardar', async (t) => {
  for (const [choice, amount] of [['El precio era el total', 30000], ['El precio era de cada uno', 300000]]) {
    const a = await open(t);
    await start(a, 400000);
    await add(a, 'papa por 8000 en total');
    const before = await cart(a);
    await enter(a, '10 kg de carne por 30 mil');
    await see(a, '¿$30.000 es el total o el precio por kilo?');
    assert.deepEqual(await cart(a), before);
    await shot(a, `confirmacion-${amount}`);
    const option = control(a, choice);
    if (await option.isVisible().catch(() => false)) await option.click();
    else {
      const alternatives = await a.page.getByRole('button').allTextContents();
      t.notes.push(`Opciones: ${alternatives.join(' | ')}`);
      await click(a, amount === 30000 ? 'Era el total' : 'Era el kilo');
    }
    await until(async () => (await cart(a)).length === 2, 'No se guardó la confirmación');
    assert.equal((await cart(a))[1].amount, amount);
    await closeComposer(a);
    await see(a, cop(amount));
  }
});

test('PRECIO-MODO', 'Interpretar el valor escrito según el modo de precio seleccionado', async (t) => {
  const a = await open(t);
  await start(a, 400000);
  await add(a, '3 cubetas de huevos 17 mil 500');
  assert.equal((await cart(a))[0].amount, 17500);
  await edit(a, 'huevos');
  const total = dialog(a).getByLabel('Precio total', { exact: true });
  const unit = dialog(a).getByLabel('Precio por cubeta', { exact: true });
  await click(a, 'Por cubeta', 'button', dialog(a));
  assert.equal(await unit.inputValue(), '17.500');
  await click(a, 'Total', 'button', dialog(a));
  assert.equal(await total.inputValue(), '17.500');
  await click(a, 'Por cubeta', 'button', dialog(a));
  await saveEdit(a);
  await until(async () => (await cart(a))[0].amount === 52500, 'No se guardó el precio por cubeta');
  await reload(a);
  assert.equal((await cart(a))[0].amount, 52500);
});

test('TECLADO', 'Mantener visibles los campos al abrir el teclado móvil', async (t) => {
  const a = await open(t, { state: b01(), width: 375, height: 667 });
  await a.context.addInitScript(() => {
    const viewport = window.visualViewport;
    window.setKeyboard = (height, offsetTop = 0) => {
      Object.defineProperty(viewport, 'height', { configurable: true, get: () => height });
      Object.defineProperty(viewport, 'offsetTop', { configurable: true, get: () => offsetTop });
      viewport.dispatchEvent(new Event('resize'));
    };
  });
  await reload(a);
  await edit(a, 'arroz');
  for (const [label, offset] of [['Nombre del producto', 0], ['Precio total', 0], ['Cantidad (admite decimales)', 100]]) {
    const input = dialog(a).getByLabel(label, { exact: true });
    await input.focus();
    await a.page.evaluate((offset) => window.setKeyboard(320, offset), offset);
    await a.page.waitForTimeout(300);
    const box = await input.boundingBox();
    const footer = await dialog(a).getByRole('button', { name: 'Listo', exact: true }).boundingBox();
    assert(box && footer, label);
    assert(box.y >= offset && box.y + box.height <= footer.y, `${label}: ${JSON.stringify({ box, footer })}`);
    assert(footer.y + footer.height <= offset + 320, 'El pie queda sobre el teclado');
    assert(await input.evaluate((e) => e === document.activeElement), `${label} conserva el foco`);
  }
  const name = dialog(a).getByLabel('Nombre del producto', { exact: true });
  await name.fill('arroz integral');
  await a.page.evaluate(() => window.setKeyboard(innerHeight));
  await saveEdit(a);
  await until(async () => (await cart(a)).some((i) => i.name === 'arroz integral'), 'No se guardó el nombre');
});

test('D04', 'Conservar el texto escrito al abrir la comparación manual', async (t) => {
  const a = await open(t, { state: b01(), width: 375, height: 667 });
  await click(a, 'Comparar productos');
  await control(a, 'Escribir producto').waitFor();
  await a.page.waitForTimeout(200);
  // Retrasa el enfoque diferido para escribir antes de que se ejecute.
  await a.page.evaluate(() => {
    const original = window.setTimeout;
    window.setTimeout = function (fn, delay, ...args) {
      return original.call(window, fn, delay === 50 ? 600 : delay, ...args);
    };
    window.restoreTimeout = () => { window.setTimeout = original; };
  });
  const tabTo = async (locator) => {
    await locator.waitFor();
    for (let i = 0; i < 100; i++) {
      if (await locator.evaluate((e) => e === document.activeElement)) return;
      await a.page.keyboard.press('Tab');
    }
    throw new Error(`No se alcanzó con Tab: ${locator}`);
  };
  await tabTo(control(a, 'Escribir producto'));
  await a.page.keyboard.press('Enter');
  const name = a.page.getByRole('textbox', { name: /^Nombre( del producto)?, producto A$/ });
  await tabTo(name);
  await a.page.keyboard.type('Ca');
  await a.page.waitForTimeout(800);
  await a.page.keyboard.type('fé');
  assert.equal(await name.inputValue(), 'Café');
  assert(await name.evaluate((e) => e === document.activeElement));
  await a.page.evaluate(() => window.restoreTimeout());
  for (let i = 0; i < 5; i++) {
    await name.fill('');
    await a.page.keyboard.type('Café con azúcar 123');
    assert.equal(await name.inputValue(), 'Café con azúcar 123');
  }
});

test('MOVIL', 'Respetar áreas seguras y teclado en pantallas pequeñas', async (t) => {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    const a = await open(t, { state: b01(), width, height });
    const cdp = await a.context.newCDPSession(a.page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, bottom: 34, left: 12, right: 12 } });
    await a.page.waitForTimeout(200);
    const keyboard = async (amount) => {
      await a.page.evaluate((amount) => {
        const v = window.visualViewport;
        if (amount) Object.defineProperty(v, 'height', { configurable: true, get: () => innerHeight - amount });
        else delete v.height;
        v.dispatchEvent(new Event('resize'));
      }, amount);
      await a.page.waitForTimeout(350);
    };
    const accessible = async (locator, bottom = height) => {
      const r = await locator.evaluate((e) => {
        const b = e.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, hit: !!hit && (hit === e || e.contains(hit)) };
      });
      assert(r.hit && r.x >= 11 && r.right <= width - 11 && r.y >= 43 && r.bottom <= bottom + 1,
        `${width}px: ${locator} ${JSON.stringify(r)}`);
    };
    for (const name of ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta']) {
      await tab(a, name);
      await accessible(control(a, name, 'tab'), height - 34);
      assert(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px ${name}`);
    }
    const amount = width === 320 ? 240 : 300;
    await click(a, 'Ajustes');
    const settings = a.page.getByLabel('Dirección del servicio', { exact: true });
    await settings.scrollIntoViewIfNeeded();
    await settings.focus();
    await keyboard(amount);
    await accessible(settings, height - amount);
    await settings.blur();
    await keyboard(0);

    await tab(a, 'Mercado');
    await click(a, 'Comparar productos');
    await click(a, 'Escribir producto');
    await a.page.waitForTimeout(150);
    await click(a, 'Opciones avanzadas');
    await a.page.getByLabel('Unidades por empaque, producto A', { exact: true }).focus();
    await keyboard(amount);
    await accessible(a.page.getByLabel('Unidades por empaque, producto A', { exact: true }), height - amount);
    await accessible(dialog(a).getByRole('button', { name: 'Guardar producto', exact: true }), height - amount);
    await accessible(dialog(a).getByRole('button', { name: 'Cerrar', exact: true }), height - amount);
    await keyboard(0);
    await dialog(a).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await click(a, 'Salir');
    await confirmAppDialog(a.page, { optional: true });
    await until(async () => (await a.page.getByRole('dialog').count()) === 0, 'No se cerró la comparación');

    await edit(a, 'arroz');
    await dialog(a).getByLabel('Precio total', { exact: true }).focus();
    await keyboard(amount);
    await accessible(dialog(a).getByRole('button', { name: 'Listo', exact: true }), height - amount);
    await accessible(dialog(a).getByRole('button', { name: 'Cerrar', exact: true }), height - amount);
    await keyboard(0);
    await dialog(a).getByRole('button', { name: 'Cerrar', exact: true }).click();

    await click(a, 'Agregar producto');
    const close = control(a, 'Cerrar barra de escritura');
    const finish = await control(a, 'Cerrar compra').boundingBox();
    const closeBox = await close.boundingBox();
    assert(finish && closeBox && Math.abs(finish.y + finish.height / 2 - closeBox.y - closeBox.height / 2) < 8,
      `${width}px: los controles del registro comparten fila`);
    await keyboard(amount);
    await accessible(close, height - amount);
    await close.click();
    await keyboard(0);
    assert.equal(await a.page.evaluate(() => document.documentElement.lang), 'es');
    assert.match(await a.page.locator('meta[name="viewport"]').getAttribute('content'), /viewport-fit=cover/);
    await a.context.close();
  }
});

test('B05', 'Rechazar cantidades y precios inválidos sin cambiar el carrito', async (t) => {
  const a = await open(t, { state: b01() });
  const before = await cart(a);
  for (const phrase of ['-3 kg de carne 30000', 'arroz 0', 'arroz $0']) {
    await enter(a, phrase);
    await see(a, /no cuadra/i);
    assert.deepEqual(await cart(a), before, phrase);
  }
  await edit(a, 'arroz');
  for (const [label, value] of [['Cantidad (admite decimales)', '-3'], ['Cantidad (admite decimales)', 'abc'], ['Precio total', '0'], ['Precio total', 'abc']]) {
    if (!(await dialog(a).isVisible().catch(() => false))) await edit(a, 'arroz');
    const input = a.page.getByLabel(label, { exact: true });
    const original = await input.inputValue();
    await input.fill(value);
    const immediate = await text(a);
    await saveEdit(a);
    const business = (items) => items.map(({ name, qty, unit, amount, category }) => ({ name, qty, unit, amount, category }));
    assert.deepEqual(business(await cart(a)), business(before), `${label}: ${value}`);
    const body = `${immediate} ${await text(a)}`;
    t.notes.push(`${label} = ${value}: ${body.match(/[^.]{0,80}(no cuadra|inválid|válid|Escribe|Revisa)[^.]{0,100}/i)?.[0] || 'sin mensaje detectado'}`);
    assert.match(body, /no cuadra|inválid|válid|Escribe|Revisa/i);
    if (await input.isVisible().catch(() => false)) await input.fill(original);
  }
  await reload(a);
  assert.deepEqual((await cart(a)).map((i) => [i.name, i.qty, i.amount]), before.map((i) => [i.name, i.qty, i.amount]));
});

test('B06', 'Consultar tres meses cerrados y el acumulado', async (t) => {
  const percentageIssues = [];
  const a = await open(t, { state: monthly(), clock: '2027-03-10T10:00:00-05:00' });
  await tab(a, 'Estadísticas');
  for (const [key, spent, count, available, pct] of [
    ['2026-12', 107676, 1, 42324, '71,78'],
    ['2027-01', 133100, 2, 16900, '88,73'],
    ['2027-02', 106000, 1, 44000, '70,67'],
  ]) {
    await checkMonth(a, key, [cop(spent), count === 1 ? '1 compra' : `${count} compras`, cop(available), 'Mes completo']);
    const actual = await text(a, a.page.getByRole('progressbar').first().locator('xpath=../../..'));
    if (!new RegExp(pct + '\\s*%').test(actual)) percentageIssues.push(`${monthName(key)}: se esperaba ${pct} %; se mostró ${actual.match(/[\d,]+\s*%/)?.[0]}`);
  }
  await see(a, '$346.776');
  assert.deepEqual(percentageIssues, [], 'Los porcentajes deben mostrarse con dos decimales');
});

test('B07', 'Anular una compra y excluir compras abiertas, de prueba y anuladas', async (t) => {
  const s = monthly();
  addTrip(s, day('2027-01', 21), simple(25000, 'producto de prueba', 'aseo'), { excludeFromStats: true });
  addTrip(s, day('2027-01', 22), simple(10000, 'producto anulado', 'aseo'), { voided: true });
  addTrip(s, day('2027-01', 23), simple(50000, 'producto abierto', 'aseo'), { status: 'open' });
  const a = await open(t, { state: s, clock: '2027-03-10T10:00:00-05:00' });
  await tab(a, 'Estadísticas');
  await see(a, '$346.776');
  await tab(a, 'Historial');
  await click(a, 'Ver compras de Tienda ficticia C');
  await click(a, 'Anular compra');
  const confirm = control(a, /^(Confirmar|Sí)$/);
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await until(async () => (await stored(a)).trips[2].voided === true);
  await reload(a);
  await tab(a, 'Estadísticas');
  await checkMonth(a, '2027-01', ['$92.700', '1 compra', '$57.300']);
  await see(a, '$306.376');
  await control(a, /^Seleccionar Proteína, \$92\.700,/).waitFor();
  assert.equal(await control(a, /^Seleccionar (Lácteos|Aseo),/).count(), 0);
  await control(a, /^Ver gasto de ene.*, \$92\.700$/i).click();
  await click(a, 'Ver todo el historial');
  await control(a, /^Seleccionar Proteína, \$92\.700,/).waitFor();
  assert.equal(await control(a, /^Seleccionar (Lácteos|Aseo),/).count(), 0);
});

test('B08', 'Interactuar con el gráfico mensual y distinguir el mes en curso', async (t) => {
  const a = await open(t, { state: trendFixture() });
  await tab(a, 'Estadísticas');
  await checkMonth(a, '2026-12', ['$136.750', '2 compras', '$313.250', /30,38\d?\s*%|30,39\s*%/, 'Mes en curso · provisional']);
  await see(a, '$741.850');
  const chart = section(a, 'Gasto mensual');
  for (const [short, amount] of [['sep', 184600], ['oct', 215700], ['nov', 204800], ['dic', 136750]]) {
    const bar = control(a, new RegExp(`^Ver gasto de ${short}`, 'i'));
    await bar.click();
    await see(a, cop(amount), chart);
    t.notes.push(`${short}: ${await text(a, chart)}`);
  }
  assert.match(await text(a, chart), /en curso|1 al 20/i);
  await checkMonth(a, '2026-10', ['$215.700', 'Mes completo']);
  await seeAll(a, ['$31.100', /16,85\s*%/], section(a, 'Comparación de gasto'));
  await checkMonth(a, '2026-11', ['$204.800', 'Mes completo']);
  await seeAll(a, ['$10.900', /5,05\s*%/], section(a, 'Comparación de gasto'));
  await month(a, '2026-12');
  const current = await text(a, section(a, 'Comparación de gasto'));
  assert.match(current, /1 al 20 de diciembre/);
  t.notes.push(`Comparación de diciembre: ${current}`);
});
function trendFixture() {
  const s = fixture(450000);
  addTrip(s, day('2026-09'), simple(184600, 'septiembre', 'proteina'));
  addTrip(s, day('2026-10'), simple(215700, 'octubre', 'proteina'));
  addTrip(s, day('2026-11'), simple(204800, 'noviembre', 'proteina'));
  addTrip(s, day('2026-12', 2), proteinItems().slice(0, 4));
  addTrip(s, day('2026-12', 9), proteinItems().slice(4));
  return s;
}

test('B09', 'Abrir el detalle de proteína del mismo mes', async (t) => {
  const a = await open(t, { state: trendFixture() });
  await tab(a, 'Estadísticas');
  await month(a, '2026-12');
  for (const [label, amount] of [['Proteína', 62250], ['Granos', 23000], ['Lácteos', 21800], ['Verduras', 12300], ['Harinas', 6900], ['Aseo', 6000], ['Frutas', 4500]]) {
    await control(a, new RegExp(`^Seleccionar ${label}, \\${cop(amount)},`)).waitFor();
  }
  await click(a, /^Seleccionar Proteína,/);
  await seeAll(a, ['Diciembre de 2026', '$62.250', /45,52\s*%/, '$24.000', '$19.500', '$18.750']);
  assert.equal(await a.page.getByText('Noviembre', { exact: true }).count(), 0);
});

test('B10', 'Consultar la serie de precios de huevos y sus fechas', async (t) => {
  const a = await open(t, { state: prices() });
  await tab(a, 'Estadísticas');
  const card = section(a, 'Cambios de precio');
  const row = control(a, /^Ver historial de huevos/, 'button', card);
  const rowText = await text(a, row);
  for (const v of ['$19.500', '$500']) assert.ok(rowText.includes(v), rowText);
  assert.match(rowText, /2,63\s*%/);
  await row.click();
  await seeAll(a, [/5,56\s*%/, /\b0,00\s*%|\b0\s*%/, /2,63\s*%/, /8,33\s*%/]);
  for (let i = 1; i <= 4; i++) await see(a, new RegExp(`\\b${i} de nov|\\b${i} nov`, 'i'));
  t.notes.push(await text(a));
});

test('B11', 'Comparar café de 500 gramos y de un kilo', async (t) => {
  const a = await open(t, { state: prices() });
  await tab(a, 'Estadísticas');
  const row = control(a, /^Ver historial de caf/, 'button', section(a, 'Cambios de precio'));
  await seeAll(a, ['$40.000', '$38.000', '$2.000', /5(,00)?\s*%/, /Bajó/], row);
  await row.click();
  await seeAll(a, ['$40.000', '$38.000', '$2.000', /5(,00)?\s*%/]);
  t.notes.push(await text(a));
});

test('B12', 'Conciliar el detalle de la compra con una factura mayor', async (t) => {
  const s = fixture();
  addTrip(s, day('2026-12', 20), [line('arroz', 60000, 'granos'), line('carne', 47676, 'proteina')], { status: 'open' });
  const a = await open(t, { state: s });
  await click(a, 'Cerrar compra');
  await a.page.getByPlaceholder('Lo que marcó la caja').fill('110000');
  await see(a, '$2.324');
  await click(a, /Cerrar y guardar la compra|Confirma otra vez|Cerrar de todas formas/);
  const confirm = control(a, 'Cerrar de todas formas con la diferencia');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  const findClosed = async () => (await stored(a)).trips.find((x) => x.id === s.trips[0].id);
  await until(async () => (await findClosed())?.status === 'closed');
  const closed = await findClosed();
  assert.equal(closed.receipt.ticketTotal, 110000);
  assert.equal(closed.items.reduce((n, i) => n + i.amount, 0), 107676);
  await reload(a);
  await tab(a, 'Historial');
  await click(a, 'Ver compras de Tienda ficticia A');
  await seeAll(a, ['$110.000', '$107.676', '$2.324']);
  await tab(a, 'Estadísticas');
  await seeAll(a, ['$110.000', '$2.324']);
  await control(a, /^Seleccionar Granos, \$60\.000,/).waitFor();
  await control(a, /^Seleccionar Proteína, \$47\.676,/).waitFor();
});

test('B13', 'Separar compras a ambos lados de la medianoche de Bogotá', async (t) => {
  const s = fixture();
  addTrip(s, '2027-01-01T04:59:59Z', simple(1000, 'pan'));
  addTrip(s, '2027-01-01T05:00:00Z', simple(2000, 'leche'));
  const a = await open(t, { state: s, clock: '2027-01-10T10:00:00-05:00' });
  await tab(a, 'Historial');
  await seeAll(a, [/31.*dic.*2026/i, /\b1.*ene.*2027/i]);
  await tab(a, 'Estadísticas');
  await checkMonth(a, '2026-12', ['$1.000', '1 compra', 'Mes completo']);
  await checkMonth(a, '2027-01', ['$2.000', '1 compra', 'Mes en curso · provisional']);

  // Cierre real en la interfaz con el reloj exactamente en cada límite.
  for (const [clock, expected] of [['2027-01-01T04:59:59Z', '2026-12'], ['2027-01-01T05:00:00Z', '2027-01']]) {
    const b = await open(t, { clock });
    await start(b, 100000);
    await add(b, 'pan por 5000 en total');
    await closeComposer(b);
    await click(b, 'Cerrar compra');
    await b.page.evaluate((value) => {
      const fixed = Date.parse(value);
      Date.now = () => fixed;
      const Base = Date;
      window.Date = class extends Base {
        constructor(...args) { if (args.length) super(...args); else super(fixed); }
        static now() { return fixed; }
      };
    }, clock);
    await click(b, /Cerrar y guardar la compra|Confirma otra vez|Cerrar de todas formas/);
    await until(async () => (await stored(b)).trips.some((x) => x.status === 'closed'));
    const closed = (await stored(b)).trips.find((x) => x.status === 'closed');
    assert.equal(closed.closedAt, new Date(clock).toISOString());
    await tab(b, 'Historial');
    await see(b, expected === '2026-12' ? /31.*dic.*2026/i : /\b1.*ene.*2027/i);
    await tab(b, 'Estadísticas');
    await checkMonth(b, expected, ['$5.000', '1 compra']);
  }
});

test('B14', 'Mostrar la canasta habitual solo con tres meses completos', async (t) => {
  const build = (ms) => {
    const s = fixture();
    for (const m of ms) {
      const items = [line('huevos', 18000 + ['2026-09', '2026-10', '2026-11'].indexOf(m) * 100, 'proteina')];
      if (m !== '2026-09') items.push(line('pechuga', 20000 + (m === '2026-11' ? 100 : 0), 'proteina'));
      if (m !== '2026-11') items.push(line('arroz', 5000 + (m === '2026-10' ? 100 : 0), 'granos'));
      if (m === '2026-11') items.push(line('chocolate', 7000, 'snacks'));
      addTrip(s, day(m), items);
    }
    return s;
  };
  const short = await open(t, { state: build(['2026-10', '2026-11']) });
  await tab(short, 'Estadísticas');
  const shortCard = section(short, 'Tu mercado habitual').locator('xpath=../..');
  await see(short, /limitada|3 meses|tres meses/i, shortCard);
  assert.equal(await shortCard.getByRole('button', { name: /^Ver historial de/ }).count(), 0);

  const a = await open(t, { state: build(['2026-09', '2026-10', '2026-11']) });
  await tab(a, 'Estadísticas');
  const card = section(a, 'Tu mercado habitual').locator('xpath=../..');
  await seeAll(a, ['$18.200', '$20.100', '$5.100', '3 de 3', '2 de 3'], card);
  assert.doesNotMatch(await text(a, card), /chocolate/i);
  await click(a, '¿Cómo se calcula?', 'button', card);
  await seeAll(a, [/tres meses completos/, /al menos dos/, /mediana mensual/, /último precio/], dialog(a));
  t.notes.push(await text(a, card));
});

test('B15', 'Editar sin conexión, cerrar dos veces y restaurar un respaldo', async (t) => {
  const a = await open(t);
  await start(a, 100000);
  await a.context.setOffline(true);
  await add(a, '2 kg de papa a 4000 el kilo');
  await edit(a, 'papa');
  await a.page.getByLabel('Cantidad (admite decimales)').fill('3');
  await saveEdit(a);
  await until(async () => (await cart(a))[0]?.amount === 12000);
  const edited = await cart(a);

  await click(a, 'Proponer mi mercado');
  await click(a, 'Dos personas', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Una semana', 'radio');
  await click(a, 'Siguiente');
  for (let i = 0; i < 3; i++) await click(a, 'Omitir esta pregunta');
  // El proveedor local puede estar disponible aunque el navegador informe desconexión.
  await a.page.waitForTimeout(500);
  if (await control(a, 'Listo').isVisible().catch(() => false)) await click(a, 'Listo');
  else {
    await click(a, 'Cerrar', 'button', dialog(a));
    if (await control(a, 'Salir').isVisible().catch(() => false)) {
      await click(a, 'Salir');
      await confirmAppDialog(a.page, { optional: true });
    }
  }
  assert.deepEqual(await cart(a), edited);

  await click(a, 'Cerrar compra');
  await a.page.getByPlaceholder('Lo que marcó la caja').fill('12000');
  await control(a, /Cerrar y guardar la compra/).dblclick();
  await until(async () => (await stored(a)).trips.filter((x) => x.status === 'closed').length === 1);
  await a.page.waitForTimeout(500);
  assert.equal((await stored(a)).trips.filter((x) => x.status === 'closed').length, 1);
  await a.context.setOffline(false);
  await reload(a);
  const backup = await stored(a);
  assert.equal(backup.trips.find((x) => x.status === 'closed').items[0].amount, 12000);

  await tab(a, 'Mercado');
  await start(a, 100000);
  await add(a, 'leche por 4000 en total');
  await closeComposer(a);
  await tab(a, 'Cuenta');
  await click(a, 'Ajustes');
  const paste = a.page.getByPlaceholder('Pega aquí el texto de la copia');
  const before = await stored(a);
  for (const invalid of ['{esto no es un respaldo', JSON.stringify({ app: 'mercapp', version: 1, state: { trips: 'inválido' } })]) {
    await paste.fill(invalid);
    await click(a, 'Recuperar copia pegada');
    await confirmAppDialog(a.page);
    assert.deepEqual(await stored(a), before);
    await see(a, /no se entiende|no se pudo|inválid|no trae|no parece|Revisa|datos incorrectos/i);
  }
  await shot(a, 'respaldo-invalido');
  await paste.fill(JSON.stringify({ version: 1, app: 'mercapp', exportedAt: day('2026-12', 20), state: backup }));
  await click(a, 'Recuperar copia pegada');
  await confirmAppDialog(a.page);
  await see(a, 'Recuperaste la copia de seguridad en este dispositivo.');
  await reload(a);
  assert.deepEqual((await stored(a)).trips, backup.trips);
  await tab(a, 'Historial');
  await see(a, '$12.000');
  t.notes.push('Alta y edición sin conexión, doble pulsación al cerrar, dos respaldos inválidos y restauración de un respaldo ficticio válido.');
});

test('F01', 'Resumen del presupuesto en cuatro anchos', async (t) => {
  const issues = [];
  for (const width of WIDTHS) {
    const a = await open(t, { state: b01(), width });
    const r = await audit(a, 'resumen');
    const hero = await a.page.evaluate(() => {
      const all = [...document.querySelectorAll('[dir="auto"]')];
      const money = all.find((e) => e.children.length === 0 && e.textContent.trim() === '$53.750' && parseFloat(getComputedStyle(e).fontSize) >= 24);
      if (!money) return null;
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right }; };
      const available = all.find((e) => e.children.length === 0 && e.textContent.includes('$46.250'));
      const progress = document.querySelector('[role="progressbar"]');
      return { money: box(money), color: getComputedStyle(money).color, available: available ? box(available) : null, progress: progress ? box(progress) : null };
    });
    t.notes.push(`${width}px: ${JSON.stringify(hero)}`);
    if (!hero) { issues.push(`${width}px: no se encontró el total`); continue; }
    if (hero.color !== 'rgb(255, 255, 255)') issues.push(`${width}px: color del total ${hero.color}`);
    for (const key of ['money', 'available', 'progress']) {
      const b = hero[key];
      if (!b || b.x < 0 || b.right > width + 1 || b.y < 0 || b.bottom > 844) issues.push(`${width}px: ${key} no visible ${JSON.stringify(b)}`);
    }
    for (const c of r.contrast) if (['$53.750', '$46.250'].some((v) => c.text.includes(v)) || c.text.includes('53,75')) issues.push(`${width}px: contraste ${JSON.stringify(c)}`);
    // Los productos del carrito pueden quedar parcialmente fuera del área desplazable.
    for (const c of r.clipped) if (/\$53\.750|\$46\.250|\$100\.000|53,75/.test(c.text)) issues.push(`${width}px: recorte ${JSON.stringify(c)}`);
    await a.context.close();
  }
  assert.deepEqual(issues, []);
});

async function hit(locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width / 2, r.bottom - 2]];
    return {
      ok: points.every(([x, y]) => {
        const h = document.elementFromPoint(x, y);
        return !!h && (el === h || el.contains(h) || h.contains(el));
      }),
      rect: [r.left, r.top, r.right, r.bottom].map(Math.round),
    };
  });
}

test('F02', 'Navegación flotante, teclado y final de listas en cuatro anchos', async (t) => {
  const issues = [];
  const labels = ['Mercado', 'Recetas', 'Historial', 'Estadísticas', 'Cuenta'];
  for (const width of WIDTHS) {
    const s = trendFixture();
    const active = b01();
    active.trips[0].id = 'trip_active';
    active.activeTripId = 'trip_active';
    s.trips.push(active.trips[0]);
    s.activeTripId = active.activeTripId;
    for (let i = 1; i <= 12; i++) s.trips.at(-1).items.push({
      id: `item_long_${i}`, name: `producto ${i}`, qty: 1, unit: 'und', amount: 1000, category: 'otros',
      createdAt: day('2026-12', 15), needsReview: false,
    });
    const a = await open(t, { state: s, width });
    for (const label of labels) {
      const target = control(a, label, 'tab');
      await target.focus();
      await a.page.keyboard.press('Enter');
      await a.page.waitForTimeout(250);
      const nav = await a.page.evaluate(() => {
        const list = document.querySelector('[role="tablist"]');
        const r = list.getBoundingClientRect();
        return {
          text: list.innerText.trim(), left: r.left, right: r.right, bottomGap: innerHeight - r.bottom,
          tabs: [...list.querySelectorAll('[role="tab"]')].map((e) => {
            const b = e.getBoundingClientRect();
            return { name: e.getAttribute('aria-label'), selected: e.getAttribute('aria-selected'), width: b.width, height: b.height, background: getComputedStyle(e).backgroundColor };
          }),
        };
      });
      if (nav.text) issues.push(`${width}px ${label}: texto visible en navegación: ${nav.text}`);
      const selected = nav.tabs.filter((x) => x.selected === 'true');
      if (selected.length !== 1 || selected[0].name !== label) issues.push(`${width}px ${label}: selección incorrecta`);
      if (nav.bottomGap < 12 || nav.bottomGap > 16) issues.push(`${width}px ${label}: separación inferior ${nav.bottomGap}`);
      for (const x of nav.tabs) if (!x.name || x.width < 44 || x.height < 44) issues.push(`${width}px: pestaña pequeña ${JSON.stringify(x)}`);
      await scrollEnd(a);
      const covered = await a.page.evaluate(() => {
        const list = document.querySelector('[role="tablist"]');
        const nav = list.getBoundingClientRect();
        // Último control o texto del contenido principal, excluyendo elementos flotantes.
        const candidates = [...document.querySelectorAll('[dir="auto"],button,[role="button"],input,textarea')].filter((e) => {
          if (list.contains(e) || e.closest('[aria-hidden="true"]')) return false;
          const r = e.getBoundingClientRect();
          if (!r.width || !r.height) return false;
          for (let p = e; p; p = p.parentElement) {
            const pos = getComputedStyle(p).position;
            if (pos === 'fixed' || pos === 'absolute') return false;
          }
          return true;
        });
        const last = candidates.sort((x, y) => y.getBoundingClientRect().bottom - x.getBoundingClientRect().bottom)[0];
        if (!last) return null;
        const r = last.getBoundingClientRect();
        return { text: (last.getAttribute('aria-label') || last.textContent || '').trim().slice(0, 80), bottom: Math.round(r.bottom), navTop: Math.round(nav.top) };
      });
      if (covered && covered.bottom > covered.navTop + 1) issues.push(`${width}px ${label}: último contenido bajo la navegación ${JSON.stringify(covered)}`);
      if (label === 'Mercado') {
        await shot(a, `${width}-final-carrito`);
        const lastProduct = a.page.getByText('producto 12', { exact: true }).last();
        await lastProduct.scrollIntoViewIfNeeded();
        const h = await hit(lastProduct);
        if (!h.ok) issues.push(`${width}px: último producto cubierto ${JSON.stringify(h)}`);
      }
      if (label === labels[0]) t.notes.push(`${width}px navegación: ${JSON.stringify(nav)}`);
    }

    await tab(a, 'Mercado');
    await click(a, 'Agregar producto');
    const input = a.page.getByPlaceholder('Ej: papa 8 mil');
    await input.fill('papa por 8000');
    // Simula el teclado virtual reduciendo visualViewport.
    await a.page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => window.innerHeight - 300 });
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await a.page.waitForTimeout(400);
    const keyboard = await hit(input);
    if (!keyboard.ok || keyboard.rect[3] > 844 - 300 + 1) issues.push(`${width}px: campo cubierto con teclado simulado ${JSON.stringify(keyboard)}`);
    await shot(a, `${width}-teclado`);
    await a.page.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await closeComposer(a);

    await edit(a, 'yogur');
    await a.page.keyboard.press('Escape');
    await a.page.waitForTimeout(300);
    if (await dialog(a).isVisible().catch(() => false)) {
      await click(a, 'Cerrar', 'button', dialog(a));
    }
    await dialog(a).waitFor({ state: 'hidden' });

    // Recorrido real con Tab hasta la navegación.
    await a.page.evaluate(() => document.activeElement?.blur());
    let reached = false;
    for (let i = 0; i < 120; i++) {
      await a.page.keyboard.press('Tab');
      if (await a.page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab')) { reached = true; break; }
    }
    if (!reached) issues.push(`${width}px: no se alcanzó la navegación con Tab`);

    const cdp = await a.context.newCDPSession(a.page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, bottom: 34, left: 0, right: 0 } });
    await a.page.waitForTimeout(500);
    await a.page.evaluate(() => {
      for (const el of document.querySelectorAll('*')) if (el.scrollTop) el.scrollTop = 0;
    });
    await a.page.waitForTimeout(200);
    const safe = await a.page.evaluate(() => ({
      bottomGap: innerHeight - document.querySelector('[role="tablist"]').getBoundingClientRect().bottom,
      logoTop: document.querySelector('img')?.getBoundingClientRect().top,
    }));
    t.notes.push(`${width}px áreas seguras emuladas (superior 44, inferior 34): ${JSON.stringify(safe)}`);
    if (safe.bottomGap < 46 || safe.logoTop == null || safe.logoTop < 44) issues.push(`${width}px: área segura ${JSON.stringify(safe)}`);
    await shot(a, `${width}-area-segura`);
    await cdp.detach();
    await a.context.close();
  }
  assert.deepEqual([...new Set(issues)], []);
});

test('F03', 'Volver y editar el cuestionario y agregar dos de las sugerencias', async (t) => {
  const a = await open(t, { width: 320 });
  await click(a, 'Proponer mi mercado');
  await see(a, 'Paso 1 de 5', dialog(a));
  await click(a, 'Tres personas', 'radio');
  await click(a, 'Siguiente');
  await see(a, 'Paso 2 de 5', dialog(a));
  await click(a, 'Una semana', 'radio');
  await click(a, 'Atrás', 'button', dialog(a));
  assert.equal(await control(a, 'Tres personas', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Dos personas', 'radio');
  await click(a, 'Siguiente');
  assert.equal(await control(a, 'Una semana', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Siguiente');
  await see(a, 'Paso 3 de 5', dialog(a));
  await click(a, 'Vegetariana', 'radio');
  await click(a, 'Siguiente');
  await see(a, 'Paso 4 de 5', dialog(a));
  await click(a, 'Alergias declaradas', 'checkbox');
  await click(a, 'Maní: Alergias declaradas', 'checkbox');
  await audit(a, 'restricciones');
  await click(a, 'Atrás', 'button', dialog(a));
  assert.equal(await control(a, 'Vegetariana', 'radio').getAttribute('aria-checked'), 'true');
  await click(a, 'Siguiente');
  assert.equal(await a.page.getByLabel('Alergias declaradas: escribe los alimentos', { exact: true }).inputValue(), 'Maní');
  await click(a, 'Siguiente');
  await see(a, 'Paso 5 de 5', dialog(a));
  await click(a, 'Crear propuesta');
  await a.page.getByRole('heading', { name: 'Tu mercado propuesto', exact: true }).waitFor();
  assert.ok(await a.page.getByRole('checkbox', { name: /^Seleccionar / }).count() >= 4);
  assert.equal((await cart(a)).length, 0);
  await audit(a, 'propuesta');
  await click(a, 'Seleccionar Arroz', 'checkbox');
  await click(a, 'Seleccionar Banano', 'checkbox');
  await control(a, 'Agregar 2 al carrito').dblclick();
  await until(async () => (await cart(a)).length === 2);
  assert.deepEqual((await cart(a)).map((i) => i.name).sort(), ['Arroz', 'Banano']);
  await reload(a);
  await click(a, 'Proponer mi mercado');
  await seeAll(a, ['2 personas', '1 semana', 'Vegetariana', 'Maní'], dialog(a));
  await click(a, 'Crear propuesta');
  await a.page.getByRole('heading', { name: 'Tu mercado propuesto', exact: true }).waitFor();
  for (const n of ['Arroz', 'Banano']) {
    const box = control(a, `Seleccionar ${n}`, 'checkbox');
    assert.ok(await box.getAttribute('aria-disabled') === 'true' || await box.isDisabled());
  }
  assert.equal((await cart(a)).length, 2);
});

test('F04', 'Navegar de mes a categoría y producto y volver al mismo periodo', async (t) => {
  for (const width of WIDTHS) {
    const a = await open(t, { state: trendFixture(), width });
    await tab(a, 'Estadísticas');
    await month(a, '2026-12');
    await click(a, /^Seleccionar Proteína,/);
    await click(a, /^Ver gasto de la categoría en noviembre de 2026,/);
    await see(a, '$204.800');
    await click(a, /^Ver gasto de la categoría en diciembre de 2026,/);
    await click(a, 'Ver historial de pechuga');
    await a.page.getByRole('heading', { name: 'Pechuga', exact: true }).waitFor();
    await see(a, '$24.000');
    await click(a, 'Volver');
    await a.page.getByRole('heading', { name: 'Proteína', exact: true }).waitFor();
    await seeAll(a, ['Diciembre de 2026', '$62.250', '$24.000', '$19.500', '$18.750']);
    await audit(a, 'categoria');
    await click(a, 'Volver');
    await see(a, 'Diciembre de 2026', control(a, 'Elegir periodo'));
    await checkMonth(a, '2026-11', ['$204.800', '1 compra']);
    await control(a, /^Ver gasto de nov/i).scrollIntoViewIfNeeded();
    await audit(a, 'grafico');
    await a.context.close();
  }
});

test('F05', 'Filtrar y ordenar cambios de precio', async (t) => {
  const a = await open(t, { state: prices(), width: 320 });
  await tab(a, 'Estadísticas');
  const card = section(a, 'Cambios de precio');
  const rows = async () => (await card.getByRole('button', { name: /^Ver historial de / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').replace('Ver historial de ', '').toLowerCase())));
  const expectRows = async (expected) => {
    await until(async () => JSON.stringify(await rows()) === JSON.stringify(expected), `Se esperaba ${JSON.stringify(expected)}; hay ${JSON.stringify(await rows())}`, 3000);
  };
  await expectRows(['arroz', 'cafe', 'huevos x30', 'sal']);
  await see(a, 'Falta otra compra', control(a, 'Ver historial de sal', 'button', card));
  for (const [filter, expected] of [['Subieron', ['huevos x30']], ['Bajaron', ['cafe']], ['Sin cambios', ['arroz']]]) {
    await click(a, filter, 'button', card);
    await expectRows(expected);
    assert.equal(await control(a, filter, 'button', card).getAttribute('aria-selected'), 'true');
  }
  await click(a, 'Todos', 'button', card);
  await click(a, 'Mayor subida', 'button', card);
  await expectRows(['huevos x30', 'arroz', 'cafe', 'sal']);
  await click(a, 'Mayor baja', 'button', card);
  const down = await rows();
  assert.deepEqual(down.slice(0, 3), ['cafe', 'arroz', 'huevos x30']);
  assert.equal(down[3], 'sal');
  await click(a, 'Nombre', 'button', card);
  await expectRows(['arroz', 'cafe', 'huevos x30', 'sal']);
  await click(a, 'Subieron', 'button', card);
  await click(a, 'Ver historial de huevos x30', 'button', card);
  await click(a, 'Volver');
  await expectRows(['huevos x30']);
  await card.scrollIntoViewIfNeeded();
  await audit(a, 'filtros');
});

async function uploadPhoto(a, file, value) {
  if (value !== undefined) a.ai.value = value;
  if (await control(a, 'Agregar otro producto').isVisible().catch(() => false)) await click(a, 'Agregar otro producto');
  const [chooser] = await Promise.all([a.page.waitForEvent('filechooser'), click(a, 'Elegir de galería')]);
  await chooser.setFiles(file);
}

test('F06', 'Revisar fotografías simuladas y recuperarse de imágenes inválidas', async (t) => {
  const a = await open(t, { state: b01(), width: 320 });
  const before = await stored(a);
  await click(a, 'Comparar productos');

  // Cancelar el selector de cámara no debe cambiar datos.
  const [camera] = await Promise.all([a.page.waitForEvent('filechooser'), click(a, 'Tomar foto')]);
  await camera.setFiles([]);
  await see(a, 'Escribir producto');

  await uploadPhoto(a, { name: 'invalida.png', mimeType: 'image/png', buffer: Buffer.from('no es una imagen') });
  await see(a, /No pudimos abrir la imagen/);
  await see(a, 'Escribir producto');
  await shot(a, 'imagen-invalida');
  if (await control(a, 'Atrás', 'button', dialog(a)).isVisible().catch(() => false)) {
    if (!(await control(a, 'Elegir de galería').isVisible().catch(() => false))) await click(a, 'Atrás', 'button', dialog(a));
  }

  const photo = (price, content, unit) => ({ name: 'Café', brand: 'Marca ficticia', price, content, unit, packCount: 1, ambiguousPromotion: false, contentBasis: 'total' });
  await uploadPhoto(a, path.join(ROOT, 'fixtures/evolution/coffee-a.png'), photo(21000, 500, 'g'));
  await see(a, 'Revisa los datos');
  await a.page.getByLabel('Precio total (COP), producto A', { exact: true }).fill('20000');
  assert.deepEqual((await stored(a)).trips, before.trips);
  await audit(a, 'revision-foto');
  await click(a, 'Guardar producto');

  await uploadPhoto(a, path.join(ROOT, 'fixtures/evolution/coffee-b.png'), 'respuesta inválida');
  await see(a, 'La respuesta del análisis no es válida.');
  await audit(a, 'ocr-invalido');
  await see(a, 'Escribir producto');
  await click(a, 'Atrás', 'button', dialog(a));

  await uploadPhoto(a, path.join(ROOT, 'fixtures/evolution/coffee-b.png'), photo(38000, 1, 'kg'));
  await see(a, 'Revisa los datos');
  await click(a, 'Guardar producto');
  await click(a, 'Comparar (2)');
  await seeAll(a, ['$40.000 por kilo', '$38.000 por kilo', /Te ahorras 5\s*%/], dialog(a));
  assert.deepEqual((await stored(a)).trips, before.trips);
  await audit(a, 'comparacion');
  t.notes.push('En web la cámara usa un selector de archivos; se probó su cancelación. El permiso nativo de cámara requiere un dispositivo.');
});

test('F07', 'Registrar vencimientos pasados, de hoy y futuros sin avisos amarillos', async (t) => {
  const issues = [];
  for (const width of WIDTHS) {
    const s = b01();
    const items = s.trips[0].items;
    items[0].expiryBatches = [{ id: 'lote_pasado', date: '2026-12-19', qty: 1, status: 'available' }];
    items[1].expiryBatches = [
      { id: 'lote_hoy', date: '2026-12-20', qty: 1, status: 'available' },
      { id: 'lote_futuro', date: '2026-12-30', qty: 1, status: 'available' },
    ];
    const a = await open(t, { state: s, width });
    await click(a, 'Ver y gestionar vencimientos');
    const all = control(a, 'Mis alimentos');
    if (await all.isVisible().catch(() => false)) await all.click();
    await seeAll(a, ['venció ayer', 'vence hoy', 'vence en diez días'], dialog(a));
    await audit(a, 'vencimientos');
    const yellow = await dialog(a).evaluate((root) => [...root.querySelectorAll('*')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g)?.map(Number);
      return c && (c[3] ?? 1) > 0.1 && c[0] > 220 && c[1] > 180 && c[2] < 160;
    }).map((e) => ({ color: getComputedStyle(e).backgroundColor, text: e.textContent.trim().slice(0, 80) })));
    if (yellow.length) issues.push(`${width}px: fondos amarillos ${JSON.stringify(yellow)}`);

    await click(a, /^Ver carne, vencimiento 20\/12\/2026/);
    await see(a, 'Fecha de vencimiento: 20/12/2026');
    await click(a, 'Ya lo consumí');
    await until(async () => (await stored(a)).trips[0].items[1].expiryBatches[0].status === 'consumed');
    await reload(a);
    await click(a, 'Ver y gestionar vencimientos');
    if (await all.isVisible().catch(() => false)) await all.click();
    assert.equal(await control(a, /^Ver carne, vencimiento 20\/12\/2026/).count(), 0);
    await control(a, /^Ver carne, vencimiento 30\/12\/2026/).waitFor();
    await a.context.close();
  }
  assert.deepEqual(issues, []);
});

test('F08', 'Editar porciones y consultar preferencias desde recetas y ajustes', async (t) => {
  const a = await open(t, { width: 320 });
  await click(a, 'Proponer mi mercado');
  await click(a, 'Dos personas', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Una semana', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Vegetariana', 'radio');
  await click(a, 'Siguiente');
  await click(a, 'Alergias declaradas', 'checkbox');
  await click(a, 'Maní: Alergias declaradas', 'checkbox');
  await click(a, 'Siguiente');
  await click(a, 'Crear propuesta');
  await click(a, 'Listo');

  await tab(a, 'Recetas');
  await click(a, 'Recetas por porciones');
  a.ai.value = { recipes: [llm.recipes.recipes[1]] };
  await click(a, 'Generar recetas con IA');
  await click(a, 'Ver receta Arroz con lentejas de prueba');
  await a.page.getByLabel('Porciones', { exact: true }).fill('4');
  await seeAll(a, ['arroz: 600 g (crudo)', 'lentejas: 300 g (crudo)', 'Nutrición estimada', 'USDA FoodData Central', 'MercApp no puede garantizar la ausencia de trazas.']);
  await audit(a, 'receta');
  await a.page.getByLabel('Porciones', { exact: true }).fill('0');
  await a.page.waitForTimeout(300);
  t.notes.push(`Porciones inválidas: ${(await text(a, dialog(a))).slice(0, 700)}`);
  await see(a, /entre 1 y 100/);
  await a.page.getByLabel('Porciones', { exact: true }).fill('3');
  await seeAll(a, ['arroz: 450 g (crudo)', 'lentejas: 225 g (crudo)']);
  await click(a, 'Guardar receta');
  await until(async () => (await stored(a)).planning?.savedRecipes?.[0]?.servings === 3);
  await reload(a);
  await tab(a, 'Cuenta');
  await click(a, 'Ajustes');
  await click(a, 'Ver o cambiar mi perfil de mercado');
  await seeAll(a, ['2 personas', 'Vegetariana', 'Alergias declaradas: Maní'], dialog(a));
  await audit(a, 'perfil');
});

test('F09', 'Revisar textos, imágenes y diseño de todas las secciones en cuatro anchos', async (t) => {
  const issues = [];
  for (const width of WIDTHS) {
    const s = trendFixture();
    const active = b01().trips[0];
    active.id = 'trip_active';
    s.trips.push(active);
    s.activeTripId = active.id;
    const a = await open(t, { state: s, width });
    for (const [label, name] of [['Mercado', 'mercado'], ['Recetas', 'recetas'], ['Historial', 'historial'], ['Estadísticas', 'estadisticas'], ['Cuenta', 'cuenta']]) {
      await tab(a, label);
      await audit(a, name);
    }
    await tab(a, 'Historial');
    await a.page.getByLabel(/Ver compras de/).first().click();
    await audit(a, 'detalle-historial');
    await tab(a, 'Mercado');
    await edit(a, 'yogur');
    await audit(a, 'editar');
    await click(a, 'Cerrar', 'button', dialog(a));
    await click(a, 'Cerrar compra');
    await audit(a, 'cierre');
    await reload(a);

    a.ai.mode = 'timeout';
    await click(a, 'Proponer mi mercado');
    await click(a, 'Dos personas', 'radio');
    await click(a, 'Siguiente');
    await click(a, 'Una semana', 'radio');
    await click(a, 'Siguiente');
    for (let i = 0; i < 3; i++) await click(a, 'Omitir esta pregunta');
    await see(a, 'Armando tu mercado…');
    await audit(a, 'cargando');
    await see(a, 'La IA tardó demasiado en responder.', undefined, 15000);
    await audit(a, 'error-ia');
    if (a.external.length) t.notes.push(`${width}px solicitudes externas bloqueadas: ${[...new Set(a.external)].join(', ')}`);
    await a.context.close();

    const empty = await open(t, { fresh: true, tour: true, width });
    await see(empty, 'Te mostramos cómo registrar tus compras');
    await audit(empty, 'recorrido');
    for (let i = 1; i < 8; i++) {
      await empty.page.getByText(`${i} de 8`, { exact: true }).waitFor();
      await click(empty, 'Siguiente');
      await empty.page.getByText(`${i + 1} de 8`, { exact: true }).waitFor();
      if (i === 2) await audit(empty, 'recorrido-navegacion');
    }
    await click(empty, '¡Vamos!');
    await until(async () => await empty.page.evaluate(() => localStorage.getItem('@tour_guide:mercapp-welcome-v3') === 'completed'));
    await reload(empty);
    await empty.page.waitForTimeout(1200);
    assert.equal(await empty.page.getByText('Te mostramos cómo registrar tus compras').isVisible().catch(() => false), false);
    await audit(empty, 'usuario-nuevo');
    await tab(empty, 'Cuenta');
    await click(empty, 'Ajustes');
    await click(empty, 'Ver el recorrido de MercApp otra vez');
    await see(empty, 'Te mostramos cómo registrar tus compras');
    await click(empty, 'Omitir');
    await empty.context.close();
  }
  for (const r of t.audits) {
    const at = `${r.width}px ${r.screen}`;
    if (r.overflow) issues.push(`${at}: desbordamiento horizontal`);
    for (const c of r.clipped) issues.push(`${at}: recorte ${JSON.stringify(c)}`);
    for (const c of r.technical) issues.push(`${at}: texto técnico ${c}`);
    for (const im of r.images) {
      if (!im.loaded) issues.push(`${at}: imagen sin cargar ${im.src}`);
      if (/^https?:/.test(im.src)) issues.push(`${at}: imagen externa ${im.src}`);
    }
  }
  assert.deepEqual([...new Set(issues)], []);
});

test('F10', 'Contraste, controles táctiles, accesibilidad y movimiento reducido', async (t) => {
  const issues = [];
  for (const width of WIDTHS) {
    const s = prices();
    const a = await open(t, { state: s, width });
    await tab(a, 'Estadísticas');
    await audit(a, 'estadisticas');
    await click(a, 'Ver historial de huevos x30', 'button', section(a, 'Cambios de precio'));
    await audit(a, 'precio');
    await tab(a, 'Mercado');
    await click(a, 'Proponer mi mercado');
    await audit(a, 'propuesta');
    await a.context.close();
  }

  const a = await open(t, { state: b01(), motion: 'reduce' });
  await a.page.evaluate(() => {
    window.__motion = [];
    const sample = () => {
      for (const d of document.querySelectorAll('[role="dialog"], [aria-modal="true"]')) {
        for (let p = d; p; p = p.parentElement) {
          const tr = getComputedStyle(p).transform;
          if (tr && tr !== 'none' && tr !== 'matrix(1, 0, 0, 1, 0, 0)') window.__motion.push(tr);
        }
      }
      if (window.__motion.length < 100 && performance.now() < window.__until) requestAnimationFrame(sample);
    };
    window.__until = performance.now() + 1500;
    requestAnimationFrame(sample);
  });
  await click(a, 'Comparar productos');
  await a.page.waitForTimeout(500);
  const moved = await a.page.evaluate(() => [...new Set(window.__motion)]);
  if (moved.length) issues.push(`Movimiento con preferencia reducida: ${moved.slice(0, 5).join(', ')}`);
  t.notes.push(`Transformaciones observadas al abrir el diálogo con movimiento reducido: ${moved.length}`);

  // El foco debe permanecer dentro del diálogo al usar Tab.
  const escaped = [];
  for (let i = 0; i < 12; i++) {
    await a.page.keyboard.press('Tab');
    const state = await a.page.evaluate(() => ({
      inside: !!document.activeElement?.closest('[role="dialog"],[aria-modal="true"]'),
      name: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 60) || document.activeElement?.tagName,
    }));
    if (!state.inside) escaped.push(state.name);
  }
  if (escaped.length) issues.push(`El foco salió del diálogo: ${[...new Set(escaped)].join(', ')}`);

  for (const r of t.audits) {
    const at = `${r.width}px ${r.screen}`;
    for (const c of r.contrast) issues.push(`${at}: contraste ${JSON.stringify(c)}`);
    for (const c of r.smallTargets) issues.push(`${at}: control pequeño ${JSON.stringify(c)}`);
    for (const c of r.unnamed) issues.push(`${at}: control sin nombre ${JSON.stringify(c)}`);
  }
  assert.deepEqual([...new Set(issues)], []);
});

test('MKT01', 'Restaurar el respaldo de referencia y verificar estadísticas del 27 de diciembre', async (t) => {
  const reference = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/mercapp-backup-pruebas-sep-dic-2026.json'), 'utf8'));
  const clock = '2026-12-27T17:00:00-05:00';
  const a = await open(t, { state: structuredClone(fixtures.empty), clock });
  await tab(a, 'Historial');
  await click(a, 'Respaldo de tus compras');
  await a.page.getByLabel('O pega aquí el texto de una copia').fill(JSON.stringify(reference));
  await click(a, 'Recuperar copia pegada');
  await click(a, 'Sí');
  await until(async () => (await stored(a))?.trips?.length === reference.state.trips.length);
  await reload(a);
  await tab(a, 'Estadísticas');
  await seeAll(a, ['$463.000', 'Mes en curso · provisional']);
  await seeAll(a, [/659,02\s*%/, 'Comparación provisional'], section(a, 'Comparación de gasto'));
  for (const [short, amount] of [['sep', 53000], ['oct', 57600], ['nov', 61000], ['dic', 463000]]) {
    await control(a, new RegExp(`^Ver gasto de ${short}`, 'i')).click();
    await seeAll(a, [cop(amount), short === 'dic' ? 'Mes en curso · provisional' : 'Mes completo'], section(a, 'Gasto mensual'));
  }
  await see(a, '$2.200');
  await see(a, '$61.000');
  const priceCard = section(a, 'Cambios de precio');
  await see(a, /14,29/, control(a, /^Ver historial de huevos x30/, 'button', priceCard));
  await see(a, /6,25/, control(a, /^Ver historial de carne molida/, 'button', priceCard));
  await see(a, /Igual|Sin cambios/, control(a, /^Ver historial de papa/, 'button', priceCard));
  await click(a, 'Sin datos suficientes');
  const filtered = await priceCard.getByRole('button', { name: /^Ver historial de/ }).allInnerTexts();
  assert.equal(filtered.length, 4);
  assert.ok(filtered.every((row) => row.includes('Falta otra compra')));
  await click(a, 'Todos');
  const inflation = section(a, '¿Cuánto se ha encarecido tu mercado?');
  await seeAll(a, [/15,47\s*%/, '$8.200', /42,86\s*%/, '$53.000', '$61.200', 'Resultado provisional'], inflation);
  const how = control(a, '¿Cómo se calcula?', 'button', inflation);
  assert.equal(await how.getAttribute('aria-expanded'), 'false');
  await how.click();
  await see(a, 'Usamos únicamente compras reales finalizadas.', inflation);
  await click(a, 'Ver todo el historial');
  await seeAll(a, ['$634.600', '$126.920', '5 compras']);

  const single = fixture();
  addTrip(single, day('2026-12'), simple(17500, 'arroz', 'granos'));
  const b = await open(t, { state: single, clock });
  await tab(b, 'Estadísticas');
  await see(b, 'Mes en curso · provisional');
  assert.equal((await text(b)).includes('Resultado provisional'), false);
});

test('MKT02', 'Guardar establecimiento y conciliar diferencias pequeñas y grandes', async (t) => {
  const s = fixture();
  addTrip(s, day('2026-12', 20), simple(17500, 'arroz', 'granos'), { status: 'open', storeName: 'MercApp' });
  const a = await open(t, { state: s });
  await click(a, 'Cerrar compra');
  const receipt = a.page.getByPlaceholder('Lo que marcó la caja');
  await receipt.pressSequentially('19000');
  assert.equal(await receipt.inputValue(), '$19.000');
  await click(a, /Confirma otra vez/);
  await see(a, '¿Cerrar con esta diferencia?');
  await receipt.fill('17504');
  await see(a, 'La factura es $4 mayor que la suma de productos.');
  assert.equal((await text(a, dialog(a))).includes('Revisa antes de cerrar'), false);
  await a.page.getByLabel('Establecimiento (opcional)').fill('Tienda Éxito');
  await click(a, 'Cerrar y guardar la compra');
  await until(async () => (await stored(a)).trips.find((trip) => trip.id === s.trips[0].id)?.status === 'closed');
  await reload(a);
  await tab(a, 'Historial');
  await a.page.getByLabel('Buscar en historial').fill('exito');
  await click(a, 'Ver compras de Tienda Éxito');
  await seeAll(a, ['Tienda Éxito', '$17.500', '$17.504', 'La factura es $4 mayor que la suma de productos.']);
});

test('MKT03', 'Distinguir visualmente los estados del presupuesto', async (t) => {
  for (const [amount, label, color] of [
    [50000, 'Presupuesto disponible', 'rgb(8, 118, 70)'],
    [80000, 'Próximo al límite', 'rgb(255, 222, 33)'],
    [120000, 'Presupuesto superado', 'rgb(180, 35, 53)'],
  ]) {
    const s = fixture(100000);
    addTrip(s, day('2026-12', 10), simple(amount, 'arroz', 'granos'));
    addTrip(s, day('2026-12', 20), simple(amount, 'arroz', 'granos'), { status: 'open', budget: 100000 });
    const a = await open(t, { state: s });
    for (const name of ['Mercado', 'Estadísticas']) {
      await tab(a, name);
      await see(a, label);
      const bar = a.page.getByRole('progressbar').first();
      assert.equal(await bar.locator('xpath=./*').first().evaluate((el) => getComputedStyle(el).backgroundColor), color);
    }
    await a.context.close();
  }
});

const requested = (process.env.E2E_ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const unknown = requested.filter((id) => !tests.some((t) => t.id === id));
if (unknown.length) throw new Error(`Escenarios desconocidos: ${unknown.join(', ')}`);
const selected = requested.length ? tests.filter((t) => requested.includes(t.id)) : tests;
const results = [];
try {
  browser = await chromium.launch({ executablePath: process.env.E2E_CHROME || '/usr/bin/google-chrome-stable', headless: true });
  for (const tc of selected) {
    const t = { id: tc.id, contexts: [], current: null, screenshots: [], notes: [], audits: [], pageErrors: [] };
    const began = Date.now();
    let status = 'PASS', error;
    try {
      await tc.fn(t);
      assert.deepEqual(t.pageErrors, [], 'Errores no controlados en la página');
    } catch (e) {
      status = 'FAIL';
      error = e.stack || String(e);
    }
    if (t.current && !t.current.page.isClosed()) {
      try { await shot(t.current, status === 'FAIL' ? 'fallo' : 'final'); } catch {}
    }
    results.push({ id: tc.id, scenario: tc.scenario, status, durationMs: Date.now() - began, ...(error ? { error } : {}), notes: t.notes, screenshots: t.screenshots, audits: t.audits, pageErrors: t.pageErrors });
    console.log(`${status} ${tc.id} ${tc.scenario} (${Math.round((Date.now() - began) / 1000)} s)`);
    if (error) console.log(error.split('\n').slice(0, 18).join('\n'));
    for (const c of t.contexts) await c.close().catch(() => {});
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ baseUrl: BASE, timezone: 'America/Bogota', results }, null, 2) + '\n');
  }
} finally {
  await browser?.close();
}
const counts = Object.fromEntries(['PASS', 'FAIL', 'BLOCKED'].map((s) => [s, results.filter((r) => r.status === s).length]));
console.log(JSON.stringify(counts));
process.exitCode = results.some((r) => r.status !== 'PASS') ? 1 : 0;
