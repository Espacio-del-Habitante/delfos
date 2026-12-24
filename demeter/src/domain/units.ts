export const UNITS = [
  { id: 'lb', label: 'libra (lb)' },
  { id: 'kg', label: 'kilo (kg)' },
  { id: 'g', label: 'gramo (g)' },
  { id: 'ml', label: 'mililitro (ml)' },
  { id: 'lt', label: 'litro (lt)' },
  { id: 'und', label: 'unidad' },
  { id: 'paq', label: 'paquete' },
  { id: 'lata', label: 'lata' },
  { id: 'bolsa', label: 'bolsa' },
  { id: 'cubeta', label: 'cubeta' },
  { id: 'botella', label: 'botella' },
] as const;

export type UnitId = (typeof UNITS)[number]['id'];

const TO_KG: Record<string, number> = { kg: 1, lb: 0.453592, g: 0.001, gr: 0.001 };
const TO_LT: Record<string, number> = { lt: 1, l: 1, ml: 0.001 };

/** Convierte cantidad entre unidades de masa o volumen. null si no aplica. */
export function convertQty(qty: number, from: string, to: string) {
  const q = Number(qty);
  if (!Number.isFinite(q)) return null;
  const a = from === 'gr' ? 'g' : from === 'l' ? 'lt' : from;
  const b = to === 'gr' ? 'g' : to === 'l' ? 'lt' : to;
  if (a === b) return q;
  if (a in TO_KG && b in TO_KG) {
    const kg = q * TO_KG[a];
    return Math.round((kg / TO_KG[b]) * 1000) / 1000;
  }
  if (a in TO_LT && b in TO_LT) {
    const lt = q * TO_LT[a];
    return Math.round((lt / TO_LT[b]) * 1000) / 1000;
  }
  return null;
}

/** Total de línea si el precio dicho es por kg, lb, lt o pieza. */
export function lineFromSpokenUnitPrice(qty: number, unit: string, unitPrice: number) {
  const q = Number(qty);
  const p = Number(unitPrice);
  if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p <= 0) return 0;
  if (unit === 'g' || unit === 'gr') {
    const kg = convertQty(q, 'g', 'kg');
    return kg == null ? 0 : Math.round(kg * p);
  }
  if (unit === 'ml') {
    const lt = convertQty(q, 'ml', 'lt');
    return lt == null ? 0 : Math.round(lt * p);
  }
  return Math.round(q * p);
}

/** Precio por unidad (ej. COP/lb o COP/lt) a partir de total + qty + unidad. */
export function unitPriceAs(total: number, qty: number, unit: string, asUnit: string) {
  const t = Number(total);
  const q = Number(qty);
  if (!Number.isFinite(t) || !Number.isFinite(q) || t <= 0 || q <= 0) return null;
  const converted = convertQty(q, unit, asUnit);
  if (converted == null || converted <= 0) {
    // und/paq/etc: precio por pieza
    if (unit === asUnit) return Math.round(t / q);
    return null;
  }
  return Math.round(t / converted);
}

/**
 * ponytail: báscula POS manda 1.530; si pegaron 1530 en kg/lb, era el decimal.
 * Techo doméstico ≥100 kg/lb por línea. UI debe confirmar antes de aplicar.
 */
export function coerceMassQty(qty: number, unit: string) {
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) return q;
  const u = unit === 'gr' ? 'g' : unit;
  if ((u === 'kg' || u === 'lb') && q >= 100) {
    return Math.round((q / 1000) * 1000) / 1000;
  }
  return Math.round(q * 1000) / 1000;
}

/** Si qty en kg/lb se ve como “gramos sin punto”, propone corrección. */
export function suggestMassCoerce(
  qty: number,
  unit: string,
): { from: number; to: number } | null {
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) return null;
  const u = unit === 'gr' ? 'g' : unit;
  if ((u !== 'kg' && u !== 'lb') || q < 100) return null;
  const to = coerceMassQty(q, u);
  if (to === q) return null;
  return { from: q, to };
}

/** Detecta empaque en títulos tipo "Arroz 5000g" / "5 kg" / "750 ml" / "*1800ml" / "*KILO". */
export function inferPackFromText(text: string): { qty: number; unit: string } | null {
  const t = String(text || '');
  // Factura Mercamio: ...*5000ml / ...*833g*2und / ACEITE ...5000ml (sin espacio)
  const m = t.match(
    /(?:x\s*|\*)?(\d+(?:[.,]\d+)?)\s*(kg|kilos?|g|gr|gramos?|lb|libras?|ml|mililitros?|lt|l|litros?)\b/i,
  );
  if (m) {
    const qty = Number(String(m[1]).replace(',', '.'));
    if (Number.isFinite(qty) && qty > 0) {
      let unit = m[2].toLowerCase();
      if (unit.startsWith('kilo') || unit === 'kg') unit = 'kg';
      else if (unit.startsWith('libra') || unit === 'lb') unit = 'lb';
      else if (unit.startsWith('mililitro') || unit === 'ml') unit = 'ml';
      else if (unit.startsWith('litro') || unit === 'lt' || unit === 'l') unit = 'lt';
      else unit = 'g';
      return { qty, unit };
    }
  }
  // Carne a granel: C/CERDO LOMO*KILO → 1 kg de referencia de precio
  if (/\*?kilo\b/i.test(t)) return { qty: 1, unit: 'kg' };
  return null;
}
