import { buildReceiptPrompt } from '../domain/aiPrompts';
import { validateExpiryPurchase } from '../domain/expiry';
import {
  applyCorrections,
  cartSignature,
  parseReceipt,
  reconcile,
  reconciliationTotals,
  type Decisions,
  type ReceiptData,
  type ReconciliationRecord,
} from '../domain/receiptReconciliation';
import { todayIso } from '../shared/format';
import { aiReady, completeJson } from './aiComplete';
import { effectiveProvider, testAiConnection, type AiSettings } from './aiSettings';
import { closeReconciledTrip, getAiSettings } from './store';

export type ReceiptErrorCode = 'offline' | 'unavailable' | 'timeout' | 'invalid' | 'unreadable';

export class ReceiptError extends Error {
  code: ReceiptErrorCode;
  constructor(code: ReceiptErrorCode) {
    super(code);
    this.name = 'ReceiptError';
    this.code = code;
  }
}

const offline = (ai: AiSettings) =>
  effectiveProvider(ai) !== 'local' && typeof navigator !== 'undefined' && navigator.onLine === false;

/** aiReady da por listo el Ollama predeterminado aunque nadie lo haya configurado. */
export async function receiptAiStatus(ai: AiSettings = getAiSettings()): Promise<'ready' | 'offline' | 'unavailable'> {
  if (!aiReady(ai)) return 'unavailable';
  if (offline(ai)) return 'offline';
  if (effectiveProvider(ai) === 'local' && !(await testAiConnection(ai)).ok) return 'unavailable';
  return 'ready';
}

/** Devuelve una vista previa validada. No persiste nada. */
export async function readReceiptPhoto(image: string, ai: AiSettings = getAiSettings()): Promise<ReceiptData> {
  if (!aiReady(ai)) throw new ReceiptError('unavailable');
  if (offline(ai)) throw new ReceiptError('offline');
  let raw: string;
  try {
    raw = await completeJson(ai, buildReceiptPrompt(), { dataUrl: image }, { feature: 'factura', timeoutMs: 45000 });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (message === 'offline') throw new ReceiptError('offline');
    if (/timeout|timed out|abort/i.test(message)) throw new ReceiptError('timeout');
    if (e instanceof SyntaxError) throw new ReceiptError('invalid');
    throw new ReceiptError('unavailable');
  }
  const parsed = parseReceipt(String(raw ?? ''));
  if (!parsed.ok) throw new ReceiptError(parsed.error);
  return parsed.data;
}

export type ReconcileInput = {
  tripId: string;
  reconId: string;
  /** Firma del carrito que el usuario revisó. */
  signature: string;
  data: ReceiptData;
  split?: string[];
  decisions: Decisions;
  storeName?: string;
  /** Solo si el usuario decidió conservar la factura. */
  keep?: { photoDataUrl: string | null; original: ReceiptData } | null;
};

export function closeWithReconciliation(input: ReconcileInput) {
  return closeReconciledTrip(input.tripId, input.reconId, (trip) => {
    if (cartSignature(trip.items) !== input.signature) {
      throw new Error('El carrito cambió mientras revisabas. Vuelve a comparar con la factura.');
    }
    const rows = reconcile(trip.items, input.data, { split: input.split });
    const t = reconciliationTotals(trip.items, input.data, rows, input.decisions, input.reconId);
    if (t.paid == null || !(t.paid > 0) || t.unreconciled == null) throw new Error('Escribe el total pagado de la factura');
    const at = todayIso();
    const items = applyCorrections(trip.items, t.corrections, at);
    const changed = new Set(t.corrections.map((c) => c.itemId));
    for (const item of items) {
      if (changed.has(item.id) && item.expiryBatches?.length) {
        const old = trip.items.find((i) => i.id === item.id);
        validateExpiryPurchase(item, item.expiryBatches, old && { purchase: old, batches: old.expiryBatches });
      }
    }
    const reconciliation: ReconciliationRecord = {
      version: 1,
      id: input.reconId,
      at,
      cartTotal: t.cartTotal,
      productsTotal: t.productsTotal,
      concepts: input.data.concepts.map(({ kind, name, amount, included }) => ({ kind, name, amount, included })),
      conceptsTotal: t.conceptsTotal,
      unreconciled: t.unreconciled,
      corrections: t.corrections,
      pending: t.pending,
      ...(input.keep ? { original: input.keep.original } : {}),
    };
    return {
      items,
      storeName: String(input.storeName || input.data.store || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'MercApp',
      receipt: { ...(trip.receipt || {}), ticketTotal: t.paid, photoDataUrl: input.keep?.photoDataUrl || null, reconciliation },
    };
  });
}
