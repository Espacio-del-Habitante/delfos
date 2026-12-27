export function formatCop(amount: number | null | undefined) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n).toLocaleString('es-CO');
  return `${n < 0 ? '-' : ''}$${abs}`;
}

/** Pesos con hasta 2 decimales, para precios unitarios y montos fraccionarios. */
export function formatCopDecimal(amount: number) {
  if (!Number.isFinite(amount)) return '—';
  const rounded = Math.round((Math.abs(amount) + Number.EPSILON) * 100) / 100;
  const value = rounded.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 && rounded > 0 ? '-' : ''}$${value}`;
}

export function formatCompareNumber(value: number, maximumFractionDigits = 3) {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });
}

/** Diferencias de contenido: usa gramos o mililitros cuando es menor que la unidad base. */
export function formatCompareQty(qty: number, unit: string) {
  let q = Math.abs(qty);
  let u = unit;
  if (q > 0 && q < 1 && (u === 'kg' || u === 'lt')) {
    q *= 1000;
    u = u === 'kg' ? 'g' : 'ml';
  }
  return `${formatCompareNumber(q)} ${formatUnit(u, Number(q.toFixed(3)))}`;
}

const UNIT_ONE: Record<string, string> = {
  und: 'unidad',
  paq: 'paquete',
  lb: 'libra',
  kg: 'kilo',
  g: 'gramo',
  gr: 'gramo',
  ml: 'mililitro',
  lt: 'litro',
  lata: 'lata',
  bolsa: 'bolsa',
  cubeta: 'cubeta',
  botella: 'botella',
};

const UNIT_MANY: Record<string, string> = {
  und: 'unidades',
  paq: 'paquetes',
  lb: 'libras',
  kg: 'kilos',
  g: 'gramos',
  gr: 'gramos',
  ml: 'mililitros',
  lt: 'litros',
  lata: 'latas',
  bolsa: 'bolsas',
  cubeta: 'cubetas',
  botella: 'botellas',
};

export function formatUnit(unit: string | undefined, qty = 1) {
  const u = unit || 'und';
  const n = Math.abs(Number(qty));
  if (n === 1) return UNIT_ONE[u] || u;
  return UNIT_MANY[u] || UNIT_ONE[u] || u;
}

export function formatPct(value: number | null | undefined) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0%';
  const rounded = Math.round(n * 10) / 10;
  return `${String(rounded).replace('.', ',')}%`;
}

export function formatQty(qty: number | null | undefined, unit?: string) {
  const q = Number(qty);
  const u = unit || 'und';
  if (!Number.isFinite(q)) return `— ${formatUnit(u)}`;
  // En kg/lb, 1530 no puede verse como 1.530: el punto de miles se lee como decimal.
  const label =
    (u === 'kg' || u === 'lb') && q >= 100
      ? String(q)
      : q.toLocaleString('es-CO', {
          maximumFractionDigits: 3,
          minimumFractionDigits: 0,
        });
  return `${label} ${formatUnit(u, q)}`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayIso() {
  return new Date().toISOString();
}
