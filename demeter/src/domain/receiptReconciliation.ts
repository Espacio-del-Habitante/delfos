import { applyAliases } from './productIdentity';
import { convertExpiryBatches, expiryAssigned } from './expiry';
import { baseUnit, convertFoodQty, foldFood, foodCategory, foodKey, normalizeUnit, parseDecimal, parseMoney } from './food';
import { lineSubtotal, roundCop } from './money';
import type { ExpiryBatch } from './planning';
import { describeProduct, isMeasuredUnit, samePresentation, type PriceSource } from './productModel';
import { tripLineTotal } from './stats';
import { inferPackFromText, suggestMassCoerce } from './units';

const MAX_MONEY = 100_000_000;
const MAX_QTY = 100_000;
const MAX_LINES = 300;

export type LineProblem = 'name' | 'qty' | 'unit' | 'total' | 'unreadable';

export type ReceiptLine = {
  id: string;
  name: string;
  qty: number | null;
  unit: string;
  unitPrice: number | null;
  /** Valor neto cobrado por la línea, con su descuento ya restado. */
  total: number | null;
  /** Informativo: ya está restado de total. */
  discount: number;
  packQty: number | null;
  packUnit: string | null;
  problem: LineProblem | null;
  /** Cantidad × precio unitario no da el total. */
  inconsistent: boolean;
};

export type ConceptKind = 'tax' | 'discount' | 'charge' | 'adjustment';
export type ReceiptConcept = {
  id: string;
  kind: ConceptKind;
  name: string;
  /** Con signo: positivo suma al total, negativo resta. */
  amount: number;
  /** Ya está dentro de los precios de las líneas. */
  included: boolean;
};

export type ReceiptData = {
  store: string | null;
  total: number | null;
  lines: ReceiptLine[];
  concepts: ReceiptConcept[];
};

export type ReconItem = {
  id: string;
  name: string;
  qty: number;
  unit: string;
  amount: number | null;
  category: string;
  createdAt: string;
  unitPrice?: number | null;
  packQty?: number | null;
  packUnit?: string | null;
  needsReview?: boolean;
  estimatedAmount?: number | null;
  brand?: string | null;
  variant?: string | null;
  expiryBatches?: ExpiryBatch[];
  ref?: number;
  priceSource?: PriceSource | null;
};

export type LineValues = { name: string; qty: number; unit: string; amount: number | null; packQty: number | null; packUnit: string | null };

export type DiffKind = 'price' | 'quantity' | 'presentation';
export type ReconStatus = 'exact' | DiffKind | 'missing' | 'extra' | 'possible' | 'unreadable';

export type ReceiptGroup = {
  id: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  discount: number;
  packQty: number | null;
  packUnit: string | null;
  inconsistent: boolean;
  lines: ReceiptLine[];
};

export type ReconRow<T extends ReconItem = ReconItem> = {
  id: string;
  status: ReconStatus;
  diffs: DiffKind[];
  cart: T | null;
  group: ReceiptGroup | null;
  unreadable: ReceiptLine | null;
  /** Valores que quedarían al aceptar. null en 'extra' significa quitar. */
  after: LineValues | null;
  /** Apta para aceptación conjunta. */
  reliable: boolean;
};

export type Decision = { action: 'accept' | 'reject' } | { action: 'edit'; values: LineValues };
export type Decisions = Record<string, Decision>;

export type Correction = {
  id: string;
  itemId: string;
  kind: 'update' | 'add' | 'remove';
  edited: boolean;
  before: LineValues | null;
  after: LineValues | null;
};

export type ReconciliationRecord = {
  version: 1;
  id: string;
  at: string;
  cartTotal: number;
  productsTotal: number;
  concepts: Array<Omit<ReceiptConcept, 'id'>>;
  conceptsTotal: number;
  unreconciled: number;
  corrections: Correction[];
  pending: number;
  original?: ReceiptData;
};

// ---------- Lectura y validación ----------

const tidy = (n: number) => Math.round(n * 1000) / 1000;
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function money(v: unknown): number | null {
  let n: number | null = null;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    const s = v.trim();
    const negative = /^-|-$|^\(.*\)$/.test(s);
    const body = s.replace(/^[-(\s]+|[-)\s]+$/g, '').replace(/\$\s*-/, '$');
    // Algunas cajas imprimen 19,950.
    const parsed = /^\d{1,3}(,\d{3})+$/.test(body.replace(/\$|\s/g, '')) ? Number(body.replace(/\D/g, '')) : parseMoney(body);
    if (parsed != null) n = negative || /\$\s*-/.test(s) ? -parsed : parsed;
  }
  if (n == null || !Number.isFinite(n) || Math.abs(n) > MAX_MONEY) return null;
  return roundCop(n);
}

function quantity(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseDecimal(v) : null;
  return n != null && Number.isFinite(n) && n > 0 && n <= MAX_QTY && tidy(n) > 0 ? tidy(n) : null;
}

const UNIT_EXTRA: Record<string, string> = { un: 'und', uni: 'und', unid: 'und', uds: 'und', unds: 'und', ea: 'und', kgs: 'kg', grs: 'g', cc: 'ml', lts: 'lt', lbs: 'lb', pq: 'paq', pqt: 'paq' };
export function receiptUnit(v: unknown): string | null {
  const raw = foldFood(v).replace(/\.$/, '');
  return normalizeUnit(UNIT_EXTRA[raw] || raw);
}

function packFromName(name: string) {
  // "1.800 ml" son mil ochocientos mililitros.
  const clean = name.replace(/(\d)\.(\d{3})(?=\s*(g|gr|gramos?|ml)\b)/gi, '$1$2');
  if (!/\d\s*(kg|kilo|g|lb|libra|ml|mili|l)/i.test(clean)) return null;
  return inferPackFromText(clean);
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, Math.abs(b) * 0.002);
const readableName = (name: string) => (name.match(/\p{L}/gu) || []).length >= 2 && !/^[?¿*#x.\-_ ]+$/i.test(name);

export function normalizeReceiptLine(raw: unknown, id: string): ReceiptLine {
  const r = obj(raw) || {};
  const name = text(r.name);
  const qty = quantity(r.qty);
  const unit = r.unit == null || r.unit === '' ? 'und' : receiptUnit(r.unit);
  const price = money(r.unitPrice);
  const unitPrice = price != null && price > 0 ? price : null;
  const discount = Math.abs(money(r.discount) || 0);
  const gross = qty != null && unitPrice != null ? lineSubtotal(qty, unitPrice) : null;
  let total = money(r.total);
  if (total == null && (r.total == null || r.total === '') && gross != null) total = gross - discount;
  else if (total != null && discount > 0 && gross != null && near(total, gross) && !near(total, gross - discount)) total -= discount;
  if (total != null && total <= 0) total = null;

  let packQty = quantity(r.packQty);
  let packUnit = receiptUnit(r.packUnit);
  if (unit && isMeasuredUnit(unit)) packQty = null;
  else if (!packQty || !packUnit) {
    const inferred = packFromName(name);
    packQty = inferred ? quantity(inferred.qty) : null;
    packUnit = inferred?.unit || null;
  }
  if (!packQty) packUnit = null;

  const problem: LineProblem | null =
    r.unreadable === true ? 'unreadable' : !readableName(name) ? 'name' : qty == null ? 'qty' : !unit ? 'unit' : total == null ? 'total' : null;
  return {
    id, name, qty, unit: unit || 'und', unitPrice, total, discount, packQty, packUnit, problem,
    inconsistent: gross != null && total != null && !near(total, gross - discount) && !(discount > 0 && near(total, gross)),
  };
}

const DISCOUNT_RE = /^(dcto|dto|desc|descuento|descto|bono|bonificacion|ahorro|rebaja)\b/;
const TAX_RE = /^(iva|impoconsumo|impuesto|inc|ibua|icui)\b/;
const ADJUST_RE = /^(ajuste|redondeo|aproximacion)\b/;
const CHARGE_RE = /^(domicilio|propina|servicio|recargo|flete)\b/;
const SUMMARY_RE = /^(sub ?total|total|cambio|efectivo|vueltas?|valor pagado|recibido|forma de pago|base (iva|gravable))\b/;

function concept(raw: unknown, id: string, fallback: ConceptKind): ReceiptConcept | null {
  const r = obj(raw);
  if (!r) return null;
  const amount = money(r.amount);
  if (!amount) return null;
  const name = text(r.name, 80);
  const folded = foldFood(name);
  const declared = foldFood(r.kind);
  const kind: ConceptKind = fallback === 'tax' ? 'tax'
    : declared === 'discount' || declared === 'descuento' || DISCOUNT_RE.test(folded) ? 'discount'
    : declared === 'charge' || declared === 'cargo' || CHARGE_RE.test(folded) ? 'charge'
    : 'adjustment';
  return {
    id, kind, name,
    amount: kind === 'discount' ? -Math.abs(amount) : kind === 'adjustment' ? amount : Math.abs(amount),
    // En Colombia el IVA de supermercado viene incluido en el precio.
    included: typeof r.included === 'boolean' ? r.included : kind === 'tax',
  };
}

export function linesTotal(lines: ReceiptLine[]) {
  return lines.reduce((sum, l) => sum + (l.total || 0), 0);
}
export function conceptsTotal(concepts: Array<Pick<ReceiptConcept, 'amount' | 'included'>>) {
  return concepts.reduce((sum, c) => sum + (c.included ? 0 : c.amount), 0);
}

/** Si invertir un concepto hace cuadrar el total impreso, la aritmética manda sobre la marca. */
function settleConcepts(data: ReceiptData): ReceiptConcept[] {
  const { total, lines } = data;
  if (total == null || lines.some((l) => l.total == null)) return data.concepts;
  const gap = total - linesTotal(lines) - conceptsTotal(data.concepts);
  if (Math.abs(gap) <= 1) return data.concepts;
  const flip = (c: ReceiptConcept) => (c.included ? c.amount : -c.amount);
  const lineDiscounts = lines.reduce((s, l) => s + l.discount, 0);
  const candidates: ReceiptConcept[][] = [
    data.concepts.filter((c) => c.kind === 'tax' && !c.included),
    data.concepts.filter((c) => c.kind === 'tax' && c.included),
    data.concepts.filter((c) => c.kind === 'discount' && !c.included && lineDiscounts > 0 && near(-c.amount, lineDiscounts)),
    ...data.concepts.map((c) => [c]),
  ];
  for (const set of candidates) {
    if (set.length && Math.abs(gap - set.reduce((s, c) => s + flip(c), 0)) <= 1) {
      return data.concepts.map((c) => (set.includes(c) ? { ...c, included: !c.included } : c));
    }
  }
  return data.concepts;
}

export type ParseResult = { ok: true; data: ReceiptData } | { ok: false; error: 'invalid' | 'unreadable' };

export function parseReceipt(raw: unknown): ParseResult {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return { ok: false, error: 'invalid' }; }
  }
  const r = obj(value);
  if (!r) return { ok: false, error: 'invalid' };
  if (r.readable === false) return { ok: false, error: 'unreadable' };
  if (!Array.isArray(r.lines)) return { ok: false, error: 'invalid' };
  if (r.lines.length > MAX_LINES) return { ok: false, error: 'invalid' };

  const lines: ReceiptLine[] = [];
  const concepts: ReceiptConcept[] = [];
  const push = (c: ReceiptConcept | null) => { if (c) concepts.push(c); };
  r.lines.forEach((entry, i) => {
    const e = obj(entry);
    const folded = foldFood(e?.name);
    const amount = money(e?.total);
    const id = `c${concepts.length}`;
    if (amount != null) {
      if (SUMMARY_RE.test(folded)) return;
      if (TAX_RE.test(folded)) return push(concept({ name: e!.name, amount, included: e!.included }, id, 'tax'));
      if (amount < 0 || DISCOUNT_RE.test(folded)) return push(concept({ name: e!.name, amount, kind: 'discount' }, id, 'discount'));
      if (ADJUST_RE.test(folded) || CHARGE_RE.test(folded)) return push(concept({ name: e!.name, amount }, id, 'adjustment'));
    }
    lines.push(normalizeReceiptLine(entry, `l${i}`));
  });
  if (!lines.some((l) => !l.problem)) return { ok: false, error: 'unreadable' };
  for (const t of Array.isArray(r.taxes) ? r.taxes.slice(0, 20) : []) push(concept(t, `c${concepts.length}`, 'tax'));
  for (const a of Array.isArray(r.adjustments) ? r.adjustments.slice(0, 20) : []) push(concept(a, `c${concepts.length}`, 'adjustment'));

  const total = money(r.total);
  const data: ReceiptData = { store: text(r.store, 80) || null, total: total != null && total > 0 ? total : null, lines, concepts };
  return { ok: true, data: { ...data, concepts: settleConcepts(data) } };
}

/** Une otra foto de la misma factura. */
export function mergeReceipts(a: ReceiptData, b: ReceiptData): ReceiptData {
  const lines = [...a.lines, ...b.lines].map((l, i) => ({ ...l, id: `l${i}` }));
  const concepts = [...a.concepts];
  for (const c of b.concepts) {
    if (!concepts.some((x) => x.kind === c.kind && x.amount === c.amount && foldFood(x.name) === foldFood(c.name))) concepts.push(c);
  }
  return { store: a.store || b.store, total: b.total ?? a.total, lines, concepts: concepts.map((c, i) => ({ ...c, id: `c${i}` })) };
}

// ---------- Nombres ----------

const STOP = new Set('de del la el los las con y en a al para por x und un unds unidad unidades gr granel kg ml lt paq paquete paquetito bolsa cubeta caja botella tarro'.split(' '));
const ALIAS: Record<string, string> = { yogurt: 'yogur', yoghurt: 'yogur', yogures: 'yogur', mozarella: 'mozzarella', frijoles: 'frijol', huevos: 'huevo' };
const stem = (w: string) => ALIAS[w] || (w.length > 4 && w.endsWith('es') && /[lnrdj]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

function tokens(name: string) {
  const words = applyAliases(foldFood(name))
    .replace(/\bc\/\s*/g, 'con ').replace(/\bs\/\s*/g, 'sin ')
    .replace(/\d+(?:[.,]\d+)?\s*[a-z]{0,9}\b/g, ' ')
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
  return [...new Set(words.map(stem))];
}

function editDistance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function tokenScore(a: string, b: string) {
  if (a === b) return 1;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length < 3) return 0;
  if (l.startsWith(s)) return s.length >= 4 ? 0.9 : l.length - s.length >= 2 && s !== 'pan' && s !== 'sal' ? 0.75 : 0; // abreviaturas de caja: manteq, yog
  if (s.length >= 4 && editDistance(a, b) <= (s.length >= 8 ? 2 : 1)) return 0.85;
  if (s.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return 0.75;
  return 0;
}

const VARIANTS = [
  ['entera', 'deslactosada', 'descremada', 'semidescremada', 'almendra', 'soya'],
  ['blanco', 'integral', 'moreno', 'morena', 'blanca'],
  ['res', 'cerdo', 'pollo', 'pescado'],
  ['fresa', 'mora', 'melocoton', 'durazno', 'vainilla', 'natural'],
  ['crema', 'parmesano', 'campesino', 'mozzarella', 'cuero'],
  ['griego', 'bebible'],
  ['zero', 'light', 'original'],
];

function conflicting(a: string[], b: string[], rawA: string, rawB: string) {
  for (const family of VARIANTS) {
    const x = a.filter((t) => family.includes(t));
    const y = b.filter((t) => family.includes(t));
    if (x.length && y.length && !x.some((t) => y.includes(t))) return true;
  }
  const norm = (s: string) => foldFood(s).replace(/\bc\/\s*/g, 'con ').replace(/\bs\/\s*/g, 'sin ');
  const [na, nb] = [norm(rawA), norm(rawB)];
  return ['sal', 'azucar', 'gas'].some((w) =>
    (na.includes(`con ${w}`) && nb.includes(`sin ${w}`)) || (na.includes(`sin ${w}`) && nb.includes(`con ${w}`)));
}

/** Mejor puntaje de cada palabra de `from` frente a `to`. */
function coverage(from: string[], to: string[]) {
  return from.map((w, i) => {
    let best = 0;
    for (const t of to) {
      best = Math.max(best, tokenScore(w, t));
      // Palabras pegadas o separadas: "mac pollo" / "macpollo", "paliqueso".
      if (best < 0.8 && t.length > w.length + 2 && w.length >= 3) {
        const joined = (from[i + 1] && t === w + from[i + 1]) || (from[i - 1] && t === from[i - 1] + w);
        if (joined) best = 1;
        else if (w.length >= 4 && t.length >= 8 && (t.endsWith(w) || t.startsWith(w.slice(0, 4)))) best = Math.max(best, 0.6);
      }
    }
    return best;
  });
}

export function nameSimilarity(a: string, b: string) {
  if (foodKey(a) === foodKey(b)) return { score: 1, conflict: false };
  const x = tokens(a);
  const y = tokens(b);
  if (!x.length || !y.length) return { score: 0, conflict: false };
  const cx = coverage(x, y);
  const cy = coverage(y, x);
  // La palabra pegada cuenta si alguna de sus partes coincidió.
  const lift = (words: string[], cov: number[], other: string[], otherCov: number[]) =>
    cov.map((v, i) => (v < 1 && words[i].length >= 6 && other.some((o, j) => otherCov[j] === 1 && o !== words[i] && words[i].includes(o) && o.length >= 3) ? 1 : v));
  const sx = lift(x, cx, y, cy);
  const sy = lift(y, cy, x, cx);
  const avg = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
  const [short, long] = x.length <= y.length ? [avg(sx), avg(sy)] : [avg(sy), avg(sx)];
  // La primera palabra suele nombrar el producto.
  const head = Math.max(sx[0], sy[0]);
  const score = Math.min(1, 0.6 * short + 0.25 * long + 0.15 * head);
  return { score, conflict: conflicting(x, y, a, b) };
}

// ---------- Agrupación ----------

const groupKey = (l: ReceiptLine) => foldFood(l.name).replace(/[^a-z0-9]+/g, ' ').trim();

function sameProduct(a: ReceiptLine, b: ReceiptLine) {
  if (groupKey(a) !== groupKey(b) || a.unit !== b.unit) return false;
  if (Boolean(a.packQty) !== Boolean(b.packQty) || !samePresentation({ packQty: a.packQty, packUnit: a.packUnit }, { packQty: b.packQty, packUnit: b.packUnit })) return false;
  const pa = a.unitPrice ?? (a.total! + a.discount) / a.qty!;
  const pb = b.unitPrice ?? (b.total! + b.discount) / b.qty!;
  return near(pa, pb);
}

function toGroup(lines: ReceiptLine[]): ReceiptGroup {
  const first = lines[0];
  const qty = tidy(lines.reduce((s, l) => s + l.qty!, 0));
  const total = linesTotal(lines);
  return {
    id: first.id, name: first.name, qty, unit: first.unit, total,
    unitPrice: roundCop(total / qty),
    discount: lines.reduce((s, l) => s + l.discount, 0),
    packQty: first.packQty, packUnit: first.packUnit,
    inconsistent: lines.some((l) => l.inconsistent),
    lines,
  };
}

export function groupReceiptLines(lines: ReceiptLine[], cart: ReconItem[] = []): ReceiptGroup[] {
  const buckets: ReceiptLine[][] = [];
  for (const line of lines) {
    if (line.problem) continue;
    const bucket = buckets.find((b) => sameProduct(b[0], line));
    if (bucket) bucket.push(line);
    else buckets.push([line]);
  }
  return buckets.flatMap((b) => {
    if (b.length === 1) return [toGroup(b)];
    const scored = cart.map((c) => ({ c, ...nameSimilarity(b[0].name, cartName(c)) })).filter((m) => m.score >= RELIABLE && !m.conflict);
    const top = Math.max(0, ...scored.map((m) => m.score));
    const matches = scored.filter((m) => m.score > top - 0.1).map((m) => m.c);
    // Si el carrito también los separó, se respetan separados.
    if (matches.length > 1) return b.map((l) => toGroup([l]));
    if (!isMeasuredUnit(b[0].unit)) return [toGroup(b)];
    // Pesadas a granel: solo se juntan si el carrito tiene una sola línea y la suma se le acerca más.
    const only = matches[0];
    const sum = b.reduce((s, l) => s + l.qty!, 0);
    if (only) {
      const wanted = convertFoodQty(only.qty, only.unit, b[0].unit);
      const amountGap = (v: number) => Math.abs(v - (only.amount || 0));
      const closer = wanted != null
        ? b.every((l) => Math.abs(sum - wanted) < Math.abs(l.qty! - wanted))
        : Boolean(only.amount) && b.every((l) => amountGap(linesTotal(b)) < amountGap(l.total!));
      if (closer) return [toGroup(b)];
    }
    return b.map((l) => toGroup([l]));
  });
}

// ---------- Comparación ----------

const RELIABLE = 0.62;
const POSSIBLE = 0.3;

const cartName = (c: ReconItem) => {
  const base = foldFood(c.name);
  return [c.name, ...[c.brand, c.variant].filter((v) => v && !base.includes(foldFood(v)))].join(' ');
};

export function valuesOf(c: ReconItem): LineValues {
  return { name: c.name, qty: c.qty, unit: c.unit || 'und', amount: c.amount ?? null, packQty: c.packQty ?? null, packUnit: c.packUnit ?? null };
}
const groupValues = (g: ReceiptGroup): LineValues => ({ name: g.name, qty: g.qty, unit: g.unit, amount: g.total, packQty: g.packQty, packUnit: g.packUnit });

const differs = (a: number, b: number) => Math.abs(a - b) > Math.max(a, b) * 0.005;

/** Compara y propone valores conservando nombre y unidad del carrito cuando se puede. */
export function compareLine(cart: ReconItem, g: ReceiptGroup): { diffs: DiffKind[]; after: LineValues } {
  const before = valuesOf(cart);
  const after = { ...before, amount: g.total };
  const diffs = new Set<DiffKind>();
  const unit = normalizeUnit(before.unit) || 'und';
  const cartBulk = isMeasuredUnit(unit);
  const billBulk = isMeasuredUnit(g.unit);
  const adopt = () => {
    diffs.add('presentation');
    Object.assign(after, { qty: g.qty, unit: g.unit, packQty: g.packQty, packUnit: g.packUnit });
  };

  if (cartBulk && billBulk) {
    const converted = convertFoodQty(before.qty, unit, g.unit);
    if (converted == null || differs(converted, g.qty)) adopt();
  } else if (!cartBulk && billBulk) {
    adopt();
  } else if (cartBulk) {
    // Sin contenido en la factura no hay con qué corregir el peso.
    if (g.packQty && g.packUnit) {
      const content = tidy(g.qty * g.packQty);
      const converted = convertFoodQty(before.qty, unit, g.packUnit);
      if (converted == null) adopt();
      else if (differs(converted, content)) {
        diffs.add('presentation');
        Object.assign(after, { qty: content, unit: g.packUnit, packQty: null, packUnit: null });
      }
    }
  } else if (!before.packQty && g.packQty && g.packUnit && before.qty >= 6 && before.qty !== g.qty &&
    (before.qty === g.packQty || before.qty === g.qty * g.packQty) && (isMeasuredUnit(g.packUnit) ? before.qty >= 50 : true)) {
    // El contenido del empaque quedó anotado como cantidad (500 unidades por 500 g).
    adopt();
  } else {
    if (differs(before.qty, g.qty)) {
      diffs.add('quantity');
      after.qty = g.qty;
    }
    if (!samePresentation(before, g)) {
      diffs.add('presentation');
      Object.assign(after, { packQty: g.packQty, packUnit: g.packUnit });
    }
  }
  if (before.amount == null || roundCop(before.amount) !== g.total) diffs.add('price');
  return { diffs: (['quantity', 'presentation', 'price'] as DiffKind[]).filter((d) => diffs.has(d)), after };
}

function priceBonus(cart: ReconItem, g: ReceiptGroup) {
  const a = Number(cart.amount) || 0;
  if (a <= 0) return 0;
  if (a === g.total) return 0.2;
  const rel = Math.abs(a - g.total) / Math.max(a, g.total);
  return rel < 0.2 ? 0.1 * (1 - rel / 0.2) + 0.03 : rel > 0.6 ? -0.05 : 0;
}

export function reconcile<T extends ReconItem>(cart: T[], data: ReceiptData, opts: { split?: string[] } = {}): ReconRow<T>[] {
  const groups = groupReceiptLines(data.lines, cart);
  const split = new Set(opts.split || []);
  type Pair = { g: ReceiptGroup; c: T; name: number; rank: number; conflict: boolean };
  const pairs: Pair[] = [];
  for (const g of groups) {
    if (split.has(g.id)) continue;
    for (const c of cart) {
      const { score, conflict } = nameSimilarity(g.name, cartName(c));
      const bonus = priceBonus(c, g);
      if (score < POSSIBLE && !(score >= 0.2 && bonus === 0.2)) continue;
      const sameQty = c.qty === g.qty ? 0.02 : 0;
      pairs.push({ g, c, name: score, conflict, rank: score + bonus + sameQty - (conflict ? 0.3 : 0) });
    }
  }
  pairs.sort((a, b) => b.rank - a.rank);

  const byGroup = new Map<string, Pair>();
  const used = new Set<string>();
  for (const p of pairs) {
    if (byGroup.has(p.g.id) || used.has(p.c.id)) continue;
    byGroup.set(p.g.id, p);
    used.add(p.c.id);
  }

  const rows: ReconRow<T>[] = groups.map((g) => {
    const p = byGroup.get(g.id);
    if (!p) return { id: `add:${g.id}`, status: 'missing', diffs: [], cart: null, group: g, unreadable: null, after: groupValues(g), reliable: false };
    const { diffs, after } = compareLine(p.c, g);
    const ambiguous = p.name < 0.95 && pairs.some((o) => o !== p && o.rank > p.rank - 0.08 &&
      ((o.g === g && !used.has(o.c.id)) || (o.c === p.c && !byGroup.has(o.g.id))));
    const trusted = p.name >= RELIABLE && !p.conflict && !ambiguous;
    return {
      id: `upd:${p.c.id}:${g.id}`,
      status: trusted ? diffs[0] || 'exact' : 'possible',
      diffs, cart: p.c, group: g, unreadable: null, after,
      reliable: trusted && diffs.length > 0 && !g.inconsistent,
    };
  });
  for (const l of data.lines) {
    if (l.problem) rows.push({ id: `fix:${l.id}`, status: 'unreadable', diffs: [], cart: null, group: null, unreadable: l, after: null, reliable: false });
  }
  for (const c of cart) {
    if (!used.has(c.id)) rows.push({ id: `del:${c.id}`, status: 'extra', diffs: [], cart: c, group: null, unreadable: null, after: null, reliable: false });
  }
  return rows;
}

// ---------- Decisiones ----------

export const needsDecision = (row: ReconRow) => row.status !== 'exact';

/** Acepta solo coincidencias confiables que el usuario aún no decidió. */
export function acceptReliable(rows: ReconRow[], decisions: Decisions): Decisions {
  const next = { ...decisions };
  for (const row of rows) if (row.reliable && !next[row.id]) next[row.id] = { action: 'accept' };
  return next;
}

export function validValues(v: LineValues | null | undefined): v is LineValues {
  return Boolean(v && text(v.name) && quantity(v.qty) != null && normalizeUnit(v.unit) &&
    typeof v.amount === 'number' && roundCop(v.amount) > 0 && v.amount <= MAX_MONEY);
}

/** Conserva id, fecha y estado de cada lote; ajusta cantidades a la compra corregida. */
export function fitExpiryBatches(before: ReconItem, after: LineValues): ExpiryBatch[] | undefined {
  const batches = before.expiryBatches;
  if (!batches?.length) return batches;
  if (before.qty === after.qty && before.unit === after.unit) return batches;
  let next = convertExpiryBatches(batches, before.unit, after.unit);
  const convertible = convertFoodQty(1, before.unit || 'und', after.unit) != null;
  const assigned = expiryAssigned(next);
  let factor = 1;
  if (!convertible && before.qty > 0) factor = after.qty / before.qty;
  if (assigned * factor > after.qty) factor = after.qty / assigned;
  if (factor === 1) return next;
  const scale = (n: number) => Math.floor(n * factor * 1e6) / 1e6;
  next = next.map((b) => {
    if (!b || b.qty == null) return b;
    const qty = scale(Number(b.qty));
    const out: ExpiryBatch = { ...b, qty: qty > 0 ? qty : null };
    if (b.consumedQty != null) {
      if (qty > 0) out.consumedQty = Math.min(qty, scale(b.consumedQty));
      else delete out.consumedQty;
    }
    return out;
  });
  return next;
}

const same = (a: LineValues, b: LineValues) =>
  a.name === b.name && a.qty === b.qty && a.unit === b.unit && a.amount === b.amount && a.packQty === b.packQty && a.packUnit === b.packUnit;

export function correctionsFor(rows: ReconRow[], decisions: Decisions, reconId: string): Correction[] {
  const out: Correction[] = [];
  for (const row of rows) {
    const d = decisions[row.id];
    if (!d || d.action === 'reject') continue;
    const edited = d.action === 'edit';
    const target = edited ? d.values : row.after;
    const before = row.cart ? valuesOf(row.cart) : null;
    if (!target) {
      if (row.status === 'extra') out.push({ id: row.id, itemId: row.cart!.id, kind: 'remove', edited, before, after: null });
      continue;
    }
    if (!validValues(target)) throw new Error('Revisa el nombre, la cantidad y el precio de cada cambio');
    const after: LineValues = { ...target, name: text(target.name), qty: tidy(target.qty), amount: roundCop(target.amount!) };
    if (before && same(before, after)) continue;
    out.push({
      id: row.id,
      itemId: row.cart ? row.cart.id : `item_${reconId}_${row.group?.id || row.unreadable!.id}`,
      kind: row.cart ? 'update' : 'add',
      edited, before, after,
    });
  }
  return out;
}

/** Fija valores absolutos con ids deterministas: aplicarla dos veces da el mismo resultado. */
export function applyCorrections<T extends ReconItem>(items: T[], corrections: Correction[], at = ''): T[] {
  const byItem = new Map(corrections.map((c) => [c.itemId, c]));
  const fill = (base: T, v: LineValues): T => {
    const next = { ...base, ...v, unitPrice: roundCop(v.amount! / v.qty), needsReview: false, priceSource: 'factura' as const };
    delete next.estimatedAmount;
    return next;
  };
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    seen.add(item.id);
    const c = byItem.get(item.id);
    if (!c) { out.push(item); continue; }
    if (c.kind === 'remove' || !c.after) continue;
    const next = fill(item, c.after);
    const batches = fitExpiryBatches(item, c.after);
    if (batches) next.expiryBatches = batches;
    out.push(next);
  }
  let ref = items.reduce((max, it, i) => Math.max(max, it.ref || i + 1), 0);
  for (const c of byItem.values()) {
    if (c.kind !== 'add' || !c.after || seen.has(c.itemId)) continue;
    const base = { id: c.itemId, category: foodCategory(c.after.name), createdAt: at, ref: ++ref } as T;
    out.push(fill(base, c.after));
  }
  return out;
}

export function reconciliationTotals<T extends ReconItem>(cart: T[], data: ReceiptData, rows: ReconRow<T>[], decisions: Decisions, reconId = 'preview') {
  const corrections = correctionsFor(rows, decisions, reconId);
  const items = applyCorrections(cart, corrections);
  const productsTotal = tripLineTotal({ items });
  const concepts = conceptsTotal(data.concepts);
  const paid = data.total;
  return {
    items, corrections, productsTotal, conceptsTotal: concepts, paid,
    cartTotal: tripLineTotal({ items: cart }),
    unreconciled: paid == null ? null : paid - productsTotal - concepts,
    pending: rows.filter((r) => needsDecision(r) && !decisions[r.id]).length,
  };
}

export function cartSignature(items: ReconItem[]) {
  return JSON.stringify(items.map((i) => [i.id, valuesOf(i)]));
}

/** Lee un registro guardado; un respaldo dañado no rompe el historial. */
export function readReconciliation(raw: unknown): ReconciliationRecord | null {
  const r = obj(raw) as ReconciliationRecord | null;
  if (!r || r.version !== 1 || !Number.isFinite(r.productsTotal) || !Number.isFinite(r.unreconciled)) return null;
  const original = obj(r.original) as ReceiptData | null;
  return {
    ...r,
    corrections: Array.isArray(r.corrections) ? r.corrections.filter((c) => obj(c) && (obj(c.before) || obj(c.after))) : [],
    concepts: Array.isArray(r.concepts) ? r.concepts.filter((c) => obj(c) && Number.isFinite(c.amount)) : [],
    original: original && Array.isArray(original.lines) ? { ...original, lines: original.lines.filter((l) => obj(l)) } : undefined,
  };
}

// ---------- Líneas dudosas del cierre ----------

export type DoubtReason = 'noPrice' | 'review' | 'oddQty' | 'oddPrice';

/** ponytail: umbrales fijos de mercado doméstico; el siguiente paso es compararlos con el historial. */
export function doubtfulLines<T extends ReconItem>(items: T[]): Array<{ item: T; reason: DoubtReason }> {
  const out: Array<{ item: T; reason: DoubtReason }> = [];
  for (const item of items) {
    const p = describeProduct(item);
    const qty = Number(item.qty) || 0;
    const base = baseUnit(p.purchaseUnit);
    const measured = p.bulk && base ? convertFoodQty(qty, p.purchaseUnit, base) || 0 : 0;
    let reason: DoubtReason | null = null;
    if (p.totalPrice == null) reason = 'noPrice';
    else if (item.needsReview || suggestMassCoerce(qty, p.purchaseUnit)) reason = 'review';
    else if (p.bulk ? measured > 25 || measured < 0.01 : qty >= 20) reason = 'oddQty';
    else if (!p.bulk && qty > 1 && p.pricePerPackage != null && p.pricePerPackage < 300) reason = 'oddPrice';
    if (reason) out.push({ item, reason });
  }
  return out;
}
