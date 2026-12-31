import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Keyboard,
  Platform,
  ActivityIndicator,
  Image,
} from 'react-native';
import { MotionModal, useReducedMotion } from '../../../shared/modalMotion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { mercadoFormsCopy as f } from '../../../shared/copy/mercadoForms';
import { useKeyboardOpen, useKeyboardViewport } from '../../../shared/keyboardInset';
import { Field, Notice } from '../../../shared/planningUi';
import { askConfirm } from '../../../shared/confirm';
import { FeedbackIcon } from '../../../shared/feedback';
import { uxCopy } from '../../../shared/copy/ux';
import { colors, fonts, layout, motion, radius, shadow, space, field, typography } from '../../../shared/theme';
import { categoryMeta, categorizeProduct, mergeCategories } from '../../../domain/categories';
import { ProductDetails } from './ProductDetails';
import {
  UNITS,
  convertQty,
  unitPriceAs,
  inferPackFromText,
  suggestMassCoerce,
} from '../../../domain/units';
import { formatCop, formatQty, formatUnit } from '../../../shared/format';
import { lineSubtotal } from '../../../domain/money';
import { fetchPriceQuotes, googlePriceUrl, type PriceQuote } from '../../../services/priceSearch';
import { pickProductPhoto } from '../../../services/pickPhoto';
import {
  getCustomCategories,
  subscribe,
  type CartItem,
} from '../../../services/store';
import { VerticalWheel } from './VerticalWheel';
import { InAppBrowser } from './InAppBrowser';
import { ExpiryEditor } from '../../../shared/ExpiryEditor';
import { parseDecimal } from '../../../domain/food';
import {
  canHoldContent,
  expiryScale,
  expiryUnitFactor,
  hasExpiryQuantities,
  normalizeExpiryBatches,
  rebaseExpiryBatches,
  validateExpiryPurchase,
  type ExpiryPurchase,
} from '../../../domain/expiry';
import type { ExpiryBatch } from '../../../domain/planning';
import { uiCopy } from '../../../shared/uiCopy';

type Props = {
  item: CartItem | null;
  visible: boolean;
  onClose: () => void;
  onSave: (patch: Partial<CartItem>) => void;
  onRemove: (id: string) => void;
};

/** Ruleta: décimas (carne a granel) + fracciones + enteros. Tipeo libre cubre 1.055 kg. */
const QTY_ITEMS = [
  ...Array.from({ length: 9 }, (_, i) => Math.round((i + 1) * 0.1 * 10) / 10),
  0.25,
  0.75,
  ...Array.from({ length: 40 }, (_, i) => i + 1),
].filter((v, i, arr) => arr.indexOf(v) === i)
  .sort((a, b) => a - b);

const MASS_UNITS = new Set(['lb', 'kg', 'g', 'gr']);
const VOLUME_UNITS = new Set(['ml', 'lt', 'l']);

type PriceMode = 'unit' | 'total';

function formatAmountInput(raw: string) {
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('es-CO');
}

function unitShortLabel(u: string) {
  return formatUnit(u === 'l' ? 'lt' : u || 'und', 1);
}

function normalizeQty(n: number) {
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 1000) / 1000;
}

function formatQtyText(n: number) {
  const q = normalizeQty(n);
  if (q == null) return '';
  // Sin separador de miles: «1.800» se leería como 1,8 al guardar.
  return q.toLocaleString('es-CO', { maximumFractionDigits: 3, useGrouping: false });
}

/** Limpia tipeo de cantidad sin tumbar "1," / "0." a mitad de escribir. */
function sanitizeQtyTyping(text: string) {
  let out = '';
  let seenSep = false;
  for (const ch of String(text)) {
    if (ch >= '0' && ch <= '9') {
      out += ch;
      continue;
    }
    if ((ch === '.' || ch === ',') && !seenSep) {
      seenSep = true;
      out += ch;
    }
  }
  return out;
}

function nearestQtyIndex(qty: number) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < QTY_ITEMS.length; i++) {
    const d = Math.abs(QTY_ITEMS[i] - qty);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function quoteUnitHint(q: PriceQuote, cartUnit: string) {
  if (q.approx == null || q.status !== 'ok') return null;
  const pack =
    inferPackFromText(`${q.label} ${q.sample || ''}`) ||
    inferPackFromText(q.sample || '') ||
    inferPackFromText(q.label);
  if (!pack) return null;
  const prefer = MASS_UNITS.has(cartUnit)
    ? cartUnit === 'gr'
      ? 'g'
      : cartUnit
    : VOLUME_UNITS.has(cartUnit)
      ? cartUnit === 'ml'
        ? 'lt'
        : 'lt'
      : cartUnit || 'und';
  const per = unitPriceAs(q.approx, pack.qty, pack.unit, prefer);
  if (per == null) return null;
  return {
    packLabel: `${pack.qty} ${pack.unit}`,
    perLabel: `${formatCop(per)} / ${prefer}`,
    per,
  };
}

export function ItemEditSheet({ item, visible, onClose, onSave, onRemove }: Props) {
  const insets = useSafeAreaInsets();
  const keyboardArea = useKeyboardViewport();
  const keyboardOpen = useKeyboardOpen();
  const touchY = useRef<number | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const priceBoxRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scroller = scrollRef.current?.getScrollableNode() as HTMLElement | null | undefined;
        const active = document.activeElement;
        if (!scroller || !(active instanceof HTMLElement) || !scroller.contains(active)) return;
        if (!active.matches('input:not([type="date"]), textarea')) return;
        const box = scroller.getBoundingClientRect();
        const viewport = window.visualViewport;
        const top = Math.max(box.top, viewport?.offsetTop ?? 0) + 8;
        const bottom = Math.min(box.bottom, viewport ? viewport.offsetTop + viewport.height : window.innerHeight) - 8;
        const priceBox = priceBoxRef.current as unknown as HTMLElement | null;
        const priceRect = priceBox?.contains?.(active) ? priceBox.getBoundingClientRect() : null;
        const rect = priceRect && priceRect.height <= bottom - top ? priceRect : active.getBoundingClientRect();
        if (rect.top < top) scroller.scrollTop -= top - rect.top;
        else if (rect.bottom > bottom) scroller.scrollTop += Math.min(rect.bottom - bottom, rect.top - top);
      });
    };
    const viewport = window.visualViewport;
    document.addEventListener('focusin', reveal);
    viewport?.addEventListener('resize', reveal);
    viewport?.addEventListener('scroll', reveal);
    window.addEventListener('resize', reveal);
    reveal();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', reveal);
      viewport?.removeEventListener('resize', reveal);
      viewport?.removeEventListener('scroll', reveal);
      window.removeEventListener('resize', reveal);
    };
  }, [visible, keyboardArea]);
  const reduced = useReducedMotion();
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [qtyText, setQtyText] = useState('1');
  const [unit, setUnit] = useState('und');
  const [category, setCategory] = useState('otros');
  const [amountDigits, setAmountDigits] = useState('');
  const [invalidPrice, setInvalidPrice] = useState<string | null>(null);
  const [unitDigits, setUnitDigits] = useState('');
  const [priceMode, setPriceMode] = useState<PriceMode>('unit');
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceQuotes, setPriceQuotes] = useState<PriceQuote[]>([]);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [googleUrl, setGoogleUrl] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserQuery, setBrowserQuery] = useState('');
  const [catTick, setCatTick] = useState(0);
  /** Precio por 1 de la unidad actual; al cambiar qty recalcula el total. */
  const unitRateRef = useRef<number | null>(null);
  /** Confirmación 1530 → 1.53: null | pending | accept | keep */
  const [massDecision, setMassDecision] = useState<
    null | 'pending' | 'accept' | 'keep'
  >(null);
  const [massPrompt, setMassPrompt] = useState<{ from: number; to: number } | null>(
    null,
  );
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [expiryBatches, setExpiryBatches] = useState<ExpiryBatch[]>([]);
  const [expiryOpen, setExpiryOpen] = useState(false);
  const [pack, setPack] = useState<{ packQty: number | null; packUnit: string | null }>({ packQty: null, packUnit: null });
  const [packText, setPackText] = useState('');
  /** Punto de partida de la ruleta: pasar por unidades intermedias no altera los lotes. */
  const anchor = useRef<{ from: ExpiryPurchase & { unit: string; qty: number }; batches: ExpiryBatch[]; pack: typeof pack } | null>(null);
  const [unitIssue, setUnitIssue] = useState<{ from: string; pending: boolean } | null>(null);

  useEffect(() => {
    if (!item || !visible) return;
    setExpiryBatches(item.expiryBatches || []);
    setExpiryOpen(false);
    setPack({ packQty: item.packQty ?? null, packUnit: item.packUnit ?? null });
    setPackText(item.packQty ? String(item.packQty) : '');
    anchor.current = null;
    setUnitIssue(null);
  }, [item, visible]);

  useEffect(() => subscribe(() => setCatTick((n) => n + 1)), []);

  useEffect(() => {
    if (!item || !visible) return;
    const q = normalizeQty(Number(item.qty)) || 1;
    setName(item.name);
    setQty(q);
    setQtyText(formatQtyText(q));
    setUnit(item.unit || 'und');
    setCategory(item.category || 'otros');
    const amt = item.amount != null ? Math.round(Number(item.amount)) : null;
    setAmountDigits(amt != null && Number.isFinite(amt) ? String(amt) : '');
    const rate = amt != null && Number.isFinite(amt) && q > 0 ? amt / q : null;
    unitRateRef.current = rate;
    setUnitDigits(rate != null ? String(Math.round(rate)) : '');
    // Abrir en total conserva el monto guardado; el modo unidad recalcula al editar.
    setPriceMode('total');
    setPhotoDataUrl(item.photoDataUrl || null);
    setPriceQuotes([]);
    setPriceError(null);
    setGoogleUrl(googlePriceUrl(item.name));
    setExtrasOpen(false);
    setBrowserOpen(false);
    setMassDecision(null);
    setMassPrompt(null);
    setSaveHint(null);
    setInvalidPrice(null);
  }, [item, visible]);

  const catalog = useMemo(() => {
    void catTick;
    return mergeCategories(getCustomCategories());
  }, [catTick]);

  const qtyIndex = useMemo(() => nearestQtyIndex(qty), [qty]);
  const unitIndex = useMemo(
    () => Math.max(0, UNITS.findIndex((u) => u.id === unit)),
    [unit],
  );

  const amountNum = amountDigits ? Number(amountDigits) : null;
  const unitRateNum = unitDigits ? Number(unitDigits) : null;
  const unitLabel = unitShortLabel(unit);
  const liveTotal =
    priceMode === 'unit' &&
    unitRateNum != null &&
    Number.isFinite(unitRateNum) &&
    unitRateNum > 0 &&
    qty > 0
      ? lineSubtotal(qty, unitRateNum)
      : amountNum != null && Number.isFinite(amountNum) && amountNum > 0
        ? amountNum
        : null;
  const priceEquation = useMemo(() => {
    if (liveTotal == null || qty <= 0) return null;
    const rate =
      unitRateNum != null && Number.isFinite(unitRateNum) && unitRateNum > 0
        ? Math.round(unitRateNum)
        : Math.round(liveTotal / qty);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    const qtyBit = formatQty(qty, unit);
    return `${qtyBit} × ${formatCop(rate)} = ${formatCop(liveTotal)}`;
  }, [liveTotal, qty, unitLabel, unitRateNum]);
  const priceHint = useMemo(() => {
    if (liveTotal == null || qty <= 0) return null;
    if (priceMode === 'unit') return priceEquation;
    const perUnit = Math.round(liveTotal / qty);
    const lines = [`${formatCop(perUnit)} / ${unitLabel}`];
    if (MASS_UNITS.has(unit) && unit !== 'lb') {
      const perLb = unitPriceAs(liveTotal, qty, unit, 'lb');
      if (perLb != null) lines.push(`${formatCop(perLb)} / libra`);
    }
    if (VOLUME_UNITS.has(unit) && unit !== 'lt') {
      const perLt = unitPriceAs(liveTotal, qty, unit, 'lt');
      if (perLt != null) lines.push(`${formatCop(perLt)} / litro`);
    }
    return lines.join(' · ');
  }, [liveTotal, qty, unit, unitLabel, priceMode, priceEquation]);

  const heldItem = useRef(item);
  if (item) heldItem.current = item;
  const shownItem = item ?? heldItem.current;
  if (!shownItem) return null;
  const meta = categoryMeta(category, getCustomCategories());
  const amountDisplay = formatAmountInput(amountDigits);
  const unitPriceDisplay = formatAmountInput(unitDigits);

  function syncTotalFromRate(q: number, rate: number | null) {
    if (rate == null || !Number.isFinite(rate) || rate <= 0 || q <= 0) return;
    setAmountDigits(String(lineSubtotal(q, rate)));
  }

  function applyQty(n: number) {
    const q = normalizeQty(n);
    if (q == null) return;
    if (!unitIssue?.pending) anchor.current = null;
    setMassDecision(null);
    setMassPrompt(null);
    setQty(q);
    setQtyText(formatQtyText(q));
    if (unitRateRef.current != null) {
      syncTotalFromRate(q, unitRateRef.current);
    }
  }

  function onQtyWheel(i: number) {
    applyQty(QTY_ITEMS[i]);
  }

  function onQtyType(text: string) {
    if (String(text).includes('-')) {
      setQtyText(formatQtyText(qty));
      setSaveHint('Esa cantidad no cuadra. Dejé la cantidad anterior.');
      return;
    }
    const cleaned = sanitizeQtyTyping(text);
    setQtyText(cleaned);
    setMassDecision(null);
    setMassPrompt(null);
    if (!cleaned || cleaned === '.' || cleaned === ',') return;
    const n = Number(cleaned.replace(',', '.'));
    const q = normalizeQty(n);
    if (q == null) return;
    if (!unitIssue?.pending) anchor.current = null;
    setQty(q);
    if (unitRateRef.current != null) {
      syncTotalFromRate(q, unitRateRef.current);
    }
  }

  function onQtyBlur() {
    const typed = Number(String(qtyText).replace(',', '.'));
    const q = normalizeQty(typed) ?? normalizeQty(qty);
    if (q == null) return;
    const suggestion = suggestMassCoerce(q, unit);
    if (suggestion) {
      setMassPrompt(suggestion);
      setMassDecision('pending');
    }
  }

  function acceptMassCoerce() {
    if (!massPrompt) return;
    setMassDecision('accept');
    if (!unitIssue?.pending) anchor.current = null;
    setQty(massPrompt.to);
    setQtyText(formatQtyText(massPrompt.to));
    // El total pagado no cambia: solo se corrige la lectura de la báscula.
    const paid = amountDigits ? Number(amountDigits) : null;
    if (paid != null && Number.isFinite(paid) && massPrompt.to > 0) {
      const nextRate = paid / massPrompt.to;
      unitRateRef.current = nextRate;
      setUnitDigits(String(Math.round(nextRate)));
    }
    setMassPrompt(null);
  }

  function keepMassRaw() {
    setMassDecision('keep');
    setMassPrompt(null);
  }

  function rejectInvalidPrice(t: string) {
    const text = String(t).trim();
    const invalid = text !== '' && (!/^\$?\s*\d[\d.\s]*$/.test(text));
    setInvalidPrice(invalid ? String(t) : null);
    if (invalid) {
      setSaveHint(f.invalidPrice);
    } else if (invalidPrice !== null) {
      setSaveHint(null);
    }
    return invalid;
  }

  function onAmountType(t: string) {
    if (rejectInvalidPrice(t)) return;
    const digits = String(t).replace(/\D/g, '');
    setAmountDigits(digits);
    const amt = digits ? Number(digits) : NaN;
    if (Number.isFinite(amt) && qty > 0) {
      const rate = amt / qty;
      unitRateRef.current = rate;
      setUnitDigits(String(Math.round(rate)));
    } else if (!digits) {
      unitRateRef.current = null;
      setUnitDigits('');
    }
  }

  function onUnitPriceType(t: string) {
    if (rejectInvalidPrice(t)) return;
    const digits = String(t).replace(/\D/g, '');
    setUnitDigits(digits);
    const rate = digits ? Number(digits) : NaN;
    if (Number.isFinite(rate) && rate > 0) {
      unitRateRef.current = rate;
      syncTotalFromRate(qty, rate);
    } else if (!digits) {
      unitRateRef.current = null;
      setAmountDigits('');
    }
  }

  function setMode(next: PriceMode) {
    if (next === priceMode) return;
    setPriceMode(next);
    // El modo seleccionado indica cómo interpretar el valor que se escribió.
    const value = priceMode === 'unit' ? unitDigits : amountDigits;
    if (!value) {
      setAmountDigits('');
      setUnitDigits('');
      unitRateRef.current = null;
      return;
    }
    const n = Number(value);
    if (next === 'unit') {
      setUnitDigits(value);
      unitRateRef.current = n;
      setAmountDigits(String(lineSubtotal(qty, n)));
    } else {
      setAmountDigits(value);
      unitRateRef.current = qty > 0 ? n / qty : null;
    }
  }

  function onUnitWheel(i: number) {
    const next = UNITS[i]?.id || 'und';
    if (next === unit) return;
    setMassDecision(null);
    setMassPrompt(null);
    const start = anchor.current ?? { from: { name, qty, unit, ...pack }, batches: expiryBatches, pack };
    anchor.current = start;
    const quantified = hasExpiryQuantities(start.batches);
    const direct = convertQty(start.from.qty, start.from.unit, next);
    const factor = expiryUnitFactor(start.from, { unit: next, ...start.pack });
    // Con lotes, pasar de empaques a su contenido convierte también la cantidad comprada.
    const viaPack = quantified && direct == null && factor != null;
    const converted = viaPack ? start.from.qty * factor! : direct;
    const nextPack = viaPack ? { packQty: null, packUnit: null } : start.pack;
    setPack(nextPack);
    setPackText(nextPack.packQty ? String(nextPack.packQty) : '');
    const incompatible = quantified && factor == null;
    setExpiryBatches(incompatible ? start.batches : rebaseExpiryBatches(start.batches, start.from, { unit: next, ...nextPack }));
    setUnitIssue(quantified && next !== start.from.unit && (incompatible || viaPack)
      ? { from: start.from.unit, pending: incompatible } : null);
    if (incompatible) setExpiryOpen(true);
    if (converted != null) {
      const q = Math.round(converted * 1000) / 1000;
      setQty(q);
      setQtyText(formatQtyText(q));
      // Total se mantiene; rate por la nueva unidad.
      if (amountNum != null && Number.isFinite(amountNum) && q > 0) {
        const rate = amountNum / q;
        unitRateRef.current = rate;
        setUnitDigits(String(Math.round(rate)));
      }
    } else {
      const q = start.from.qty;
      setQty(q);
      setQtyText(formatQtyText(q));
      if (unitRateRef.current != null) {
        // und↔paq / masa↔volumen: conservamos precio unitario y recalculamos total.
        syncTotalFromRate(q, unitRateRef.current);
      }
    }
    setUnit(next);
  }

  function resolveUnitIssue(keep: boolean) {
    if (!keep) {
      setExpiryBatches((batches) => batches.map(({ consumedQty, ...b }) => ({ ...b, qty: null })));
    }
    anchor.current = null;
    setUnitIssue(null);
    setSaveHint(null);
  }

  const packEditable = canHoldContent(unit) && (!pack.packUnit || pack.packUnit === 'und');
  const packInvalid = packEditable && packText.trim() !== '' && packText !== String(shownItem.packQty ?? '') && !(Number.isInteger(parseDecimal(packText)) && Number(packText) > 1);

  function save() {
    if (invalidPrice !== null) {
      setSaveHint(f.invalidPrice);
      return;
    }
    const typed = Number(String(qtyText).replace(',', '.'));
    if (!Number.isFinite(typed) || typed <= 0) {
      setSaveHint('Esa cantidad no cuadra. No cambié el producto.');
      return;
    }
    const raw = normalizeQty(typed);
    if (raw == null) {
      setSaveHint('Esa cantidad no cuadra. No cambié el producto.');
      return;
    }
    const suggestion = suggestMassCoerce(raw, unit);
    if (suggestion && massDecision !== 'accept' && massDecision !== 'keep') {
      setMassPrompt(suggestion);
      setMassDecision('pending');
      return;
    }
    const q =
      suggestion && massDecision === 'accept'
        ? suggestion.to
        : suggestion && massDecision === 'keep'
          ? raw
          : raw;
    let amt = amountDigits ? Number(amountDigits) : null;
    const rate = unitRateRef.current;
    const openedQty = normalizeQty(Number(item!.qty)) || 1;
    const openedAmt = item!.amount != null ? Math.round(Number(item!.amount)) : null;
    const qtyChanged = q !== openedQty;
    // Modo "por unidad": el total sale de rate × qty solo si el usuario editó precio o cantidad.
    const priceUntouched = openedAmt != null && amountDigits === String(openedAmt);
    if (!qtyChanged && priceUntouched) {
      amt = openedAmt;
    } else if (priceMode === 'unit' && rate != null && Number.isFinite(rate) && rate > 0 && q > 0) {
      amt = Math.round(rate * q);
    } else if (liveTotal != null && Number.isFinite(liveTotal)) {
      amt = liveTotal;
    }
    if (amt != null && (!Number.isFinite(amt) || amt <= 0)) {
      setSaveHint('Ese precio no cuadra. No cambié el producto.');
      return;
    }
    let checkedExpiry: ExpiryBatch[] | undefined;
    const expiryChanged = JSON.stringify(expiryBatches) !== JSON.stringify(item!.expiryBatches || []);
    const packChanged = pack.packQty !== (item!.packQty ?? null) || pack.packUnit !== (item!.packUnit ?? null);
    try {
      if (unitIssue?.pending && hasExpiryQuantities(expiryBatches)) throw new Error(uxCopy.batches.unitChangeShort);
      if (packInvalid) throw new Error(uxCopy.batches.packInvalid);
      // Al cambiar de unidad se envían los lotes revisados para que el store no los reinterprete.
      if (expiryChanged || (unit !== (item!.unit || 'und') && hasExpiryQuantities(expiryBatches))) {
        checkedExpiry = normalizeExpiryBatches(expiryBatches);
      }
      const nextBatches = checkedExpiry ?? expiryBatches;
      if (nextBatches.length) {
        validateExpiryPurchase(
          { qty: q, unit },
          nextBatches,
          { purchase: item!, batches: item!.expiryBatches },
        );
      }
    } catch (e) {
      setExpiryOpen(true);
      setSaveHint(e instanceof Error ? e.message : uiCopy.expiry.invalidBatch);
      return;
    }
    onSave({
      ...(checkedExpiry !== undefined ? { expiryBatches: checkedExpiry } : {}),
      ...(packChanged ? pack : {}),
      name: name.trim() || item!.name,
      qty: q,
      unit,
      category,
      amount: amt != null && Number.isFinite(amt) ? amt : null,
      photoDataUrl: photoDataUrl || null,
    });
  }

  function openInAppSearch(query = name.trim()) {
    const q = query.trim() || 'producto mercado';
    setGoogleUrl(googlePriceUrl(q));
    setBrowserQuery(q);
    setBrowserOpen(true);
  }

  async function loadPrices(query = name.trim()) {
    const q = query.trim();
    if (!q) return;
    setPriceLoading(true);
    setPriceError(null);
    setGoogleUrl(googlePriceUrl(q));
    try {
      const res = await fetchPriceQuotes(q);
      setPriceQuotes(res.quotes);
      setGoogleUrl(res.googleUrl);
      if (!res.found) {
        setPriceError(f.noPrices);
      }
    } catch {
      setPriceQuotes([]);
      setPriceError(f.searchError);
      setGoogleUrl(googlePriceUrl(q));
    } finally {
      setPriceLoading(false);
    }
  }

  function useApprox(approx: number | null) {
    if (approx == null) return;
    const digits = String(Math.round(approx));
    if (invalidPrice !== null) setSaveHint(null);
    setInvalidPrice(null);
    setAmountDigits(digits);
    if (qty > 0) unitRateRef.current = Number(digits) / qty;
  }

  async function onPhotoAndSearch() {
    const data = await pickProductPhoto();
    if (data) setPhotoDataUrl(data);
    setExtrasOpen(true);
    const q = name.trim() || 'producto mercado Colombia';
    openInAppSearch(q);
    void loadPrices(q);
  }

  return (
    <MotionModal visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[styles.sheetWrap, keyboardOpen && { flexShrink: 1, minHeight: 0, maxHeight: '100%' }]}
        >
          <View style={[styles.sheet, { paddingBottom: space.md + (keyboardOpen ? 0 : insets.bottom) }]} accessibilityViewIsModal>
            <View style={styles.grabber} />

            <View style={styles.topBar}>
              <ProductIcon name={name} category={category} photo={photoDataUrl} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={typography.section} accessibilityRole="header">{f.editTitle}</Text>
                <Text style={styles.eyebrow}>
                  {meta.emoji}  {meta.label}
                </Text>
              </View>
              <IconButton icon="close" onPress={onClose} accessibilityLabel={f.close} />
            </View>

            <ScrollView
              ref={scrollRef}
              style={{ flexShrink: 1, minHeight: 0 }}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
              // En web, cualquier desplazamiento también cierra el teclado; solo cerrarlo si la persona arrastra fuera del campo.
              onTouchStart={Platform.OS === 'web' ? (e) => {
                const target = e.target as unknown as HTMLElement;
                touchY.current = target.closest?.('input, textarea') ? null : e.nativeEvent.pageY;
              } : undefined}
              onTouchMove={Platform.OS === 'web' ? (e) => {
                if (touchY.current != null && Math.abs(e.nativeEvent.pageY - touchY.current) > 24) {
                  touchY.current = null;
                  Keyboard.dismiss();
                }
              } : undefined}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              <Text style={styles.stepLabel}>{f.productName}</Text>
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  // Si la categoría venía de las reglas, acompaña al nombre corregido.
                  if (category === 'otros' || category === categorizeProduct(name)) {
                    const next = categorizeProduct(t);
                    if (next !== 'otros') setCategory(next);
                  }
                }}
                placeholder={f.productPlaceholder}
                accessibilityLabel={f.productName}
                placeholderTextColor={colors.muted}
                autoCapitalize="sentences"
                returnKeyType="done"
              />

              <Text style={styles.stepLabel}>{f.category}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catRow}
                style={{ marginBottom: space.sm }}
              >
                {catalog.map((c) => {
                  const on = c.id === category;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategory(c.id)}
                      style={[styles.catChip, on && styles.catChipOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on, selected: on }}
                      aria-checked={on}
                      accessibilityLabel={c.label}
                    >
                      <Text style={[styles.catChipTxt, on && styles.catChipTxtOn]}>
                        {c.emoji} {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <ProductDetails item={shownItem} name={name} qty={qty} unit={unit} amount={liveTotal} />

              <View style={styles.wheelsRow}>
                <View style={styles.wheelCol}>
                  <Text style={styles.stepLabel}>{f.quantity}</Text>
                  <VerticalWheel
                    items={QTY_ITEMS}
                    index={qtyIndex}
                    onChangeIndex={onQtyWheel}
                    labelOf={(n) => formatQtyText(n)}
                    hideCenterLabel
                    centerSlot={
                      <TextInput
                        style={styles.qtyEditInput}
                        value={qtyText}
                        onChangeText={onQtyType}
                        onBlur={onQtyBlur}
                        keyboardType="decimal-pad"
                        inputMode="decimal"
                        selectTextOnFocus
                        placeholder={MASS_UNITS.has(unit) ? '1,055' : undefined}
                        placeholderTextColor={colors.placeholder}
                        accessibilityLabel="Cantidad (admite decimales)"
                      />
                    }
                  />
                </View>

                <View style={styles.wheelCol}>
                  <Text style={styles.stepLabel}>{f.unit}</Text>
                  <VerticalWheel
                    items={[...UNITS]}
                    index={unitIndex}
                    onChangeIndex={onUnitWheel}
                    labelOf={(u) => unitShortLabel(u.id)}
                  />
                </View>
              </View>

              {(unit === 'kg' || unit === 'lb') && (
                <Text style={styles.scaleHint}>
                  {f.scaleHint(unit)}
                </Text>
              )}

              {massPrompt && (
                <View style={styles.massBox} accessibilityLiveRegion="polite">
                  <Text style={styles.massTitle}>
                    ¿Quisiste {formatQty(massPrompt.to, unit)}?
                  </Text>
                  <Text style={styles.massBody}>
                    Escribiste {formatQty(massPrompt.from, unit)}. En carne a granel casi nunca
                    pasan de 100 {unit}.
                  </Text>
                  <View style={styles.massActions}>
                    <Pressable
                      onPress={acceptMassCoerce}
                      style={({ pressed }) => [
                        styles.massBtnPrimary,
                        pressed && { opacity: 0.9 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Usar ${formatQty(massPrompt.to, unit)}`}
                    >
                      <Text style={styles.massBtnPrimaryTxt}>
                        Usar {formatQty(massPrompt.to, unit)}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={keepMassRaw}
                      style={({ pressed }) => [
                        styles.massBtnGhost,
                        pressed && { opacity: 0.7 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Dejar ${formatQty(massPrompt.from, unit)}`}
                    >
                      <Text style={styles.massBtnGhostTxt}>
                        Dejar {formatQty(massPrompt.from, unit)}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Text style={styles.stepLabel}>{f.price}</Text>
              <View style={styles.priceModeRow}>
                <Pressable
                  onPress={() => setMode('unit')}
                  style={[styles.priceModeChip, priceMode === 'unit' && styles.priceModeChipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: priceMode === 'unit' }}
                >
                  <Text
                    style={[
                      styles.priceModeChipTxt,
                      priceMode === 'unit' && styles.priceModeChipTxtOn,
                    ]}
                  >
                    {f.perUnit(unitLabel)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMode('total')}
                  style={[styles.priceModeChip, priceMode === 'total' && styles.priceModeChipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: priceMode === 'total' }}
                >
                  <Text
                    style={[
                      styles.priceModeChipTxt,
                      priceMode === 'total' && styles.priceModeChipTxtOn,
                    ]}
                  >
                    {f.total}
                  </Text>
                </Pressable>
              </View>
              <View ref={priceBoxRef} style={styles.priceBox}>
                <View style={styles.priceLine}>
                <Text style={styles.priceCurrency}>$</Text>
                {priceMode === 'unit' ? (
                  <TextInput
                    style={styles.priceInput}
                    value={invalidPrice ?? unitPriceDisplay}
                    onChangeText={onUnitPriceType}
                    keyboardType="number-pad"
                    placeholder={f.unitPlaceholder(unitLabel)}
                    placeholderTextColor={colors.placeholder}
                    accessibilityLabel={f.pricePerUnit(unitLabel)}
                  />
                ) : (
                  <TextInput
                    style={styles.priceInput}
                    value={invalidPrice ?? amountDisplay}
                    onChangeText={onAmountType}
                    keyboardType="number-pad"
                    placeholder={f.totalPlaceholder}
                    placeholderTextColor={colors.placeholder}
                    accessibilityLabel={f.totalPrice}
                  />
                )}
                </View>
                {priceEquation ? (
                  <Text style={styles.priceEquation} accessibilityLiveRegion="polite">
                    {priceEquation}
                  </Text>
                ) : null}
                {priceHint && priceMode === 'total' ? (
                  <Text style={styles.unitPriceHint}>≈ {priceHint}</Text>
                ) : !priceEquation ? (
                  <Text style={styles.unitPriceHintMuted}>
                    {priceMode === 'unit'
                      ? f.unitHint(unitLabel)
                      : f.totalHint}
                  </Text>
                ) : null}
              </View>

              <View style={{ marginVertical: space.sm, gap: space.sm }}>
                <Pressable
                  onPress={() => setExpiryOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={uiCopy.expiry.optional}
                  accessibilityState={{ expanded: expiryOpen }}
                  aria-expanded={expiryOpen}
                  style={styles.disclosure}
                >
                  <Text style={[styles.extrasToggleTxt, { flex: 1 }]}>
                    {uiCopy.expiry.optional}
                    {expiryBatches.length ? ` · ${uiCopy.expiry.summary(expiryBatches.length)}` : ''}
                  </Text>
                  <Icon name={expiryOpen ? 'chevron-up' : 'chevron-down'} size={20} />
                </Pressable>
                {expiryOpen && unitIssue ? (
                  <View style={{ gap: space.sm }}>
                    <Notice
                      tone={unitIssue.pending ? 'warn' : 'info'}
                      text={(unitIssue.pending ? uxCopy.batches.unitChange : uxCopy.batches.converted)(formatUnit(unitIssue.from, 2), formatUnit(unit, 2))}
                    />
                    {unitIssue.pending ? (
                      <>
                        <Button label={uxCopy.batches.keepNumbers(formatUnit(unit, 2))} variant="plan" wrap onPress={() => resolveUnitIssue(true)} />
                        <Button label={uxCopy.batches.clearNumbers} variant="plan" wrap onPress={() => resolveUnitIssue(false)} />
                      </>
                    ) : null}
                  </View>
                ) : null}
                {expiryOpen && packEditable && !unitIssue?.pending ? (
                  <Field
                    label={uxCopy.batches.packField(expiryScale({ name, unit: 'und' }).unit(), formatUnit(unit, 1))}
                    value={packText}
                    numeric
                    keyboardType="number-pad"
                    hint={uxCopy.batches.packHint}
                    error={packInvalid ? uxCopy.batches.packInvalid : null}
                    onChangeText={(text) => {
                      setPackText(text);
                      const n = parseDecimal(text);
                      const ok = n != null && Number.isInteger(n) && n > 1;
                      anchor.current = null;
                      setPack(ok ? { packQty: n, packUnit: 'und' } : { packQty: null, packUnit: null });
                    }}
                  />
                ) : null}
                {expiryOpen && !unitIssue?.pending ? (
                  <ExpiryEditor
                    value={expiryBatches}
                    onChange={(next) => {
                      anchor.current = null;
                      setExpiryBatches(next);
                    }}
                    purchase={{ name, qty, unit, ...pack }}
                  />
                ) : null}
              </View>

              <View style={styles.photoRow}>
                <Pressable
                  style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.85 }]}
                  onPress={() => void onPhotoAndSearch()}
                  accessibilityRole="button"
                >
                  <Text style={styles.photoBtnTxt}>
                    {photoDataUrl ? f.anotherPhoto : f.photo}
                  </Text>
                </Pressable>
                {photoDataUrl ? (
                  <Image source={{ uri: photoDataUrl }} style={styles.photoThumb} />
                ) : null}
              </View>

              <Pressable
                style={styles.extrasToggle}
                onPress={() => {
                  const next = !extrasOpen;
                  setExtrasOpen(next);
                  if (next && !priceQuotes.length && !priceLoading) void loadPrices();
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: extrasOpen }}
                aria-expanded={extrasOpen}
              >
                <Text style={[styles.extrasToggleTxt, { flex: 1 }]}>{f.compare}</Text>
                <Icon name={extrasOpen ? 'chevron-up' : 'chevron-down'} size={20} />
              </Pressable>

              {extrasOpen && (
                <View style={styles.priceSearch} accessibilityLabel="Comparar precios">
                  <View style={styles.priceSearchHead}>
                    <Text style={styles.priceSearchTitle}>{f.otherStores}</Text>
                    <Pressable
                      onPress={() => void loadPrices()}
                      disabled={priceLoading || !name.trim()}
                      hitSlop={8}
                      accessibilityRole="button"
                      style={styles.linkBtn}
                    >
                      <Text style={[styles.link, (!name.trim() || priceLoading) && { color: colors.disabledText }]}>
                        {f.search}
                      </Text>
                    </Pressable>
                  </View>

                  {priceHint ? (
                    <Text style={styles.compareMine}>{f.myPurchase(priceHint)}</Text>
                  ) : null}

                  {priceLoading ? (
                    <View style={styles.priceLoading}>
                      <FeedbackIcon name="processing" size="alert" />
                      <ActivityIndicator color={colors.primary} />
                      <Text style={styles.muted}>{f.searching}</Text>
                    </View>
                  ) : (
                    <>
                      {priceQuotes.map((q) => {
                        const prefer = MASS_UNITS.has(unit)
                          ? unit === 'gr'
                            ? 'g'
                            : unit
                          : 'lb';
                        const hint = quoteUnitHint(q, unit);
                        const mine =
                          amountNum != null
                            ? unitPriceAs(amountNum, qty, unit, prefer)
                            : null;
                        let vs = '';
                        if (hint && mine != null) {
                          if (hint.per < mine) vs = ' · más barato';
                          else if (hint.per > mine) vs = ' · más caro';
                          else vs = ' · similar';
                        }
                        return (
                          <View
                            key={q.id}
                            style={[styles.quoteRow, q.status !== 'ok' && styles.quoteMissing]}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.quoteLabel}>{q.label}</Text>
                              {q.status === 'ok' && q.approx != null ? (
                                <>
                                  <Text style={styles.quoteApprox}>
                                    aprox. {formatCop(q.approx)}
                                    {hint ? ` · empaque ${hint.packLabel}` : ''}
                                  </Text>
                                  {hint ? (
                                    <Text style={styles.quoteUnit}>
                                      ≈ {hint.perLabel}
                                      {vs}
                                    </Text>
                                  ) : (
                                    <Text style={styles.muted}>
                                      No está claro el tamaño del empaque. No comparamos el precio por unidad.
                                    </Text>
                                  )}
                                </>
                              ) : (
                                <Text style={styles.muted}>{f.noAutomaticPrice}</Text>
                              )}
                            </View>
                            <View style={styles.quoteActions}>
                              {q.status === 'ok' && q.approx != null && (
                                <Pressable
                                  style={styles.useBtn}
                                  onPress={() => useApprox(q.approx)}
                                  accessibilityRole="button"
                                  accessibilityLabel={f.usePrice(q.label)}
                                >
                                  <Text style={styles.useBtnTxt}>{f.use}</Text>
                                </Pressable>
                              )}
                              <Pressable onPress={() => openInAppSearch(`${name} ${q.label}`)} hitSlop={6} accessibilityRole="button" accessibilityLabel={f.viewStore(q.label)} style={styles.linkBtn}>
                                <Text style={styles.link}>{q.status === 'ok' ? f.view : f.google}</Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}

                      {priceError ? <Text style={styles.fallback}>{priceError}</Text> : null}
                      <Pressable
                        style={styles.googleBtn}
                        onPress={() => openInAppSearch(name.trim())}
                        accessibilityRole="button"
                      >
                        <Text style={styles.googleBtnTxt}>{f.seePrices}</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              )}
            </ScrollView>

            {saveHint ? (
              <Text style={styles.saveError} accessibilityLiveRegion="polite">
                {saveHint}
              </Text>
            ) : null}

            <View style={styles.footer}>
              <Pressable
                onPress={() => {
                  void askConfirm({
                    title: 'Quitar producto',
                    message: `¿Quitar ${shownItem.name} del carrito?`,
                    confirmLabel: 'Quitar',
                    cancelLabel: 'Cancelar',
                    destructive: true,
                    icon: 'delete',
                  }).then((ok) => {
                    if (ok) onRemove(shownItem.id);
                  });
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={f.removeNamed(shownItem.name)}
                style={styles.removeBtn}
              >
                <Icon name="trash" size={18} color={colors.danger} />
                <Text style={styles.remove}>{f.remove}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.primary, pressed && (reduced ? { opacity: 0.9 } : { transform: [{ scale: motion.pressScale }] })]}
                onPress={save}
                accessibilityRole="button"
                accessibilityLabel={f.done}
              >
                <Text style={styles.primaryTxt}>{f.done}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>

      <InAppBrowser
        visible={browserOpen}
        query={browserQuery || name.trim() || 'producto'}
        photoDataUrl={photoDataUrl}
        title={name.trim() ? `Precios · ${name.trim()}` : 'Precios'}
        onClose={() => setBrowserOpen(false)}
        onUsePrice={(amount) => {
          useApprox(amount);
          setBrowserOpen(false);
        }}
      />
    </MotionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  sheetWrap: { justifyContent: 'flex-end', width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', maxHeight: '92%' },
  sheet: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    maxHeight: '100%',
    flexShrink: 1,
    paddingBottom: space.md,
    ...shadow.floatingNav,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.handle, marginTop: 10, marginBottom: 2 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.sm },
  eyebrow: { ...typography.caption, marginTop: 2 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.sm },
  photoBtn: {
    flex: 1,
    minHeight: 48,
    backgroundColor: colors.plan,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnTxt: { color: colors.onPlan, fontFamily: fonts.semibold, fontSize: 14, textAlign: 'center' },
  photoThumb: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.bg },
  body: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  nameInput: {
    ...field(),
    fontSize: 18,
    fontFamily: fonts.semibold,
    color: colors.text,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 48,
    marginBottom: space.md,
  },
  stepLabel: { ...typography.label, color: colors.text, marginBottom: space.sm, marginTop: space.sm },
  catRow: { gap: space.sm, paddingVertical: 2, paddingRight: space.lg },
  catChip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  catChipTxt: { fontSize: 13, color: colors.text, fontFamily: fonts.semibold },
  catChipTxtOn: { color: colors.primaryDark },
  wheelsRow: { flexDirection: 'row', gap: space.md, marginBottom: space.sm },
  wheelCol: { flex: 1, minWidth: 0 },
  qtyEditInput: {
    width: '90%',
    minHeight: 44,
    textAlign: 'center',
    fontSize: 24,
    fontFamily: fonts.extrabold,
    color: colors.text,
    paddingVertical: 6,
    backgroundColor: colors.transparent,
    fontVariant: ['tabular-nums'],
  },
  scaleHint: { ...typography.caption, marginBottom: space.sm },
  massBox: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.expiryAccent, borderRadius: radius.md, padding: space.md, marginBottom: space.md, gap: 6 },
  massTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  massBody: { ...typography.caption, color: colors.text },
  massActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  massBtnPrimary: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  massBtnPrimaryTxt: { color: colors.onPrimary, fontFamily: fonts.bold, fontSize: 13 },
  massBtnGhost: { borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: colors.borderStrong, minHeight: 44, justifyContent: 'center' },
  massBtnGhostTxt: { color: colors.text, fontFamily: fonts.semibold, fontSize: 13 },
  priceEquation: { marginTop: space.sm, fontSize: 14, fontFamily: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  priceModeRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm },
  priceModeChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  priceModeChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  priceModeChipTxt: { fontSize: 13, color: colors.secondary, fontFamily: fonts.semibold, textAlign: 'center' },
  priceModeChipTxtOn: { color: colors.primaryDark },
  priceBox: { ...field(), backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, marginTop: space.xs },
  priceLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  priceCurrency: { ...typography.amount, color: colors.secondary },
  priceInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 28, fontFamily: fonts.extrabold, color: colors.text, padding: 0, fontVariant: ['tabular-nums'] },
  unitPriceHint: { marginTop: space.xs, color: colors.secondary, fontFamily: fonts.medium, fontSize: 13 },
  unitPriceHintMuted: { marginTop: space.xs, color: colors.secondary, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  saveError: { marginHorizontal: space.lg, marginTop: space.sm, padding: space.sm, borderRadius: radius.sm, backgroundColor: colors.errorBg, color: colors.errorText, fontFamily: fonts.semibold, fontSize: 13 },
  disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  extrasToggle: { marginTop: space.md, minHeight: 48, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  extrasToggleTxt: { color: colors.text, fontFamily: fonts.semibold, fontSize: 14 },
  priceSearch: { marginTop: space.xs, gap: 10 },
  priceSearchHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  priceSearchTitle: { ...typography.label, color: colors.text, fontSize: 15, flexShrink: 1 },
  compareMine: { color: colors.onCompare, fontFamily: fonts.semibold, fontSize: 12, backgroundColor: colors.compareSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, overflow: 'hidden' },
  link: { color: colors.primaryDark, fontFamily: fonts.semibold, fontSize: 13 },
  linkBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  muted: { ...typography.caption, marginTop: space.xs },
  priceLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: space.sm },
  quoteRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  quoteMissing: { opacity: 1 },
  quoteLabel: { color: colors.text, fontFamily: fonts.bold },
  quoteApprox: { marginTop: 2, color: colors.text, fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] },
  quoteUnit: { marginTop: 2, color: colors.text, fontFamily: fonts.semibold, fontSize: 12 },
  quoteActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  useBtn: { backgroundColor: colors.plan, paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  useBtnTxt: { color: colors.onPlan, fontSize: 13, fontFamily: fonts.bold },
  fallback: { color: colors.secondary, fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  googleBtn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, paddingVertical: space.md, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  googleBtnTxt: { color: colors.text, fontFamily: fonts.bold },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.md, gap: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  removeBtn: { minHeight: 48, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill },
  remove: { color: colors.danger, fontFamily: fonts.semibold },
  primary: { flex: 1, minHeight: layout.primaryButtonHeight, paddingVertical: space.md, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow.primaryButton },
  primaryTxt: { color: colors.onPrimary, fontSize: 16, fontFamily: fonts.bold },
});
