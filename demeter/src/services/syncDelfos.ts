import {
  listTrips,
  markSynced,
  tripTotal,
  type AppSettings,
  type Trip,
} from './store';
import { featureEnabled } from '../shared/featureFlags';
import { bogotaDateOnly } from '../domain/dates';

/**
 * Sync a closed trip as one Delfos expense.
 * Requires Delfos API reachable + CORS.
 * Gate: FEATURES.delfosSync (apagado en v1 tienda).
 */
export async function syncTripToDelfos(trip: Trip, settings: AppSettings) {
  if (!featureEnabled('delfosSync')) {
    throw new Error('El sync con Delfos viene en una próxima versión');
  }
  const base = String(settings.delfosApiBase || '').replace(/\/$/, '');
  if (!base) throw new Error('Pon la URL de Delfos en Ajustes');
  if (trip.status !== 'closed') throw new Error('Solo mandamos mercados ya cerrados');
  if (!(trip.items?.length > 0)) throw new Error('Ese mercado no tiene productos');

  const ticket = trip.receipt?.ticketTotal;
  const total =
    ticket != null && Number.isFinite(Number(ticket)) && Number(ticket) > 0
      ? Number(ticket)
      : tripTotal(trip);
  if (!total || total <= 0) throw new Error('Ese mercado suma 0 · nada que mandar');

  const body = {
    amount: total,
    currency: settings.currency || 'COP',
    description: `MercApp · ${trip.storeName || 'Mercado'} · ${trip.items.length} ítems`,
    category: 'Mercado',
    payment_method: 'other',
    account_id: settings.delfosAccountId || null,
    date: bogotaDateOnly(trip.closedAt || trip.createdAt || new Date()) || new Date().toISOString().slice(0, 10),
  };

  const res = await fetch(`${base}/api/expenses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Delfos HTTP ${res.status}`);
  }
  return { expense: (data as { expense?: unknown }).expense || data, payload: data };
}

/** Cerrados sin sync ok (null o fallido) — pueden acumularse meses. */
export function pendingSyncTrips(): Trip[] {
  if (!featureEnabled('delfosSync')) return [];
  return listTrips().filter(
    (t) =>
      t.status === 'closed' &&
      !t.sync?.ok &&
      (t.items?.length ?? 0) > 0 &&
      // total 0 no tiene sentido en Delfos
      (Number(t.receipt?.ticketTotal) > 0 || tripTotal(t) > 0),
  );
}

export type SyncBatchResult = {
  ok: number;
  fail: number;
  total: number;
  errors: string[];
};

/**
 * Sincroniza todos los mercados pendientes, uno a uno.
 * Si falló uno, sigue con el resto (no pierde el lote).
 */
export async function syncAllPendingToDelfos(
  settings: AppSettings,
): Promise<SyncBatchResult> {
  if (!featureEnabled('delfosSync')) {
    return { ok: 0, fail: 0, total: 0, errors: ['Sync Delfos desactivado (feature flag)'] };
  }
  const pending = pendingSyncTrips();
  const errors: string[] = [];
  let ok = 0;
  let fail = 0;

  for (const trip of pending) {
    const label = trip.storeName || trip.id;
    try {
      const res = await syncTripToDelfos(trip, settings);
      const expenseId = (res.expense as { id?: string } | undefined)?.id;
      await markSynced(trip.id, {
        at: new Date().toISOString(),
        ok: true,
        expenseId,
      });
      ok += 1;
    } catch (e: any) {
      const msg = e?.message || 'sync falló';
      errors.push(`${label}: ${msg}`);
      await markSynced(trip.id, {
        at: new Date().toISOString(),
        ok: false,
        error: msg,
      });
      fail += 1;
    }
  }

  return { ok, fail, total: pending.length, errors };
}
