import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { completeJson } from './aiComplete.ts';
import { DEFAULT_AI } from './aiSettings.ts';
import { clearAiUsage, getAiUsage, recordAiUsage } from './aiUsage.ts';
import { AI_USAGE_LIMIT, groupAiUsage, summarizeAiUsage } from '../domain/aiUsage.ts';
import * as store from './store.ts';

const fx = JSON.parse(readFileSync(new URL('../../fixtures/field/synthetic-ux-ai.json', import.meta.url), 'utf8'));
assert.equal(fx.origin, 'synthetic');
const KEY = 'demeter_ai_usage_v1';
const SECRET = 'clave-super-secreta';
const PROMPT = 'alergia privada al maní';
const ANSWER = '{"dato":"respuesta privada"}';
const PHOTO = 'Rk9UT1BSSVZBREExMjM0';
const ai = (provider, model = fx[provider].model) => ({
  ...DEFAULT_AI, provider, cloud_enabled: provider !== 'local', base_url: 'https://llm.example.test',
  api_key: SECRET, text_model: model, vision_model: model,
});
const bodies = {
  gemini: { candidates: [{ content: { parts: [{ text: ANSWER }] } }], usageMetadata: fx.gemini.usageMetadata },
  compatible: { choices: [{ message: { content: ANSWER } }], usage: fx.compatible.usage },
  local: { message: { content: ANSWER }, prompt_eval_count: fx.local.prompt_eval_count, eval_count: fx.local.eval_count },
};
const reply = (...queue) => {
  globalThis.fetch = async () => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) throw next;
    return typeof next === 'number' ? new Response('cuerpo crudo', { status: next }) : new Response(typeof next === 'string' ? next : JSON.stringify(next));
  };
};
const last = async () => (await getAiUsage()).at(-1);

await store.initStore();
const trip = await store.startTrip({ budget: 100000 });

reply(bodies.gemini);
assert.equal(await completeJson(ai('gemini'), PROMPT, undefined, { feature: 'propuesta' }), ANSWER);
let r = await last();
assert.deepEqual(
  [r.feature, r.provider, r.model, r.tripId, r.requests, r.retries, r.inputTokens, r.outputTokens, r.error],
  ['propuesta', 'gemini', fx.gemini.model, trip.id, 1, 0, 3115, 2470, null],
);
assert.ok(r.latencyMs >= 0 && !Number.isNaN(Date.parse(r.at)));
assert.ok(Math.abs(summarizeAiUsage([r]).costCop - fx.gemini.expectedCop) < 0.01);

reply({ ...bodies.gemini, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 7 } });
await completeJson(ai('gemini', 'models/gemini-3.5-flash-lite'), PROMPT, { dataUrl: `data:image/png;base64,${PHOTO}` }, { feature: 'comparacion' });
r = await last();
assert.equal(r.outputTokens, 12);
assert.ok(Math.abs(r.costUsd - 33e-6) < 1e-12);

reply(bodies.compatible);
await completeJson(ai('compatible'), PROMPT, undefined, { feature: 'recetas' });
r = await last();
assert.deepEqual([r.inputTokens, r.outputTokens, r.costUsd], [500, 200, null]);
assert.equal(summarizeAiUsage([r]).costCop, null);

reply(503, bodies.local);
await completeJson(ai('local'), PROMPT, undefined, { feature: 'precios' });
r = await last();
assert.deepEqual([r.requests, r.retries, r.retryError, r.error, r.inputTokens, r.outputTokens], [2, 1, 'http_503', null, 120, 80]);

const fails = async (settings, code, ...queue) => {
  reply(...queue);
  await assert.rejects(() => completeJson(settings, PROMPT));
  const rec = await last();
  assert.equal(rec.error, code);
  assert.equal(rec.feature, 'otra');
  return rec;
};
assert.equal((await fails(ai('gemini'), 'http_401', 401)).requests, 1);
assert.equal((await fails(ai('gemini'), 'red', new TypeError(`fetch failed ${SECRET}`))).retries, 1);
await fails(ai('gemini'), 'desconocido', new Error(`detalle crudo ${PROMPT}`));
await fails(ai('gemini'), 'respuesta_invalida', 'no es json crudo');
assert.equal((await fails({ ...ai('gemini'), api_key: '' }, 'sin_clave', 200)).requests, 0);
globalThis.fetch = () => new Promise(() => {});
await assert.rejects(() => completeJson(ai('gemini'), PROMPT, undefined, { timeoutMs: 5 }));
assert.equal((await last()).error, 'timeout');
await assert.rejects(() => completeJson(ai('gemini'), PROMPT, { dataUrl: 'data:text/plain;base64,AAAA' }));
assert.equal((await last()).error, 'imagen_invalida');

// Sin datos sensibles, ni siquiera si la clave quedó en el campo del modelo.
reply(bodies.gemini);
await completeJson(ai('gemini', SECRET), PROMPT);
assert.equal((await last()).model, 'desconocido');
await completeJson(ai('gemini', 'AIzaSyOtraClave'), PROMPT);
assert.equal((await last()).model, 'desconocido');
recordAiUsage(() => ({ ...r, prompt: PROMPT, error: `crudo ${SECRET}` }), SECRET);
assert.equal((await last()).error, 'desconocido');
const raw = await AsyncStorage.getItem(KEY);
for (const s of [SECRET, 'AIzaSy', PROMPT, 'privad', PHOTO, 'crudo', 'llm.example.test']) assert.ok(!raw.includes(s), s);

const all = await getAiUsage();
assert.equal(groupAiUsage(all, (x) => x.tripId)[0].key, trip.id);
assert.equal(groupAiUsage(all, (x) => x.feature).find((g) => g.key === 'propuesta').calls, 1);
assert.equal(summarizeAiUsage(all).unpriced, 4);

// Límite y almacenamiento dañado.
await AsyncStorage.setItem(KEY, JSON.stringify(Array(AI_USAGE_LIMIT + 20).fill(r)));
await completeJson(ai('gemini'), PROMPT, undefined, { feature: 'factura' });
assert.equal((await getAiUsage()).length, AI_USAGE_LIMIT);
assert.equal((await last()).feature, 'factura');
await AsyncStorage.setItem(KEY, '{roto');
assert.deepEqual(await getAiUsage(), []);

// Un fallo al registrar no rompe la llamada.
const { getItem, setItem } = AsyncStorage;
AsyncStorage.setItem = async () => { throw new Error('lleno'); };
assert.equal(await completeJson(ai('gemini'), PROMPT), ANSWER);
await getAiUsage();
AsyncStorage.setItem = setItem;
AsyncStorage.getItem = async () => { throw new Error('roto'); };
assert.equal(await completeJson(ai('gemini'), PROMPT), ANSWER);
assert.deepEqual(await getAiUsage(), []);
AsyncStorage.getItem = getItem;
recordAiUsage(() => { throw new Error('x'); }, '');

await completeJson(ai('gemini'), PROMPT);
await clearAiUsage();
assert.deepEqual(await getAiUsage(), []);
console.log('aiUsage ok');
