import {
  effectiveProvider,
  providerMeta,
  type AiSettings,
} from './aiSettings';
import { aiCostUsd, aiErrorCode, aiTokens, type AiFeature, type AiTokens } from '../domain/aiUsage';
import { aiUsageTrip, recordAiUsage } from './aiUsage';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function stripJsonFence(raw: string) {
  const s = String(raw || '').trim();
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (m ? m[1] : s).trim();
}

export type AiImage = { dataUrl: string };

function imageParts(image?: AiImage) {
  if (!image) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(image.dataUrl);
  if (!m) throw new Error('La imagen no tiene un formato compatible');
  return { mime: m[1], base64: m[2], dataUrl: image.dataUrl };
}

export type { AiFeature };
export type AiCallOptions = { feature?: AiFeature; timeoutMs?: number };

/** Completar texto o imagen → JSON, usando la config de MercApp. */
type Trace = AiTokens & { requests: number; retries: number; retryError: string | null };

function trace(t: Trace, data: unknown, provider: AiSettings['provider']) {
  try {
    Object.assign(t, aiTokens(provider, data));
  } catch {
    /* Medir es opcional. */
  }
}

export async function completeJson(ai: AiSettings, prompt: string, image?: AiImage, opts: AiCallOptions = {}): Promise<string> {
  const started = Date.now();
  const tripId = aiUsageTrip();
  const t: Trace = { requests: 0, retries: 0, retryError: null, inputTokens: null, outputTokens: null };
  let error: string | null = null;
  try {
    return await completeWithRetry(ai, prompt, image, opts, t);
  } catch (e) {
    error = aiErrorCode(e);
    throw e;
  } finally {
    recordAiUsage(() => {
      const provider = effectiveProvider(ai);
      const meta = providerMeta(provider);
      const model = image ? ai.vision_model || meta.suggested_vision_model : ai.text_model || meta.suggested_text_model;
      return { ...t, at: new Date(started).toISOString(), feature: opts.feature ?? 'otra', provider, model, tripId, latencyMs: Date.now() - started, costUsd: aiCostUsd(model, t), error };
    }, ai?.api_key);
  }
}

async function completeWithRetry(ai: AiSettings, prompt: string, image: AiImage | undefined, opts: AiCallOptions, t: Trace): Promise<string> {
  imageParts(image);
  if (
    effectiveProvider(ai) !== 'local' &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    throw new Error('offline');
  }
  try {
    return await completeJsonOnce(ai, prompt, image, opts, t);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/Falta la clave|HTTP 4\d\d|timeout|offline/.test(msg)) throw e;
    t.retries++;
    t.retryError = aiErrorCode(e);
    return completeJsonOnce(ai, prompt, image, opts, t);
  }
}

async function completeJsonOnce(ai: AiSettings, prompt: string, image: AiImage | undefined, opts: AiCallOptions, t: Trace): Promise<string> {
  const provider = effectiveProvider(ai);
  const meta = providerMeta(provider);
  const base = (ai.base_url || meta.default_base_url).replace(/\/$/, '');
  const img = imageParts(image);
  const model = img
    ? ai.vision_model || meta.suggested_vision_model
    : ai.text_model || meta.suggested_text_model;
  const timeout = opts.timeoutMs ?? (img ? 20000 : 8000);

  if (provider === 'local') {
    t.requests++;
    const res = await withTimeout(
      fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: 'Responde solo JSON válido, sin markdown.' },
            { role: 'user', content: prompt, ...(img ? { images: [img.base64] } : {}) },
          ],
        }),
      }),
      timeout,
    );
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = (await res.json()) as { message?: { content?: string } };
    trace(t, data, provider);
    return stripJsonFence(data.message?.content || '');
  }

  if (provider === 'gemini') {
    if (!ai.api_key.trim()) throw new Error('Falta la clave de acceso de Gemini');
    // Header en vez de ?key= evita filtrar la key en logs de URL.
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent`;
    t.requests++;
    const res = await withTimeout(
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': ai.api_key.trim(),
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              ...(img ? [{ inlineData: { mimeType: img.mime, data: img.base64 } }] : []),
            ],
          }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }),
      timeout,
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    trace(t, data, provider);
    return stripJsonFence(text);
  }

  if (!ai.api_key.trim()) throw new Error('Falta la clave de acceso');
  t.requests++;
  const res = await withTimeout(
    fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ai.api_key.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Responde solo JSON válido.' },
          {
            role: 'user',
            content: img
              ? [
                  { type: 'text', text: prompt },
                  { type: 'image_url', image_url: { url: img.dataUrl } },
                ]
              : prompt,
          },
        ],
      }),
    }),
    timeout,
  );
  if (!res.ok) throw new Error(`Compatible HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  trace(t, data, provider);
  return stripJsonFence(data.choices?.[0]?.message?.content || '');
}

export function aiReady(ai: AiSettings) {
  const provider = effectiveProvider(ai);
  const meta = providerMeta(provider);
  if (provider === 'local') return true;
  return Boolean(ai.api_key.trim()) || !meta.needs_key;
}
