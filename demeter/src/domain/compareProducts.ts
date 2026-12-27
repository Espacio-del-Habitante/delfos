import {
  baseUnit,
  convertFoodQty,
  foodKey,
  normalizeUnit,
  parseDecimal,
  parseMoney,
  positiveNumber,
} from './food';

export type ContentBasis = 'per_unit' | 'total';

export type ProductExtraction = {
  name: string | null;
  brand: string | null;
  /** Precio total del empaque completo que se vende, en COP. */
  price: number | null;
  content: number | null;
  unit: string | null;
  contentBasis: ContentBasis | null;
  packCount: number | null;
  ambiguousPromotion: boolean;
};

export type CompareDraft = {
  name: string;
  brand: string;
  price: string;
  content: string;
  unit: string;
  contentBasis: ContentBasis | '';
  packCount: string;
  promotionPending: boolean;
};

export type CompareField = 'name' | 'brand' | 'price' | 'content' | 'unit' | 'contentBasis' | 'packCount' | 'promotion';
export type FieldIssue = 'missing' | 'invalid';

/** Equivalencia escrita y verificada por el usuario para un producto concreto. */
export type VerifiedConversion = {
  from: string;
  to: string;
  /** Cantidad de `to` equivalente a 1 `from`. */
  factor: number;
  source: string;
};

export type CompareProduct = {
  id: string;
  name: string;
  brand: string | null;
  price: number;
  content: number;
  unit: string;
  contentBasis: ContentBasis;
  packCount: number;
  conversion?: VerifiedConversion | null;
};

export type NormalizedProduct = CompareProduct & {
  /** Contenido total del empaque en la unidad original. */
  totalContent: number;
  normalizedQty: number;
  normalizedUnit: string;
  unitPrice: number;
};

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function validPack(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 10000;
}

/** Rechaza la respuesta completa si algún campo viola el contrato. null significa dato no visible. */
export function parseProductExtraction(raw: unknown): ProductExtraction | null {
  let v = raw;
  if (typeof raw === 'string') {
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!record(v)) return null;
  const keys = ['name', 'brand', 'price', 'content', 'unit', 'contentBasis', 'packCount', 'ambiguousPromotion'];
  if (keys.some((k) => !Object.prototype.hasOwnProperty.call(v, k))) return null;

  const text = (x: unknown, max: number) =>
    x === null || (typeof x === 'string' && x.trim().length > 0 && x.trim().length <= max);
  if (!text(v.name, 100) || !text(v.brand, 100)) return null;
  if (v.price !== null && (positiveNumber(v.price) == null || Math.round(v.price as number) < 1)) return null;
  if (v.content !== null && positiveNumber(v.content, 1000000) == null) return null;
  const unit = v.unit === null ? null : typeof v.unit === 'string' ? normalizeUnit(v.unit) : null;
  if (v.unit !== null && !unit) return null;
  if (v.contentBasis !== null && v.contentBasis !== 'per_unit' && v.contentBasis !== 'total') return null;
  if (v.packCount !== null && !validPack(v.packCount)) return null;
  if (typeof v.ambiguousPromotion !== 'boolean') return null;

  return {
    name: v.name === null ? null : (v.name as string).trim(),
    brand: v.brand === null ? null : (v.brand as string).trim(),
    price: v.price as number | null,
    content: v.content as number | null,
    unit,
    contentBasis: v.contentBasis as ContentBasis | null,
    packCount: v.packCount as number | null,
    ambiguousPromotion: v.ambiguousPromotion,
  };
}

export function emptyCompareDraft(): CompareDraft {
  return {
    name: '',
    brand: '',
    price: '',
    content: '',
    unit: '',
    contentBasis: 'per_unit',
    packCount: '1',
    promotionPending: false,
  };
}

function inputNumber(n: number | null) {
  return n == null ? '' : String(n).replace('.', ',');
}

export function extractionToDraft(e: ProductExtraction): CompareDraft {
  return {
    name: e.name ?? '',
    brand: e.brand ?? '',
    price: inputNumber(e.price),
    content: inputNumber(e.content),
    unit: e.unit ?? '',
    contentBasis: e.contentBasis ?? '',
    packCount: inputNumber(e.packCount),
    promotionPending: e.ambiguousPromotion,
  };
}

/**
 * Completa solo campos vacíos con otra foto del mismo producto.
 * La presentación se combina únicamente si los datos de ambas fotos coinciden.
 */
export function mergeProductExtraction(current: CompareDraft, e: ProductExtraction): {
  draft: CompareDraft;
  conflict: boolean;
} {
  const next = { ...current };
  const incoming = extractionToDraft(e);
  let conflict = false;
  if (!next.name.trim()) next.name = incoming.name;
  if (!next.brand.trim()) next.brand = incoming.brand;

  if (!next.price.trim()) {
    if (incoming.price) next.price = incoming.price;
    if (e.ambiguousPromotion) next.promotionPending = true;
  } else if (e.ambiguousPromotion) {
    next.promotionPending = true;
  }

  const fields = ['content', 'unit', 'contentBasis', 'packCount'] as const;
  const same = (f: (typeof fields)[number]) => {
    if (f === 'content' || f === 'packCount') {
      return parseDecimal(current[f]) === parseDecimal(incoming[f]);
    }
    return current[f] === incoming[f];
  };
  const presentationConflict = fields.some(
    (f) => current[f].trim() && incoming[f].trim() && !same(f),
  );
  if (presentationConflict) conflict = true;
  else {
    for (const f of fields) {
      if (!current[f].trim() && incoming[f].trim()) {
        (next as Record<string, unknown>)[f] = incoming[f];
      }
    }
  }
  return { draft: next, conflict };
}

export function normalizeCompareProduct(p: CompareProduct): NormalizedProduct | null {
  if (!p || typeof p.name !== 'string' || !p.name.trim() || p.name.trim().length > 100) return null;
  if (p.brand != null && (typeof p.brand !== 'string' || p.brand.trim().length > 100)) return null;
  if (positiveNumber(p.price) == null || Math.round(p.price) < 1) return null;
  if (positiveNumber(p.content, 1000000) == null || !validPack(p.packCount)) return null;
  if (p.contentBasis !== 'per_unit' && p.contentBasis !== 'total') return null;
  const unit = normalizeUnit(p.unit);
  if (!unit) return null;
  const totalContent = p.contentBasis === 'per_unit' ? p.content * p.packCount : p.content;
  const normalizedUnit = baseUnit(unit)!;
  const normalizedQty = convertFoodQty(totalContent, unit, normalizedUnit);
  if (normalizedQty == null || !Number.isFinite(normalizedQty) || normalizedQty <= 0) return null;
  const unitPrice = p.price / normalizedQty;
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  return {
    ...p,
    name: p.name.trim(),
    brand: p.brand?.trim() || null,
    unit,
    totalContent,
    normalizedQty,
    normalizedUnit,
    unitPrice,
  };
}

export function validateCompareDraft(
  id: string,
  d: CompareDraft,
  conversion?: VerifiedConversion | null,
): { product: NormalizedProduct | null; issues: Partial<Record<CompareField, FieldIssue>> } {
  const issues: Partial<Record<CompareField, FieldIssue>> = {};
  const issue = (f: CompareField, value: string) => {
    issues[f] = value.trim() ? 'invalid' : 'missing';
  };
  if (!d.name.trim() || d.name.trim().length > 100) issue('name', d.name);
  if (d.brand.trim().length > 100) issue('brand', d.brand);
  const price = parseMoney(d.price);
  if (positiveNumber(price) == null || Math.round(price!) < 1) issue('price', d.price);
  const content = parseDecimal(d.content);
  if (positiveNumber(content, 1000000) == null) issue('content', d.content);
  const unit = normalizeUnit(d.unit);
  if (!unit) issue('unit', d.unit);
  if (d.contentBasis !== 'per_unit' && d.contentBasis !== 'total') issue('contentBasis', d.contentBasis);
  const packCount = /^\d+$/.test(d.packCount.trim()) ? Number(d.packCount.trim()) : null;
  if (!validPack(packCount)) issue('packCount', d.packCount);
  if (d.promotionPending) issues.promotion = 'missing';
  if (Object.keys(issues).length) return { product: null, issues };

  const product = normalizeCompareProduct({
    id,
    name: d.name,
    brand: d.brand.trim() || null,
    price: price!,
    content: content!,
    unit: unit!,
    contentBasis: d.contentBasis as ContentBasis,
    packCount: packCount!,
    conversion: conversion || null,
  });
  if (!product) issues.content = 'invalid';
  return { product, issues };
}

function quantityIn(p: NormalizedProduct, target: string): number | null {
  const direct = convertFoodQty(p.normalizedQty, p.normalizedUnit, target);
  if (direct != null) return direct;
  const c = p.conversion;
  if (!c || !c.source.trim() || positiveNumber(c.factor) == null) return null;
  const from = baseUnit(c.from);
  const to = baseUnit(c.to);
  if (!from || !to || from !== p.normalizedUnit || to === from) return null;
  const converted = p.normalizedQty * c.factor;
  const result = convertFoodQty(converted, to, target);
  return result != null && Number.isFinite(result) && result > 0 ? result : null;
}

const equal = (a: number, b: number) =>
  Math.abs(a - b) <= Number.EPSILON * 16 * Math.max(1, Math.abs(a), Math.abs(b));

export type ComparisonRow = NormalizedProduct & {
  comparedQty: number;
  comparedPrice: number;
};

export type ComparisonDifference = {
  bestId: string;
  otherId: string;
  /** Porcentaje que ahorra el mejor precio unitario respecto al otro producto. */
  savingsPct: number;
  /** Positivo: el mejor producto exige pagar más de inmediato. */
  priceDifference: number;
  /** Positivo: el mejor producto contiene más. */
  contentDifference: number;
};

export type ComparisonResult =
  | { status: 'insufficient' }
  | { status: 'invalid'; ids: string[] }
  | { status: 'incompatible'; units: string[] }
  | {
      status: 'ok';
      unit: string;
      rows: ComparisonRow[];
      bestIds: string[];
      lowestTotalIds: string[];
      differences: ComparisonDifference[];
      differentProducts: boolean;
      usesVerifiedConversion: boolean;
    };

export function compareProducts(products: CompareProduct[]): ComparisonResult {
  const normalized: NormalizedProduct[] = [];
  const invalid: string[] = [];
  for (const p of products) {
    const n = normalizeCompareProduct(p);
    if (n) normalized.push(n);
    else invalid.push(p.id);
  }
  if (invalid.length) return { status: 'invalid', ids: invalid };
  if (normalized.length < 2) return { status: 'insufficient' };

  const units = [...new Set(normalized.map((p) => p.normalizedUnit))];
  let target: string | null = units.length === 1 ? units[0] : null;
  if (!target) {
    const candidates = [
      ...units,
      ...normalized.flatMap((p) => {
        const to = p.conversion ? baseUnit(p.conversion.to) : null;
        return to ? [to] : [];
      }),
    ];
    target = candidates.find((t) => normalized.every((p) => quantityIn(p, t) != null)) ?? null;
  }
  if (!target) return { status: 'incompatible', units };

  const unit = target;
  const rows: ComparisonRow[] = normalized.map((p) => {
    const comparedQty = quantityIn(p, unit)!;
    return { ...p, comparedQty, comparedPrice: p.price / comparedQty };
  });
  if (rows.some((r) => !Number.isFinite(r.comparedPrice) || r.comparedPrice <= 0)) {
    return { status: 'invalid', ids: rows.filter((r) => !Number.isFinite(r.comparedPrice) || r.comparedPrice <= 0).map((r) => r.id) };
  }
  const minUnit = Math.min(...rows.map((r) => r.comparedPrice));
  const minTotal = Math.min(...rows.map((r) => r.price));
  const bestIds = rows.filter((r) => equal(r.comparedPrice, minUnit)).map((r) => r.id);
  const lowestTotalIds = rows.filter((r) => equal(r.price, minTotal)).map((r) => r.id);
  const best = rows.find((r) => r.id === bestIds[0])!;
  const differences = rows
    .filter((r) => r.id !== best.id)
    .map((r) => ({
      bestId: best.id,
      otherId: r.id,
      savingsPct: ((r.comparedPrice - best.comparedPrice) / r.comparedPrice) * 100,
      priceDifference: best.price - r.price,
      contentDifference: best.comparedQty - r.comparedQty,
    }));

  return {
    status: 'ok',
    unit,
    rows,
    bestIds,
    lowestTotalIds,
    differences,
    differentProducts: new Set(rows.map((r) => foodKey(r.name))).size > 1,
    usesVerifiedConversion: rows.some((r) => r.normalizedUnit !== unit),
  };
}
