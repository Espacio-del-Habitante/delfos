/** Diff ticket vs carrito: avisar antes de cerrar a ciegas. */

export const TICKET_GAP_ABS = 10_000;
export const TICKET_GAP_PCT = 0.03;

export function ticketCartDiff(ticket: number | null | undefined, cart: number) {
  const t = Number(ticket);
  const c = Number(cart) || 0;
  if (!Number.isFinite(t) || t <= 0) return null;
  return t - c;
}

/** true si el hueco merece freno (abs ≥ $10k o ≥ 3% del carrito). */
export function ticketGapRisky(ticket: number | null | undefined, cart: number) {
  const diff = ticketCartDiff(ticket, cart);
  if (diff == null) return false;
  const abs = Math.abs(diff);
  const c = Math.max(0, Number(cart) || 0);
  return abs >= TICKET_GAP_ABS || (c > 0 && abs >= c * TICKET_GAP_PCT);
}
