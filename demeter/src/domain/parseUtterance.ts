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
};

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

type QtyHit = {
  qty: number;
  unit: string;
  packQty?: number;
  packUnit?: string;
  raw: string;
};

function extractSale(text: string): QtyHit {
  const half = text.match(
    /\b(?:(un|una|uno|\d+(?:\.\d+)?)\s+)?(kilos?|kg|libras?|lb)\s+y\s+medi[oa]\b/,
  );
  if (half) {
    const base = half[1] ? wordOrDigit(half[1]) || 1 : 1;
    const unit = half[2].startsWith('libr') || half[2] === 'lb' ? 'lb' : 'kg';
    return { qty: base + 0.5, unit, raw: half[0] };
  }

  const media = text.match(/\bmedi[oa]\s+(libra|lb|kilo|kg|litro|lt)\b/);
  if (media) {
    const u = media[1];
    const unit = u.startsWith('libr') || u === 'lb' ? 'lb' : u.startsWith('litro') || u === 'lt' ? 'lt' : 'kg';
    return { qty: 0.5, unit, raw: media[0] };
  }

  const pack = text.match(
    /\b((?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+(?:\.\d+)?))\s+(cubetas?|bolsas?|paquetes?|botellas?|latas?|unidades|und)\b(?:\s+de)?(?:\s+(\d+(?:\.\d+)?)\s+(huevos?|kilos?|kg|gramos?|g|ml|mililitros?|litros?|lt))?/,
  );
  if (pack) {
    const qty = wordOrDigit(pack[1]) || 1;
    const unit = SALE_UNITS[pack[2]] || 'und';
    const hit: QtyHit = { qty, unit, raw: pack[0] };
    const content =
      pack[3] && pack[4]
        ? { qty: Number(pack[3]), unit: pack[4] }
        : (() => {
            const later = text.slice((pack.index ?? 0) + pack[0].length).match(
              /\b(?:de\s+)?(\d+(?:\.\d+)?)\s+(huevos?|kilos?|kg|gramos?|g|ml|mililitros?|litros?|lt)\b/,
            );
            return later ? { qty: Number(later[1]), unit: later[2] } : null;
          })();
    if (content) {
      hit.packQty = content.qty;
      const pu = content.unit;
      hit.packUnit =
        pu.startsWith('huevo') ? 'und'
        : pu.startsWith('kilo') || pu === 'kg' ? 'kg'
        : pu.startsWith('gramo') || pu === 'g' ? 'g'
        : pu.startsWith('mili') || pu === 'ml' ? 'ml'
        : pu.startsWith('litro') || pu === 'lt' ? 'lt'
        : 'und';
      hit.raw = `${pack[0]} ${content.qty} ${content.unit}`.trim();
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
    /\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+)\s+(?!mil\b|kilos?\b|libras?\b|litros?\b|gramos?\b|pesos\b)([a-záéíóúñ]{3,})\b/,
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
    if (/^\s*(kilos?|kg|libras?|lb|gramos?|g|ml|mililitros?|litros?|lt|huevos?|cubetas?|bolsas?|paquetes?|botellas?)\b/.test(after)) {
      continue;
    }
    out.push({ amount, raw: m[0], index: m.index ?? 0, mil: Boolean(m[2]) });
  }
  return out;
}

function stripName(text: string, qtyRaw: string, moneyRaws: string[]) {
  let t = ` ${text} `;
  if (qtyRaw) t = t.replace(qtyRaw, ' ');
  for (const raw of moneyRaws) t = t.replace(raw, ' ');
  t = t
    .replace(
      /\b(compre|compra|llevo|llevar|anade|agrega|suma|sumale|quiero|voy|lo|me|mejor|cambia|cambiar|reduce|reducir|quita|quitar|borra|borrar|elimina|eliminar|deja|deje|dejame|solamente|solo|eran|era|no|otra|otro|vez|igual|anterior|costo|equivoque|descuento|tiene|marca|de|del|la|el|los|las|un|una|unos|unas|por|en|total|cada|uno|a|y|medio|media|kilo|kilos|libra|libras|ml|dos|tres|cuatro|cinco|seis|cubeta|cubetas|bolsa|bolsas|paquete|paquetes|botella|botellas)\b/g,
      ' ',
    )
    .replace(/\b\d+(?:\.\d+)?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || 'producto';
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
};

export function parseUtterance(input: string) {
  const raw = String(input || '').trim();
  const text = normalize(raw);
  if (!text) return { intent: 'unknown' as const, confidence: 0, raw };

  const intent = intentOf(text);
  if (intent === 'checkout' || intent === 'sync') {
    return { intent, confidence: 0.95, raw };
  }

  const sale = extractSale(text);
  const moneys = extractMoneyMentions(text).filter((m) => {
    if (!sale.raw) return true;
    const start = text.indexOf(sale.raw);
    if (start < 0) return true;
    const end = start + sale.raw.length;
    return m.index < start || m.index >= end;
  });

  const perUnitCue =
    /\b(?:el|la)\s+(kilo|kg|libra|lb|unidad)\b/.test(text) ||
    /\bcada\s+(?:un[oa]|kilo|kg|libra|lb)\b/.test(text);
  const totalCue = /\ben total\b/.test(text) || /\bpor\b/.test(text);
  const discountHit = text.match(/\bdescuento(?:\s+de)?\s+(\d{1,3}(?:\.\d{3})+|\d+)(?:\s*mil)?/);
  const discount = discountHit ? parseMoneyToken(discountHit[1], /\bmil\b/.test(discountHit[0])) : null;

  let amount: number | null = null;
  let unitPrice: number | null = null;
  let needsConfirm = false;
  let confirmReason = '';

  const price = moneys.length ? moneys[moneys.length - 1] : null;
  if (price) {
    const priceUnit = text.match(/\b(?:(?:el|la)|cada)\s+(kilo|kg|libra|lb)\b/);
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

  if (discount && amount != null && amount > discount) amount = amount - discount;
  else if (discount && (amount == null || amount <= discount)) {
    amount = null;
  }

  const name = stripName(
    text,
    sale.raw,
    moneys.map((m) => m.raw),
  );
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
