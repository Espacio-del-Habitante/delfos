/**
 * Punto único para registrar productos en lenguaje natural.
 * Interpreta localmente, pide confirmación cuando hace falta y guarda borradores.
 */
import { buildProductEntryPrompt } from '../domain/aiPrompts';
import { revisedLine } from '../domain/cartLine';
import { categorizeProduct } from '../domain/categories';
import { findItemByRef, findItemMatches, parseUtterance } from '../domain/parseUtterance';
import {
  comparableHistory, confirmedPrice, followUpAmbiguous, followUpTotal, mergeTarget,
  parseEntryJson, pendingTarget, unusualPrice, type EntryItem,
} from '../domain/productEntry';
import { applyAliases, learnedFromEdit, speechVocabulary, suggestBrand, type NameSuggestion } from '../domain/productIdentity';
import type { PriceSource } from '../domain/productModel';
import { suggestMassCoerce } from '../domain/units';
import { formatCop, formatUnit, uid } from '../shared/format';
import { mercadoCopy as c } from '../shared/copy/mercado';
import { aiReady, completeJson } from './aiComplete';
import {
  addItem, findCartItemByName, getActiveTrip, getAiSettings, getDraft, getProducts, getState, getVocabulary,
  lastPriceFor, learnWord, nameKey, removeItem, saveDraft, startTrip, suggestFromHistory, updateItem,
  type CartItem,
} from './store';

export type PendingEntry = {
  kind: 'price' | 'review' | 'brand';
  ask: string;
  text: string;
  item: EntryItem;
  intent: 'add' | 'update';
  targetId?: string;
  suggestion?: NameSuggestion;
  canUseAi?: boolean;
};

export type EntryResult = { message?: string; tone?: 'info' | 'warn'; pending?: PendingEntry };

const known = () => Object.values(getProducts()).filter((p) => p.priceHistory?.length).map((p) => p.name);

const SPELLING = /\b(yogurts?|yoghourt|yogourt|yogures|leches|mozzarela|mozarela|spaguetti|spaghetti)\b/;

export function interpret(text: string) {
  const vocabulary = getVocabulary();
  const parsed = parseUtterance(text, { vocabulary });
  // Conserva el nombre que ya tiene historial ("yogurt") para no partir el catálogo.
  if ('item' in parsed && parsed.item?.heardName && !getProducts()[nameKey(parsed.item.name)]) {
    const { name, heardName } = parsed.item;
    // Los errores de dictado confirmados no se reutilizan.
    const legacy = known().find((k) => SPELLING.test(nameKey(k)) && applyAliases(k, vocabulary) === name && applyAliases(k) === name);
    if (legacy) parsed.item.name = legacy;
  }
  return parsed;
}

export function dictationVocabulary() {
  return speechVocabulary(getVocabulary(), known());
}

function aiAvailable() {
  const ai = getAiSettings();
  return ai.cloud_enabled && aiReady(ai) && !(typeof navigator !== 'undefined' && navigator.onLine === false);
}

export function savedPending(): PendingEntry | null {
  const p = getDraft()?.payload as PendingEntry | undefined;
  return p && p.item && typeof p.item.name === 'string' && ['price', 'review', 'brand'].includes(p.kind) ? p : null;
}

async function ask(p: PendingEntry): Promise<EntryResult> {
  await saveDraft({ text: p.text, payload: p });
  return { pending: p };
}

export const discardPending = () => saveDraft(null);

async function ensureTrip() {
  const t = getActiveTrip();
  return t && t.status !== 'closed' ? t : startTrip({ budget: getState().settings.budgetDefault });
}

const batchFor = (item: EntryItem, qty: number | null = null) =>
  item.expiryDate ? [{ id: uid('lote'), date: item.expiryDate, qty, status: 'available' as const }] : undefined;

function historyFor(item: EntryItem) {
  const prev = lastPriceFor(item.name);
  return prev ? comparableHistory(prev, Number(item.qty) || 1, item.unit || 'und') : null;
}

export async function commitEntry(parsed: EntryItem, opts: { fromHabit?: boolean } = {}): Promise<EntryResult> {
  const trip = await ensureTrip();
  const item = { ...parsed };
  const habit = suggestFromHistory(item.name);
  const bare = !item.qtyExplicit && !item.amountExplicit;
  let source: PriceSource | undefined = item.priceSource || 'manual';

  if (habit && (bare || opts.fromHabit)) {
    if (!item.qtyExplicit || opts.fromHabit) {
      item.qty = habit.qty;
      item.unit = habit.unit;
      if (habit.packQty && habit.packUnit) Object.assign(item, { packQty: habit.packQty, packUnit: habit.packUnit });
    }
    if (!item.amountExplicit || opts.fromHabit) {
      item.amount = habit.amount;
      source = 'historial';
    }
    if (!item.category || item.category === 'otros') item.category = habit.category;
  } else {
    if ((!item.category || item.category === 'otros') && habit) item.category = habit.category;
    // Solo reutiliza un precio anterior si la unidad es comparable.
    if (item.amount == null && !item.packQty) {
      const amt = historyFor(item);
      if (amt) {
        item.amount = amt;
        source = 'historial';
      }
    }
  }

  const qty = Number(item.qty) || 1;
  const unit = item.unit || 'und';
  const existing = mergeTarget(trip.items, { ...item, unit }, nameKey);
  const extra = {
    ...(item.brand ? { brand: item.brand } : {}),
    ...(item.variant ? { variant: item.variant } : {}),
    ...(item.amount != null ? { priceSource: source } : {}),
  };
  let message: string;
  if (existing) {
    const nextAmount = item.amount != null && existing.amount != null
      ? Number(existing.amount) + Number(item.amount)
      : item.amount ?? existing.amount;
    const batches = existing.expiryBatches || [];
    await updateItem(existing.id, {
      qty: Number(existing.qty) + qty,
      unit: existing.unit,
      amount: nextAmount,
      category: existing.category || item.category,
      packQty: item.packQty ?? existing.packQty,
      packUnit: item.packUnit ?? existing.packUnit,
      ...(item.expiryDate ? {
        expiryBatches: [
          ...batches.map((b) => (b.qty == null && batches.length === 1 ? { ...b, qty: Number(existing.qty) } : b)),
          ...batchFor(item, batches.length ? qty : null)!,
        ],
      } : {}),
    });
    message = c.addedAgain(existing.name);
  } else {
    const sameName = findCartItemByName(item.name);
    await addItem({
      name: item.name, qty, unit,
      amount: item.amount ?? null,
      category: item.category && item.category !== 'otros' ? item.category : sameName?.category || 'otros',
      unitPrice: source === 'historial' ? null : item.unitPrice ?? null,
      packQty: item.packQty ?? null,
      packUnit: item.packUnit ?? null,
      ...extra,
      ...(item.expiryDate ? { expiryBatches: batchFor(item) } : {}),
    });
    message = habit && (bare || opts.fromHabit) ? `Agregué ${item.name} · ${habit.label}` : c.added(item.name);
  }
  const mass = suggestMassCoerce(qty, unit);
  if (mass) return { message: `¿${mass.from} ${formatUnit(unit, mass.from)} eran ${mass.to} ${formatUnit(unit, mass.to)}? Ábrelo y confirma la cantidad.`, tone: 'warn' };
  return { message };
}

function target(items: CartItem[], item: EntryItem): CartItem | null {
  if (item.ref) return findItemByRef(items, item.ref);
  if (item.name === 'producto') {
    if (!items.length) return null;
    const same = items.filter((it) => it.unit === item.unit);
    return same[same.length - 1] || items[items.length - 1];
  }
  return findCartItemByName(item.name) || findItemMatches(items, item.name)[0] || null;
}

async function applyUpdate(m: CartItem, item: EntryItem, amount = item.amount): Promise<EntryResult> {
  const edit = { ...item, amount };
  if (edit.qtyExplicit && edit.amount == null && item.eachPrice) edit.amount = followUpTotal({ ...m, qty: edit.qty }, item);
  else if (!edit.qtyExplicit && (item.eachPrice || item.ratePrice)) edit.amount = followUpTotal(m, item);
  const next = revisedLine(m, edit);
  const unit = item.qtyExplicit && !item.keepUnit ? item.unit || m.unit : m.unit;
  await updateItem(m.id, {
    qty: next.qty,
    unit,
    amount: next.amount,
    ...(edit.amount != null ? { priceSource: item.priceSource || 'manual' } : {}),
    ...(item.packQty ? { packQty: item.packQty, packUnit: item.packUnit } : {}),
    ...(item.expiryDate ? { expiryBatches: batchFor(item) } : {}),
  });
  return { message: `Actualicé ${m.name}` };
}

async function reviewOrAdd(text: string, item: EntryItem, skipBrand = false): Promise<EntryResult> {
  // Con cantidad y precio explícitos ("dos cubetas por 30 mil") se conserva el registro genérico.
  if (item.name === 'producto' && !(item.qtyExplicit && item.amount != null)) {
    return ask({ kind: 'review', ask: 'No entendí el nombre del producto. Corrígelo o guárdalo así.', text, item, intent: 'add', canUseAi: aiAvailable() });
  }
  if (!skipBrand && !getProducts()[nameKey(item.name)]) {
    const suggestion = suggestBrand(item.name, getVocabulary(), known());
    if (suggestion) return ask({ kind: 'brand', ask: `¿Quisiste decir “${suggestion.name}”?`, text, item, intent: 'add', suggestion });
  }
  const reason = item.reviewReason || (item.amount != null && !item.packQty ? unusualPrice(item.name, item.amount, historyFor(item)) : null);
  if (reason) return ask({ kind: 'review', ask: reason, text, item, intent: 'add', canUseAi: aiAvailable() });
  if (item.complex && aiAvailable()) {
    return ask({ kind: 'review', ask: `Entendí “${item.name}”. ¿Lo guardo así?`, text, item, intent: 'add', canUseAi: true });
  }
  return commitEntry(item);
}

export async function submitEntry(text: string, source: PriceSource = 'manual'): Promise<EntryResult> {
  const parsed = interpret(text);
  if (parsed.intent === 'invalid') return { message: parsed.reason || 'Esa entrada no cuadra. No cambié el carrito.', tone: 'warn' };
  if (parsed.intent === 'unknown' || parsed.confidence < 0.35) return { message: 'No entendí ese producto. Prueba así: “papa 8 mil”', tone: 'warn' };
  if (parsed.intent === 'checkout') return { message: 'Cuando termines, dale a Cerrar compra' };
  if (parsed.intent === 'sync') return { message: 'El envío a Delfos todavía no está disponible' };
  if (!('item' in parsed) || !parsed.item) return {};
  const item: EntryItem = { ...parsed.item, priceSource: source };
  if (!/[a-záéíóúñü]/i.test(item.name)) return { message: 'No entendí ese producto. Escribe el nombre, por ejemplo “papa 8 mil”.', tone: 'warn' };

  const t = await ensureTrip();
  if (parsed.intent === 'update' && /\bmarca\b/.test(text.toLowerCase()) && item.amount == null) {
    return { message: 'Dime el nombre nuevo. No cambio la marca solo.' };
  }

  const pendingLine = parsed.intent === 'add' ? pendingTarget(t.items, item) : null;
  if (pendingLine) {
    if (followUpAmbiguous(pendingLine, item) || (item.needsConfirm && !item.ratePrice)) {
      return ask({
        kind: 'price', text, intent: 'update', targetId: pendingLine.id,
        ask: `¿${formatCop(item.amount)} es el total de ${pendingLine.name} o el precio de cada uno?`,
        item: { ...item, qty: pendingLine.qty, unit: pendingLine.unit, qtyExplicit: false, needsConfirm: true },
      });
    }
    const total = followUpTotal(pendingLine, item);
    if (total == null && item.ratePrice) return { message: `No sé cuánto pesa ${pendingLine.name}. Dime el precio total.`, tone: 'warn' };
    return applyUpdate(pendingLine, { ...item, eachPrice: undefined, ratePrice: undefined }, total);
  }
  if (parsed.intent === 'add' && item.name === 'producto' && !item.qtyExplicit) {
    return { message: 'No hay un producto pendiente de precio. Dime también el nombre.', tone: 'warn' };
  }

  const found = parsed.intent === 'add' ? null : target(t.items, item);
  if (item.ref && !found) return { message: `No hay un producto número ${item.ref} en el carrito.`, tone: 'warn' };

  if (item.needsConfirm) {
    const forTarget = parsed.intent === 'update' && found && !item.qtyExplicit;
    return ask({
      kind: 'price', text, ask: item.confirmReason || 'Confirma cantidad y precio antes de sumar.',
      intent: parsed.intent === 'update' && found ? 'update' : 'add',
      targetId: found?.id,
      item: forTarget ? { ...item, qty: found!.qty, unit: found!.unit } : item,
    });
  }
  await discardPending();

  if (parsed.intent === 'add') return reviewOrAdd(text, item);
  if (!found) {
    if (parsed.intent === 'update') return reviewOrAdd(text, item);
    return { message: parsed.intent === 'repeat' ? 'No encontré ese producto para volver a comprarlo' : 'Eso no está en el carrito todavía' };
  }
  if (parsed.intent === 'repeat') {
    return commitEntry({
      name: found.name, qty: found.qty, unit: found.unit, amount: found.amount, category: found.category,
      qtyExplicit: true, amountExplicit: found.amount != null, priceSource: source,
      ...(found.packQty && found.packUnit ? { packQty: found.packQty, packUnit: found.packUnit } : {}),
    });
  }
  if (parsed.intent === 'remove') {
    await removeItem(found.id);
    return { message: c.removedGeneric };
  }
  return applyUpdate(found, item);
}

export async function resolvePending(p: PendingEntry, choice: 'total' | 'each' | 'accept' | 'keep'): Promise<EntryResult> {
  const { item } = p;
  if (p.kind === 'price') {
    const amount = confirmedPrice(item, choice === 'each' ? 'each' : 'total');
    if (amount == null) {
      await discardPending();
      return { message: 'El descuento debe ser menor que el precio. No cambié el carrito.', tone: 'warn' };
    }
    await discardPending();
    const done: EntryItem = { ...item, amount, unitPrice: null, needsConfirm: false, eachPrice: undefined, ratePrice: undefined, discount: undefined, discountPercent: undefined, amountExplicit: true };
    const m = p.targetId ? getActiveTrip()?.items.find((i) => i.id === p.targetId) : null;
    if (p.intent === 'update' && m) return applyUpdate(m, done, amount);
    return reviewOrAdd(p.text, { ...done, qtyExplicit: true });
  }
  await discardPending();
  if (p.kind === 'brand' && p.suggestion) {
    if (choice === 'accept') {
      await learnWord({ word: p.suggestion.word, heard: [p.suggestion.heard], kind: 'marca' });
      const name = p.suggestion.name;
      const cat = categorizeProduct(name);
      return reviewOrAdd(p.text, { ...item, name, brand: p.suggestion.word, category: cat !== 'otros' ? cat : item.category }, true);
    }
    await learnWord({ word: p.suggestion.heard, kind: 'producto' });
    return reviewOrAdd(p.text, item, true);
  }
  return commitEntry(item);
}

/** Respaldo con IA, solo cuando el usuario lo pide. Siempre vuelve a revisión. */
export async function reinterpretWithAi(p: PendingEntry): Promise<EntryResult> {
  try {
    const raw = await completeJson(getAiSettings(), buildProductEntryPrompt(p.text), undefined, { feature: 'interpretacion' });
    const item = parseEntryJson(raw, p.item, getVocabulary());
    if (!item) return { pending: p, message: 'La IA no pudo aclararlo. Corrígelo a mano.', tone: 'warn' };
    const price = item.amount != null ? formatCop(item.amount) : 'sin precio';
    return ask({ kind: 'review', text: p.text, intent: 'add', item, ask: `La IA entendió: ${item.name}, ${item.qty} ${formatUnit(item.unit, item.qty)}, ${price}. ¿Lo guardo?` });
  } catch {
    return { pending: p, message: 'No pude consultar la IA. Corrígelo a mano.', tone: 'warn' };
  }
}

/** Guarda una edición manual y aprende correcciones de una palabra. */
export async function saveEditedItem(before: CartItem, patch: Partial<CartItem>) {
  const next = { ...patch };
  if (patch.name && nameKey(patch.name) !== nameKey(before.name) && (!patch.category || patch.category === 'otros') && before.category === 'otros') {
    next.category = categorizeProduct(patch.name);
  }
  if (patch.amount != null && patch.amount !== before.amount) next.priceSource = 'manual';
  await updateItem(before.id, next);
  const learned = patch.name ? learnedFromEdit(before.name, patch.name) : null;
  if (learned) await learnWord(learned);
  return learned;
}

