export function formatCop(amount: number | null | undefined) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n).toLocaleString('es-CO');
  return `${n < 0 ? '-' : ''}$${abs} COP`;
}

const UNIT_PLURAL: Record<string, string> = {
  cubeta: 'cubetas',
  botella: 'botellas',
  bolsa: 'bolsas',
  paq: 'paq',
  und: 'und',
};

export function formatQty(qty: number | null | undefined, unit?: string) {
  const q = Number(qty);
  const u = unit || 'und';
  if (!Number.isFinite(q)) return `— ${u}`;
  // En kg/lb, 1530 no puede verse como 1.530: el punto de miles se lee como decimal.
  const label =
    (u === 'kg' || u === 'lb') && q >= 100
      ? String(q)
      : q.toLocaleString('es-CO', {
          maximumFractionDigits: 3,
          minimumFractionDigits: 0,
        });
  const unitLabel = q === 1 ? u : UNIT_PLURAL[u] || u;
  return `${label} ${unitLabel}`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayIso() {
  return new Date().toISOString();
}
