/** Redondeo monetario colombiano: peso entero, mitad hacia arriba. */
export function roundCop(n: number) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x);
}

/** Subtotal de línea a partir de cantidad de venta × precio por unidad de venta. */
export function lineSubtotal(qty: number, unitPrice: number) {
  const q = Number(qty);
  const p = Number(unitPrice);
  if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0) return 0;
  return roundCop(q * p);
}

export function budgetUsage(spent: number, budget: number) {
  const s = Number(spent) || 0;
  const b = Number(budget) || 0;
  if (b <= 0) {
    return { usedPct: 0, remaining: 0, excess: 0, over: false };
  }
  const usedPct = (s / b) * 100;
  return {
    usedPct,
    remaining: Math.max(0, roundCop(b - s)),
    excess: Math.max(0, roundCop(s - b)),
    over: s > b,
  };
}

export const BUDGET_WARNING_PCT = 80;
export type BudgetStatus = 'available' | 'near' | 'over';

export function budgetStatus(usedPct: number): BudgetStatus {
  if (usedPct > 100) return 'over';
  return usedPct >= BUDGET_WARNING_PCT ? 'near' : 'available';
}

/** Presentación del presupuesto usado: hasta 2 decimales, sin ceros de más. */
export function formatUsedPct(usedPct: number) {
  if (!Number.isFinite(usedPct)) return '0';
  const rounded = Math.round((usedPct + Number.EPSILON) * 100) / 100;
  return String(rounded).replace('.', ',');
}
