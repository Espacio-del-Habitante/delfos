/**
 * Parser local de frases de mercado (es-CO). Cero tokens LLM.
 * amount = total de línea. Si el precio es ambiguo, needsConfirm.
 */

import { categorizeProduct } from './categories';
import { convertQty } from './units';
import { lineSubtotal, roundCop } from './money';

const WORD_NUM: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiun: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
  doscientas: 200,
  trescientas: 300,
  cuatrocientas: 400,
  quinientas: 500,
  seiscientas: 600,
  setecientas: 700,
  ochocientas: 800,
  novecientas: 900,
};

/** Pasa números en palabras a dígitos. No toca “cada una” ni “medio”. */
function expandSpokenNumbers(text: string) {
  const tokens = text.split(' ');
  const out: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    if (tokens[i] === 'cada' && (tokens[i + 1] === 'una' || tokens[i + 1] === 'uno' || tokens[i + 1] === 'un')) {
      out.push(tokens[i], tokens[i + 1]);
      i += 2;
      continue;
    }
    if (tokens[i] === 'mil' && i > 0 && /^\d+(?:\.\d+)?$/.test(tokens[i - 1])) {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    const read = readSpokenNumber(tokens, i);
    if (!read) {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    out.push(String(read.value));
    i = read.next;
  }
  return out.join(' ');
}

function readSpokenNumber(tokens: string[], start: number) {
  let i = start;
  let total = 0;
  let seen = false;
  let scaleLimit = Infinity;

  while (i < tokens.length) {
    let part = 0;
    let count = 0;
    let previous = Infinity;
    while (i < tokens.length && WORD_NUM[tokens[i]] != null) {
      const n = WORD_NUM[tokens[i]];
      // Solo combina componentes descendentes: "doscientos cincuenta".
      if (count > 0 && !(previous >= 100 && part % 100 === 0 && n < 100)) break;
      part += n;
      previous = n;
      count += 1;
      i += 1;
      const next = WORD_NUM[tokens[i + 1]];
      if (tokens[i] === 'y' && next != null && next < 10 && n >= 20 && n % 10 === 0) {
        part += next;
        previous = next;
        i += 2;
      }
    }

    if ((tokens[i] === 'millon' || tokens[i] === 'millones') && count > 0 && scaleLimit > 1000000) {
      total += part * 1000000;
      scaleLimit = 1000000;
      seen = true;
      i += 1;
      continue;
    }
    if (tokens[i] === 'mil' && scaleLimit > 1000) {
      total += (part || 1) * 1000;
      scaleLimit = 1000;
      seen = true;
      i += 1;
      if (tokens[i] === 'y' && WORD_NUM[tokens[i + 1]] != null) i += 1;
      continue;
    }
    if (count > 0) {
      total += part;
      seen = true;
    }
    break;
  }
  return seen ? { value: total, next: i } : null;
}

const SALE_UNITS: Record<string, string> = {
  cubeta: 'cubeta',
  cubetas: 'cubeta',
  bolsa: 'bolsa',
  bolsas: 'bolsa',
  paquete: 'paq',
  paquetes: 'paq',
  botella: 'botella',
  botellas: 'botella',
  lata: 'lata',
  latas: 'lata',
  unidad: 'und',
  unidades: 'und',
  und: 'und',
};

function normalize(text: string) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/,/g, ' ')
    .replace(/\$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMoneyToken(raw: string, milSuffix: boolean) {
  const compact = String(raw).replace(/\s/g, '');
  let n: number;
  if (/^\d{1,3}(?:[.\s]\d{3})+$/.test(String(raw).trim()) || /^\d{1,3}(?:\.\d{3})+$/.test(compact)) {
    n = Number(String(raw).replace(/[.\s]/g, ''));
  }
  else n = Number(compact);
  if (!Number.isFinite(n)) return null;
  if (milSuffix) n *= 1000;
  return roundCop(n);
}

function wordOrDigit(token: string) {
  if (WORD_NUM[token] != null) return WORD_NUM[token];
  const n = Number(token);
  return Number.isFinite(n) ? n : null;
}

type Span = [number, number];

type QtyHit = {
  qty: number;
  unit: string;
  packQty?: number;
  packUnit?: string;
  raw: string;
  spans?: Span[];
};

const CONTENT_UNIT = 'huevos?|kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt|unidades|und';

function contentUnit(u: string) {
  if (u.startsWith('kilo') || u === 'kg') return 'kg';
  if (u.startsWith('gramo') || u === 'g') return 'g';
  if (u.startsWith('libr') || u === 'lb') return 'lb';
  if (u.startsWith('mili') || u === 'ml') return 'ml';
  if (u.startsWith('litro') || u === 'lt') return 'lt';
  return 'und';
}

function spanOf(m: RegExpMatchArray, offset = 0): Span {
  const start = (m.index ?? 0) + offset;
  return [start, start + m[0].length];
}

function saleSpans(text: string, sale: QtyHit): Span[] {
  if (sale.spans) return sale.spans;
  if (!sale.raw) return [];
  const start = text.indexOf(sale.raw);
  return start < 0 ? [] : [[start, start + sale.raw.length]];
}

function extractSale(text: string): QtyHit {
  const half = text.match(
    /\b(?:(un|una|uno|\d+(?:\.\d+)?)\s+)?(kilos?|kg|libras?|lb|litros?|lt)\s+y\s+medi[oa]\b/,
  );
  if (half) {
    const base = half[1] ? wordOrDigit(half[1]) || 1 : 1;
    return { qty: base + 0.5, unit: contentUnit(half[2]), raw: half[0] };
  }

  const media = text.match(/\bmedi[oa]\s+(libra|lb|kilo|kg|litro|lt)\b/);
  if (media) {
    return { qty: 0.5, unit: contentUnit(media[1]), raw: media[0] };
  }

  const countPattern = String.raw`(?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+(?:\.\d+)?)`;
  const packRe = new RegExp(
    String.raw`\b(${countPattern})\s+(cubetas?|bolsas?|paquetes?|botellas?|latas?|unidades|und)\b(?:\s+(?:de|x)(?=\s|\d))?(?:\s*(\d+(?:\.\d+)?)\s*(${CONTENT_UNIT})\b)?`,
    'g',
  );
  const packs = [...text.matchAll(packRe)];
  // Una presentación explícita tiene prioridad sobre un conteo genérico.
  let pack: RegExpMatchArray | undefined = packs.find((m) => SALE_UNITS[m[2]] !== 'und') || packs[0];

  if (!pack) {
    const bare = text.match(/\b(cubeta|bolsa|paquete|botella|lata)\s+de\b/);
    if (bare && !/\b(?:cada|por|el|la)\s+$/.test(text.slice(0, bare.index ?? 0))) {
      const start = bare.index ?? 0;
      const direct = text.slice(start + bare[0].length).match(new RegExp(String.raw`^\s*(\d+(?:\.\d+)?)\s*(${CONTENT_UNIT})\b`));
      const raw = bare[0] + (direct ? direct[0] : '');
      pack = Object.assign([raw, '1', bare[1], direct?.[1] || '', direct?.[2] || ''], { index: start }) as unknown as RegExpMatchArray;
    }
  }

  const multiple = text.match(
    new RegExp(String.raw`\b(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt)\b`),
  );
  if (!pack && multiple && Number(multiple[1]) > 0) {
    return {
      qty: Number(multiple[1]),
      unit: 'paq',
      packQty: Number(multiple[2]),
      packUnit: contentUnit(multiple[3]),
      raw: multiple[0],
      spans: [spanOf(multiple)],
    };
  }

  const xCount = text.match(/(?:^|\s)x\s*(\d+)\b(?!\s*(?:kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt|mil|pesos)\b)/);

  if (pack) {
    const qty = wordOrDigit(pack[1]) || 1;
    const unit = SALE_UNITS[pack[2]] || 'und';
    const hit: QtyHit = { qty, unit, raw: pack[0], spans: [spanOf(pack)] };
    let content: { qty: number; unit: string } | null =
      pack[3] && pack[4] ? { qty: Number(pack[3]), unit: pack[4] } : null;

    if (!content) {
      const [start, end] = spanOf(pack);
      const later = text.slice(end).match(
        new RegExp(String.raw`\b(?:de\s+)?(\d+(?:\.\d+)?)\s*(${CONTENT_UNIT})\b`),
      );
      const earlier = text.slice(0, start).match(
        new RegExp(String.raw`\b(\d+(?:\.\d+)?)\s*(kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt)\b`),
      );
      // Evita tomar como contenido un número que ya pertenece a otro conteo.
      const found = later || earlier;
      if (found && !(later && later[2].match(/^(unidades|und)$/) && !/^de\s/.test(later[0]))) {
        content = { qty: Number(found[1]), unit: found[2] };
        hit.spans!.push(spanOf(found, later ? end : 0));
      } else if (earlier) {
        content = { qty: Number(earlier[1]), unit: earlier[2] };
        hit.spans!.push(spanOf(earlier));
      }
    }
    if (!content && xCount) {
      content = { qty: Number(xCount[1]), unit: 'und' };
      hit.spans!.push(spanOf(xCount));
    }
    if (content) {
      hit.packQty = content.qty;
      hit.packUnit = contentUnit(content.unit);
    }
    return hit;
  }

  const measured = text.match(
    /\b((?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+(?:\.\d+)?))\s*(libras?|lb|kilos?|kg|gramos?|g|mililitros?|ml|litros?|lt)\b/,
  );
  if (measured) {
    const qty = wordOrDigit(measured[1]) || 1;
    let unit = measured[2];
    if (unit.startsWith('libra') || unit === 'lb') unit = 'lb';
    else if (unit.startsWith('kilo') || unit === 'kg') unit = 'kg';
    else if (unit.startsWith('gramo') || unit === 'g') unit = 'g';
    else if (unit.startsWith('mililitro') || unit === 'ml') unit = 'ml';
    else unit = 'lt';
    return { qty, unit, raw: measured[0] };
  }

  const bareUnit = text.match(/\b(libra|lb|kilo|kg|litro|lt)\s+de\b/);
  if (bareUnit) {
    const u = bareUnit[1];
    const unit = u.startsWith('libr') || u === 'lb' ? 'lb' : u.startsWith('litro') || u === 'lt' ? 'lt' : 'kg';
    return { qty: 1, unit, raw: bareUnit[1] };
  }

  const bareCount = text.match(
    /\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+)\s+(?!mil\b|kilos?\b|libras?\b|litros?\b|gramos?\b|pesos\b|por\b)([a-záéíóúñ]{3,})\b/,
  );
  const bareQty = bareCount ? wordOrDigit(bareCount[1]) : null;
  if (bareCount && bareQty != null && bareQty > 0 && bareQty <= 48 && !WORD_NUM[bareCount[2]]) {
    return { qty: bareQty, unit: 'und', raw: bareCount[1] };
  }

  const nameThenQty = text.match(
    /\b([a-záéíóúñ]{3,})\s+(\d{1,2})\s+(?:\d{4,}|\d{1,3}(?:\.\d{3})+|\d+\s*mil)\b/,
  );
  if (nameThenQty && !WORD_NUM[nameThenQty[1]]) {
    return { qty: Number(nameThenQty[2]) || 1, unit: 'und', raw: nameThenQty[2] };
  }

  const count = text.match(
    /\b(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+)\s+(yogures?|leches?|huevos?)\b/,
  );
  if (count) {
    return { qty: wordOrDigit(count[1]) || 1, unit: 'und', raw: count[1] };
  }

  return { qty: 1, unit: 'und', raw: '' };
}

function extractMoneyMentions(text: string) {
  const re = /(\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+(?!\d)|\d+(?:\.\d+)?)(?:\s*(mil|k)\b)?(?:\s*(?:pesos|cop))?/gi;
  const out: Array<{ amount: number; raw: string; index: number; mil: boolean }> = [];
  for (const m of text.matchAll(re)) {
    const amount = parseMoneyToken(m[1], Boolean(m[2]));
    if (amount == null) continue;
    const after = text.slice((m.index ?? 0) + m[0].length);
    const before = text.slice(0, m.index ?? 0);
    if (/\bx\s*$/.test(before)) continue;
    if (/^\s*por\s+\d/.test(after)) continue;
    if (/^\s*(kilos?|kg|libras?|lb|gramos?|g|ml|mililitros?|litros?|lt|huevos?|cubetas?|bolsas?|paquetes?|botellas?)\b/.test(after)) {
      continue;
    }
    out.push({ amount, raw: m[0], index: m.index ?? 0, mil: Boolean(m[2]) });
  }
  return out;
}

function stripName(text: string, sale: QtyHit, moneys: Array<{ raw: string; index: number }>) {
  const chars = text.split('');
  const spans = [...saleSpans(text, sale), ...moneys.map((m): Span => [m.index, m.index + m.raw.length])];
  for (const [start, end] of spans) {
    for (let i = start; i < end; i++) chars[i] = ' ';
  }
  let t = ` ${chars.join('')} `;
  // En "dos cubetas de treinta huevos", huevos también es el nombre del producto.
  const egg = sale.packUnit === 'und' ? text.match(/\bhuevos?\b/) : null;
  if (egg && !/[a-z]{3,}/.test(t.replace(/\b(de|por|en|total|cada|una|uno|un)\b/g, ' '))) {
    const start = egg.index!;
    t = t.slice(0, start + 1) + egg[0] + t.slice(start + 1 + egg[0].length);
  }
  t = t
    .replace(/\/\s*(kg|kilo|lb|libra)\b/g, ' ')
    .replace(
      /\b(compre|compra|llevo|llevar|anade|agrega|suma|sumale|quiero|voy|lo|me|mejor|cambia|cambiar|reduce|reducir|quita|quitar|borra|borrar|elimina|eliminar|deja|deje|dejame|solamente|solo|eran|era|no|otra|otro|vez|igual|anterior|costo|equivoque|descuento|tiene|marca|de|del|la|el|los|las|un|una|unos|unas|por|en|total|cada|uno|a|y|medio|media|kilo|kilos|libra|libras|ml|kg|g|dos|tres|cuatro|cinco|seis|cubeta|cubetas|bolsa|bolsas|paquete|paquetes|botella|botellas)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return t.replace(/\s+/g, ' ').trim() || 'producto';
}

function intentOf(text: string) {
  if (/\b(listo|ya pague|ya pague|voy a pagar|a pagar|checkout|termine|finalizar|cerrar mercado)\b/.test(text)) {
    return 'checkout' as const;
  }
  if (/\b(sincroniza|sincronizar|manda a delfos|enviar a delfos)\b/.test(text)) {
    return 'sync' as const;
  }
  if (/\b(otra vez|agrega otra|suma otra|otra leche|otra igual)\b/.test(text)) {
    return 'repeat' as const;
  }
  if (
    /\b(mejor|cambia|cambiar|en vez|en lugar|actualiza|actualizar|reduce|reducir|deja|deje|dejame|eran|solamente|solo|costo|me equivoque|descuento)\b/.test(
      text,
    )
  ) {
    return 'update' as const;
  }
  if (/\b(quita|quitar|borra|borrar|elimina|eliminar|no llev[eo]|no lo voy a llevar)\b/.test(text)) {
    return 'remove' as const;
  }
  return 'add' as const;
}

export type ParsedItem = {
  name: string;
  qty: number;
  unit: string;
  amount: number | null;
  category: string;
  qtyExplicit?: boolean;
  amountExplicit?: boolean;
  unitPrice?: number | null;
  packQty?: number;
  packUnit?: string;
  needsConfirm?: boolean;
  confirmReason?: string;
  discount?: number;
  discountPercent?: number;
};

/** Descuento pendiente de aplicar cuando el usuario confirma un precio ambiguo. */
export function applyPendingDiscount(
  amount: number | null,
  item: { needsConfirm?: boolean; discount?: number; discountPercent?: number },
): number | null {
  if (amount == null || !item.needsConfirm) return amount;
  const discount = item.discountPercent != null ? roundCop(amount * item.discountPercent / 100) : item.discount || 0;
  return amount > discount ? amount - discount : null;
}

export function parseUtterance(input: string) {
  const raw = String(input || '').trim();
  // Colombia: el punto separa miles y la coma separa decimales.
  const prepared = raw
    .replace(/[.!;]+$/g, '')
    .replace(/(?<![\d.,])([1-9]\d{0,2}(?:\.\d{3})+),(\d{1,2})(?!\d)/g,
      (_m, whole: string, decimals: string) => `${whole.replace(/\./g, '')},${decimals}`)
    .replace(/(?<![\d.,])([1-9]\d{0,2}(?:\.\d{3})+)(?=\s*(?:gramos?|gr|g|mililitros?|ml)\b)/gi,
      (m: string) => m.replace(/\./g, ''))
    .replace(/(?<![\d.,])([1-9]\d{0,2}(?:\.\d{3}){2,})(?![\d])/g,
      (m: string) => m.replace(/\./g, ''));
  let text = expandSpokenNumbers(normalize(prepared).replace(/\bpor\s*ciento\b/g, '%')).replace(
    /\b(\d+)\s*mil\s+([1-9]\d{1,2})\b(?![.\d])(?!\s*(?:kilos?|kg|libras?|lb|gramos?|g|ml|mililitros?|litros?|lt|huevos?|cubetas?|bolsas?|paquetes?|botellas?|latas?|unidades|und|mil)\b)/g,
    (_match, thousands: string, rest: string) => String(Number(thousands) * 1000 + Number(rest)),
  );
  if (!text) return { intent: 'unknown' as const, confidence: 0, raw };
  if (/(^|\s)-\s*\d/.test(raw) || /\bcantidad\s+negativa\b/.test(text)) {
    return { intent: 'invalid' as const, confidence: 1, raw, reason: 'Esa cantidad no cuadra. No cambié el carrito.' };
  }

  let intent = intentOf(text);
  if (intent === 'checkout' || intent === 'sync') {
    return { intent, confidence: 0.95, raw };
  }

  text = text
    .replace(/\b(cero|0|\d+)\s+(?:coma|punto)\s+(\d+)\b/g,
      (_m, whole: string, decimals: string) => `${whole === 'cero' ? '0' : whole}.${decimals}`)
    .replace(/(\d)\s*(?:kilogramos?|kgs)\b/g, '$1 kg')
    .replace(/(\d)\s*grs?\b/g, '$1 g')
    .replace(/(\d)\s*(?:lts|l)\b/g, '$1 lt')
    .replace(/(\d)\s*unidad\b/g, '$1 und')
    .replace(/(\d)\s*(?:cajas?|frascos?|empaques?)\b/g, '$1 paquetes')
    .replace(/\s+/g, ' ')
    .trim();

  let discount: number | null = null;
  let discountPercent: number | undefined;
  const discountPatterns = [
    /(?:\b(?:con|tiene)\s+)?(?:\b1\s+)?\bdescuento(?:\s+(?:de|del))?\s+(\d+(?:\.\d+)*)(?:\s*(mil|k)\b)?(?:\s*(%|por\s*ciento)|\s*(?:pesos|cop)\b)?/,
    /(?:\b(?:con|menos)\s+)?(\d+(?:\.\d+)*)(?:\s*(mil|k)\b)?\s*(%|por\s*ciento|pesos|cop)?\s+(?:de\s+)?descuento\b/,
  ];
  for (const pattern of discountPatterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const percentage = m[3] === '%' || /^por/.test(m[3] || '');
    if (percentage) {
      discountPercent = Number(m[1]);
      if (!(discountPercent > 0 && discountPercent < 100)) {
        return { intent: 'invalid' as const, confidence: 1, raw, reason: 'Ese descuento no cuadra. No cambié el carrito.' };
      }
    } else {
      discount = parseMoneyToken(m[1], Boolean(m[2]));
    }
    text = (text.slice(0, m.index) + ' ' + text.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim();
    break;
  }
  if (discount == null && discountPercent == null) {
    text = text.replace(/\bcon\s+(?:1\s+)?descuento\b/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const sale = extractSale(text);
  // "huevos x30": la presentación se guarda aparte del nombre.
  if (!sale.packQty) {
    const x = text.match(/(?:^|\s)x\s*(\d+)\b(?!\s*(?:kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt|mil|pesos)\b)/);
    if (x && Number(x[1]) > 0 && !['kg', 'g', 'lb', 'lt', 'ml'].includes(sale.unit)) {
      sale.packQty = Number(x[1]);
      sale.packUnit = 'und';
      sale.spans = [...saleSpans(text, sale), spanOf(x)];
    }
  }
  const spans = saleSpans(text, sale);
  const moneys = extractMoneyMentions(text).filter((m) =>
    !spans.some(([start, end]) => m.index < end && m.index + m.raw.length > start),
  );

  const hasDiscount = discount != null || discountPercent != null;
  if (intent === 'update' && hasDiscount && moneys.length > 0) {
    // Una compra nueva con precio y descuento se registra como producto nuevo.
    intent = intentOf(text.replace(/\bdescuento\b/g, ' '));
  }

  // "2 paquetes de 500 g cada uno" describe el contenido, no el precio.
  let priceText = text;
  if (sale.packQty) {
    priceText = text.replace(
      /(\d+(?:\.\d+)?\s*(?:huevos?|kilos?|kg|gramos?|g|libras?|lb|ml|mililitros?|litros?|lt|unidades|und))\s+cada\s+(?:1|un[oa]?)\b/g,
      '$1',
    );
  }

  const perUnitCue =
    /\b(?:el|la)\s+(kilo|kg|libra|lb|unidad)\b/.test(text) ||
    /\bcada\s+(?:un[oa]|kilo|kg|libra|lb|paquete|bolsa|botella|lata|cubeta)\b/.test(priceText) ||
    /\/\s*(kg|kilo|lb|libra)\b/.test(text) ||
    /\bpor\s+(kg|kilo|lb|libra)\b/.test(text);
  const totalCue = /\ben total\b/.test(text) || /\bpor\b/.test(text);

  let amount: number | null = null;
  let unitPrice: number | null = null;
  let needsConfirm = false;
  let confirmReason = '';

  const price = moneys.length ? moneys[moneys.length - 1] : null;
  if (price) {
    const priceUnit = text.match(/\b(?:(?:el|la)|cada|por)\s+(kilo|kg|libra|lb)\b/) || text.match(/\/\s*(kg|kilo|lb|libra)\b/);
    const discrete = ['und', 'paq', 'bolsa', 'cubeta', 'botella', 'lata'].includes(sale.unit);
    if (!price.mil && price.amount > 0 && price.amount < 100) {
      needsConfirm = true;
      confirmReason =
        sale.qty > 1
          ? `¿${price.amount} mil en total o ${price.amount} mil cada uno?`
          : `¿Eran ${price.amount} mil? No guardo montos tan bajos sin confirmar.`;
      amount = price.amount;
    } else if (perUnitCue && priceUnit) {
      const asUnit = priceUnit[1].startsWith('libr') || priceUnit[1] === 'lb' ? 'lb' : 'kg';
      const inPriceUnit = convertQty(sale.qty, sale.unit, asUnit);
      unitPrice = price.amount;
      if (inPriceUnit != null) amount = lineSubtotal(inPriceUnit, price.amount);
      else {
        needsConfirm = true;
        confirmReason = 'No pude pasar esa cantidad a la unidad del precio.';
      }
    } else if (perUnitCue) {
      unitPrice = price.amount;
      amount = lineSubtotal(sale.qty, price.amount);
    } else if (totalCue && sale.qty > 1 && !/\ben total\b/.test(text) && !price.mil && price.amount < 1000) {
      needsConfirm = true;
      confirmReason = `¿${price.amount} es el total o el precio de cada uno?`;
      amount = price.amount;
    } else if (/\ben total\b/.test(text) || (totalCue && !perUnitCue)) {
      amount = price.amount;
      if (sale.qty > 0) unitPrice = roundCop(price.amount / sale.qty);
      if (
        !/\ben total\b/.test(text) &&
        /\bpor\b/.test(text) &&
        (sale.qty > 1 || ['kg', 'lb', 'g', 'ml', 'lt'].includes(sale.unit))
      ) {
        needsConfirm = true;
        confirmReason = priceAsk(sale.unit, price.amount);
      }
    } else if (discrete && sale.qty > 1 && !perUnitCue && !totalCue) {
      needsConfirm = true;
      confirmReason = priceAsk(sale.unit, price.amount);
      amount = price.amount;
    } else {
      amount = price.amount;
      if (sale.qty > 0) unitPrice = sale.qty === 1 ? price.amount : roundCop(price.amount / sale.qty);
    }
  }

  if (amount != null && amount <= 0) {
    return { intent: 'invalid' as const, confidence: 1, raw, reason: 'Ese precio no cuadra. No cambié el carrito.' };
  }

  // Si el precio es ambiguo, el descuento se aplica al confirmar.
  if (!(needsConfirm && hasDiscount)) {
    if (discountPercent != null && amount != null) discount = roundCop(amount * discountPercent / 100);
    if (discount && amount != null && amount > discount) {
      amount = amount - discount;
      if (sale.qty > 0) unitPrice = roundCop(amount / sale.qty);
    } else if (discount && (amount == null || amount <= discount)) {
      if (amount != null) {
        return { intent: 'invalid' as const, confidence: 1, raw, reason: 'El descuento debe ser menor que el precio. No cambié el carrito.' };
      }
      amount = null;
    }
  }

  let name = stripName(text, sale, moneys);
  if (sale.raw) name = name.replace(new RegExp(`^${String(sale.qty).replace('.', '[.,]')}\\b`), '').trim() || name;
  const category = categorizeProduct(name);
  const item: ParsedItem = {
    name,
    qty: sale.qty,
    unit: sale.unit,
    amount,
    category,
    qtyExplicit: Boolean(sale.raw),
    amountExplicit: amount != null,
    unitPrice,
    packQty: sale.packQty,
    packUnit: sale.packUnit,
    needsConfirm,
    confirmReason: confirmReason || undefined,
    discount: discount ?? undefined,
    ...(discountPercent != null && (needsConfirm || amount == null) ? { discountPercent } : {}),
  };

  if ((intent === 'remove' || intent === 'update' || intent === 'repeat') && item.name === 'producto') {
    const noun = text.match(/\b(huevos?|pollo|arroz|leche|leches|queso|carne|cafe|papa)\b/);
    if (noun) item.name = noun[1];
    item.category = categorizeProduct(item.name);
  }
  if (intent === 'remove' || intent === 'update' || intent === 'repeat') {
    return { intent, item, confidence: item.name !== 'producto' ? 0.85 : 0.45, raw };
  }

  let confidence = 0.35;
  if (needsConfirm) confidence = 0.7;
  else if (name !== 'producto' && amount != null) confidence = 0.9;
  else if (name !== 'producto') confidence = 0.78;
  else if (amount != null) confidence = 0.55;
  return { intent: 'add' as const, item, confidence, raw };
}

function formatLoose(n: number) {
  return `$${n.toLocaleString('es-CO')}`;
}

function priceAsk(unit: string, amount: number) {
  if (unit === 'kg' || unit === 'g') return `¿${formatLoose(amount)} es el total o el precio por kilo?`;
  if (unit === 'lb') return `¿${formatLoose(amount)} es el total o el precio por libra?`;
  if (unit === 'lt' || unit === 'ml') return `¿${formatLoose(amount)} es el total o el precio por litro?`;
  return `¿${formatLoose(amount)} es el total o el precio de cada uno?`;
}

export function findItemMatches<T extends { id: string; name: string }>(items: T[], name: string, limit = 3) {
  const needle = normalize(name)
    .split(' ')
    .filter((w) => w.length > 2);
  if (!needle.length) return [] as T[];
  const scored = items.map((it) => {
    const hay = normalize(it.name);
    let score = 0;
    for (const w of needle) if (hay.includes(w)) score += 1;
    if (hay === normalize(name)) score += 3;
    return { item: it, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.item);
}
