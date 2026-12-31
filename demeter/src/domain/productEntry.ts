/** Reglas puras para llevar una frase interpretada al carrito. */
import { categorizeProduct } from './categories';
import { convertFoodQty, normalizeUnit, positiveNumber } from './food';
import { lineSubtotal, roundCop } from './money';
import { applyPendingDiscount, type ParsedItem } from './parseUtterance';
import { applyAliases, productIdentity, sameProduct, type LearnedWord } from './productIdentity';
import { describeProduct, isMeasuredUnit, type PriceSource } from './productModel';
import { lineFromSpokenUnitPrice } from './units';

export type EntryItem = ParsedItem & { priceSource?: PriceSource };
type Line = { id: string; name: string; qty: number; unit: string; amount: number | null; packQty?: number | null; packUnit?: string | null; brand?: string | null };

const cop = (n: number) => `$${roundCop(n).toLocaleString('es-CO')}`;

/** Una frase sin nombre ("cada una a 20700") completa la última línea sin precio. */
export function pendingTarget<T extends Line>(items: T[], item: EntryItem): T | null {
  if (item.name !== 'producto' || item.qtyExplicit) return null;
  if (item.amount == null && !item.ratePrice && !item.expiryDate) return null;
  if (item.amount == null && !item.ratePrice) return items[items.length - 1] || null;
  return [...items].reverse().find((l) => l.amount == null) || null;
}

/** Total que resulta de aplicar un precio dicho aparte a una línea existente. */
export function followUpTotal(line: Line, item: EntryItem): number | null {
  if (item.eachPrice) {
    return item.eachPrice && (line.unit === 'g' || line.unit === 'ml')
      ? lineFromSpokenUnitPrice(line.qty, line.unit, item.eachPrice)
      : lineSubtotal(line.qty, item.eachPrice);
  }
  if (item.ratePrice) {
    const direct = convertFoodQty(line.qty, line.unit, item.ratePrice.unit);
    const packed = line.packQty && line.packUnit ? convertFoodQty(line.qty * line.packQty, line.packUnit, item.ratePrice.unit) : null;
    const q = direct ?? packed;
    return q == null ? null : lineSubtotal(q, item.ratePrice.amount);
  }
  return item.amount;
}

export function followUpAmbiguous(line: Line, item: EntryItem) {
  if (item.eachPrice || item.ratePrice || item.priceIsTotal || item.amount == null) return false;
  return line.qty > 1 || isMeasuredUnit(line.unit);
}

/** Resuelve la pregunta "¿total o cada uno?". */
export function confirmedPrice(item: EntryItem, choice: 'total' | 'each') {
  const raw = Number(item.amount) || 0;
  const value = raw > 0 && raw < 100 ? raw * 1000 : raw;
  const total = choice === 'total' ? value : lineFromSpokenUnitPrice(Number(item.qty) || 1, item.unit, value);
  return applyPendingDiscount(total, item);
}

/** Precio histórico comparable con la línea nueva. */
export function comparableHistory(prev: { unitPrice: number; unit: string; qty: number; amount: number | null }, qty: number, unit: string) {
  if (!(prev.amount && prev.amount > 0 && prev.qty > 0)) return null;
  const q = convertFoodQty(qty, unit, prev.unit);
  return q == null || q <= 0 ? null : roundCop((prev.amount / prev.qty) * q);
}

/** ponytail: avisa si el precio es menos de la mitad o más del doble del último. */
export function unusualPrice(name: string, amount: number, expected: number | null) {
  if (!expected || expected <= 0) return null;
  const ratio = amount / expected;
  if (ratio >= 0.5 && ratio <= 2) return null;
  return `${name} quedaría en ${cop(amount)} y la última vez habría costado ${cop(expected)}. ¿Está bien?`;
}

export function mergeTarget<T extends Line>(items: T[], item: EntryItem, key: (n: string) => string): T | null {
  return items.find((o) => key(o.name) === key(item.name) && (o.unit || 'und') === (item.unit || 'und') && sameProduct(o, item)) || null;
}

/** Valida la respuesta de IA. El usuario siempre la revisa antes de guardar. */
export function parseEntryJson(raw: string, local: EntryItem, vocabulary: LearnedWord[] = []): EntryItem | null {
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || typeof v.name !== 'string') return null;
    const name = applyAliases(v.name.replace(/[^\p{L}\p{N}\s%&-]/gu, ' '), vocabulary).slice(0, 80);
    const qty = positiveNumber(v.qty, 100000);
    const unit = normalizeUnit(v.unit);
    if (!/[a-z]{2,}/.test(name) || !qty || !unit) return null;
    const packUnit = normalizeUnit(v.packUnit);
    const packQty = packUnit && !isMeasuredUnit(unit) ? positiveNumber(v.packQty, 100000) : null;
    const total = positiveNumber(v.total, 20000000);
    const id = productIdentity(name, vocabulary);
    const brand = id.brand || (typeof v.brand === 'string' && v.brand.trim() ? v.brand.trim().slice(0, 60) : undefined);
    const amount = total ? roundCop(total) : null;
    return {
      name, qty, unit, amount,
      category: categorizeProduct(name),
      qtyExplicit: true,
      amountExplicit: amount != null,
      unitPrice: amount != null ? roundCop(amount / qty) : null,
      ...(packQty && packUnit ? { packQty, packUnit } : {}),
      ...(brand ? { brand } : {}),
      ...(id.variant ? { variant: id.variant } : {}),
      ...(local.expiryDate ? { expiryDate: local.expiryDate } : {}),
      priceSource: 'ia',
    };
  } catch {
    return null;
  }
}

const unitName = (u: string | null) => (u === 'lt' ? 'litro' : u === 'und' ? 'unidad' : u || '');

/** Resumen legible del modelo de producto. */
export function describeLine(line: Parameters<typeof describeProduct>[0]) {
  const m = describeProduct(line);
  const parts: string[] = [];
  if (!m.bulk && m.packages > 1 && m.totalContent != null) parts.push(`${String(m.totalContent).replace('.', ',')} ${m.totalContentUnit === 'und' ? 'unidades' : m.totalContentUnit} en total`);
  if (!m.bulk && m.packages > 1 && m.pricePerPackage) parts.push(`${cop(m.pricePerPackage)} c/u`);
  if (m.comparablePrice && (m.comparableUnit !== 'und' || (!m.bulk && m.netContent != null))) parts.push(`${cop(m.comparablePrice)}/${unitName(m.comparableUnit)}`);
  return parts.join(' · ');
}
