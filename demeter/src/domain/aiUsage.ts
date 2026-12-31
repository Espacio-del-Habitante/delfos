export type AiFeature = 'interpretacion' | 'comparacion' | 'factura' | 'propuesta' | 'recetas' | 'precios' | 'otra';
type AiProviderId = 'local' | 'gemini' | 'compatible';

/** USD por millón de tokens (entrada, salida). Fuente y fecha en docs/AI_ARCHITECTURE.md. */
export const AI_RATES: Record<string, readonly [number, number]> = {
  'gemini-2.5-flash-lite': [0.1, 0.4],
  'gemini-3.5-flash-lite': [0.3, 2.5],
};
export const COP_PER_USD = 3416;
export const AI_USAGE_LIMIT = 300;

const FEATURES: readonly AiFeature[] = ['interpretacion', 'comparacion', 'factura', 'propuesta', 'recetas', 'precios', 'otra'];
const PROVIDERS: readonly AiProviderId[] = ['local', 'gemini', 'compatible'];

export type AiUsageRecord = {
  at: string;
  feature: AiFeature;
  provider: AiProviderId;
  model: string;
  tripId: string | null;
  /** Peticiones HTTP enviadas, incluidos los reintentos. */
  requests: number;
  retries: number;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  /** Código del error final; null si la llamada respondió. */
  error: string | null;
  /** Código del error que provocó el reintento. */
  retryError: string | null;
};

export type AiTokens = { inputTokens: number | null; outputTokens: number | null };

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

export function aiTokens(provider: AiProviderId, data: any): AiTokens {
  if (provider === 'gemini') {
    const u = data?.usageMetadata;
    const out = count(u?.candidatesTokenCount);
    const thoughts = count(u?.thoughtsTokenCount);
    // Gemini cobra los tokens de razonamiento como salida.
    return { inputTokens: count(u?.promptTokenCount), outputTokens: out == null && thoughts == null ? null : (out ?? 0) + (thoughts ?? 0) };
  }
  if (provider === 'local') return { inputTokens: count(data?.prompt_eval_count), outputTokens: count(data?.eval_count) };
  return { inputTokens: count(data?.usage?.prompt_tokens), outputTokens: count(data?.usage?.completion_tokens) };
}

export function aiErrorCode(e: unknown) {
  const msg = e instanceof Error ? e.message : '';
  const http = /^(?:Ollama|Gemini|Compatible) HTTP (\d{3})$/.exec(msg);
  if (http) return `http_${http[1]}`;
  if (msg === 'timeout' || msg === 'offline') return msg;
  if (msg.startsWith('Falta la clave')) return 'sin_clave';
  if (msg === 'La imagen no tiene un formato compatible') return 'imagen_invalida';
  if (e instanceof SyntaxError) return 'respuesta_invalida';
  if (e instanceof TypeError || /network|fetch/i.test(msg)) return 'red';
  return 'desconocido';
}

const safeCode = (v: unknown) =>
  v == null ? null : typeof v === 'string' && /^(http_\d{3}|timeout|offline|sin_clave|imagen_invalida|respuesta_invalida|red)$/.test(v) ? v : 'desconocido';

/** El modelo lo escribe la persona: una clave pegada ahí por error no se guarda. */
export function safeModel(model: unknown, secret = '') {
  const m = String(model ?? '').trim();
  const key = secret.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/.test(m) || (key && m.includes(key)) ||
    /(^|\/)(sk-|gsk_|AIza|xai-|hf_|AQ\.)/.test(m) || /[A-Za-z0-9_]{32,}/.test(m)) return 'desconocido';
  return m;
}

export function aiCostUsd(model: string, t: AiTokens): number | null {
  const id = model.toLowerCase().replace(/^(models|google)\//, '');
  const rate = Object.prototype.hasOwnProperty.call(AI_RATES, id) ? AI_RATES[id] : null;
  if (!rate || t.inputTokens == null || t.outputTokens == null) return null;
  return (t.inputTokens * rate[0] + t.outputTokens * rate[1]) / 1e6;
}

/** Copia solo los campos permitidos, tanto al registrar como al leer. */
export function aiUsageRecord(r: Partial<AiUsageRecord>, secret = ''): AiUsageRecord {
  const at = new Date(r.at ?? NaN);
  const cost = r.costUsd;
  return {
    at: Number.isNaN(at.getTime()) ? new Date(0).toISOString() : at.toISOString(),
    feature: FEATURES.includes(r.feature!) ? r.feature! : 'otra',
    provider: PROVIDERS.includes(r.provider!) ? r.provider! : 'local',
    model: safeModel(r.model, secret),
    tripId: typeof r.tripId === 'string' && /^[\w-]{1,64}$/.test(r.tripId) ? r.tripId : null,
    requests: count(r.requests) ?? 0,
    retries: count(r.retries) ?? 0,
    latencyMs: count(r.latencyMs) ?? 0,
    inputTokens: count(r.inputTokens),
    outputTokens: count(r.outputTokens),
    costUsd: typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null,
    error: safeCode(r.error),
    retryError: safeCode(r.retryError),
  };
}

export function summarizeAiUsage(records: readonly AiUsageRecord[]) {
  const s = { calls: records.length, requests: 0, retries: 0, errors: 0, avgLatencyMs: 0, inputTokens: 0, outputTokens: 0, withTokens: 0, costCop: null as number | null, unpriced: 0 };
  let latency = 0;
  for (const r of records) {
    s.requests += r.requests;
    s.retries += r.retries;
    if (r.error) s.errors++;
    latency += r.latencyMs;
    if (r.inputTokens != null || r.outputTokens != null) {
      s.withTokens++;
      s.inputTokens += r.inputTokens ?? 0;
      s.outputTokens += r.outputTokens ?? 0;
    }
    if (r.costUsd != null) s.costCop = (s.costCop ?? 0) + r.costUsd * COP_PER_USD;
    else if (!r.error) s.unpriced++;
  }
  s.avgLatencyMs = records.length ? Math.round(latency / records.length) : 0;
  return s;
}

export type AiUsageSummary = ReturnType<typeof summarizeAiUsage>;

export function groupAiUsage(records: readonly AiUsageRecord[], by: (r: AiUsageRecord) => string) {
  const groups = new Map<string, AiUsageRecord[]>();
  for (const r of records) {
    const k = by(r);
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  return [...groups].map(([key, list]) => ({ key, ...summarizeAiUsage(list) })).sort((a, b) => b.calls - a.calls);
}
