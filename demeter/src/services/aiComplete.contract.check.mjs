import assert from 'node:assert/strict';
import { completeJson } from './aiComplete.ts';
import { DEFAULT_AI } from './aiSettings.ts';

const original = globalThis.fetch;
const image = { dataUrl: 'data:image/png;base64,aGVsbG8=' };
let calls = [];

function mock(provider, status = 200) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    const content = '```json\n{"ok":true}\n```';
    const data = provider === 'local'
      ? { message: { content } }
      : provider === 'gemini'
        ? { candidates: [{ content: { parts: [{ text: content }] } }] }
        : { choices: [{ message: { content } }] };
    return new Response(JSON.stringify(data), { status });
  };
}

try {
  for (const provider of ['local', 'gemini', 'compatible']) {
    const ai = {
      ...DEFAULT_AI,
      provider,
      cloud_enabled: provider !== 'local',
      base_url: 'https://llm.example.test',
      api_key: 'test-key',
    };
    calls = [];
    mock(provider);
    assert.equal(await completeJson(ai, 'analiza', image), '{"ok":true}');
    assert.equal(calls.length, 1);
    assert.ok(!calls[0].url.includes('test-key'));
    const body = calls[0].body;
    if (provider === 'local') assert.deepEqual(body.messages[1].images, ['aGVsbG8=']);
    if (provider === 'gemini') {
      assert.deepEqual(body.contents[0].parts[1].inlineData, { mimeType: 'image/png', data: 'aGVsbG8=' });
      assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-key');
    }
    if (provider === 'compatible') assert.equal(body.messages[1].content[1].image_url.url, image.dataUrl);

    calls = [];
    mock(provider, 401);
    await assert.rejects(() => completeJson(ai, 'analiza'), /HTTP 401/);
    assert.equal(calls.length, 1);

    calls = [];
    mock(provider, 503);
    await assert.rejects(() => completeJson(ai, 'analiza'), /HTTP 503/);
    assert.equal(calls.length, 2);

    calls = [];
    await assert.rejects(() => completeJson(ai, 'analiza', { dataUrl: 'data:text/plain;base64,AAAA' }));
    assert.equal(calls.length, 0);
  }

  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((fn, ms, ...args) => realSetTimeout(fn, ms >= 8000 ? 5 : ms, ...args));
  try {
    let attempts = 0;
    globalThis.fetch = () => {
      attempts++;
      return new Promise(() => {});
    };
    await assert.rejects(() => completeJson(DEFAULT_AI, 'analiza'), /timeout/);
    assert.equal(attempts, 1);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
} finally {
  globalThis.fetch = original;
}

console.log('aiComplete.contract check ok');

const { providerMeta, isImageGenerationModel } = await import('./aiSettings.ts');
assert.equal(providerMeta('gemini').suggested_text_model, 'gemini-3.8-flash');
assert.equal(providerMeta('gemini').suggested_vision_model, 'gemini-3.8-flash');
for (const model of ['gemini-2.5-flash-image', 'models/gemini-3-pro-image-preview', 'google/gemini-2.5-flash-image', 'imagen-4.0-generate-001', 'gpt-image-1']) {
  assert.equal(isImageGenerationModel(model), true, model);
}
for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'llava', '']) {
  assert.equal(isImageGenerationModel(model), false, model);
}
