import { bogotaYmd } from '../domain/dates';
import { historyCopy } from './copy/history';

export function formatStoreName(name?: string | null) {
  return name && name !== 'MercApp' ? name : historyCopy.defaultStore;
}
export function formatCop(amount: number | null | undefined) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n).toLocaleString('es-CO');
  return `${n < 0 ? '-' : ''}$${abs}`;
}

/** Formato de pesos enteros mientras se escribe; vacío conserva el campo opcional. */
export function formatCopInput(text: string, previous = '') {
  let digits = text.replace(/\D/g, '');
  // Al borrar un separador de miles, borrar también el dígito anterior.
  if (text.length === previous.length - 1 && digits === previous.replace(/\D/g, '')) {
    let i = 0;
    while (i < text.length && text[i] === previous[i]) i++;
    if (previous[i] === '.') {
      const before = previous.slice(0, i).replace(/\D/g, '').length;
      if (before > 0) digits = digits.slice(0, before - 1) + digits.slice(before);
    }
  }
  return digits ? formatCop(Number(digits)) : '';
}

/** Escala compacta para ejes de gráficos; el detalle conserva el importe exacto. */
export function formatCopCompact(amount: number) {
  const n = Number(amount) || 0;
  if (Math.abs(n) >= 1_000_000) return `$${formatCompareNumber(n / 1_000_000, 2)} M`;
  if (Math.abs(n) >= 1000) return `$${formatCompareNumber(n / 1000, 1)} mil`;
  return formatCop(n);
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

export function formatEggQty(qty: number) {
  return `${formatCompareNumber(qty)} ${qty === 1 ? 'huevo' : 'huevos'}`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayIso() {
  return new Date().toISOString();
}

/** Porcentaje exacto es-CO: 53,75 %. Recibe el valor en escala 0–100. */
export function formatPercent(value: number | null | undefined, decimals = 2) {
  if (value == null || !Number.isFinite(value)) return '—';
  const d = Math.min(20, Math.max(0, Math.trunc(decimals)));
  const rounded = Math.round((Math.abs(value) + Number.EPSILON) * 10 ** d) / 10 ** d;
  const text = rounded.toLocaleString('es-CO', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
  return `${value < 0 && rounded > 0 ? '-' : ''}${text} %`;
}

export function formatPlural(count: number, singular: string, plural: string) {
  return `${formatCompareNumber(count)} ${Math.abs(count) === 1 ? singular : plural}`;
}

/** Fecha en America/Bogota; las fechas YYYY-MM-DD conservan su día de calendario. */
export function formatDate(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
) {
  const ymd = bogotaYmd(value);
  if (!ymd) return '—';
  const date = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day, 12));
  return date.toLocaleDateString('es-CO', { ...options, timeZone: 'UTC' });
}

/** Mes YYYY-MM, por ejemplo «diciembre de 2026». */
export function formatMonth(key: string, month: 'long' | 'short' = 'long') {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return '—';
  const year = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) return '—';
  const date = new Date(Date.UTC(year, m - 1, 15));
  const name = date.toLocaleDateString('es-CO', { month, timeZone: 'UTC' });
  return `${name} de ${year}`;
}
