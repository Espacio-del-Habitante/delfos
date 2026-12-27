import { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { MotionModal } from '../../../shared/modalMotion';
import { colors, radius, space, field, type, card } from '../../../shared/theme';
import { categoryMeta, mergeCategories } from '../../../domain/categories';
import {
  UNITS,
  convertQty,
  unitPriceAs,
  inferPackFromText,
  suggestMassCoerce,
} from '../../../domain/units';
import { formatCop, formatQty } from '../../../shared/format';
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
import { normalizeExpiryBatches } from '../../../domain/expiry';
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
  if (u === 'lt' || u === 'l') return 'litro';
  if (u === 'gr' || u === 'g') return 'gramo';
  if (u === 'kg') return 'kilo';
  if (u === 'lb') return 'libra';
  if (u === 'ml') return 'mililitro';
  if (u === 'und') return 'unidad';
  if (u === 'paq') return 'paquete';
  return u || 'unidad';
}

function normalizeQty(n: number) {
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 1000) / 1000;
}

function formatQtyText(n: number) {
  const q = normalizeQty(n);
  if (q == null) return '';
  return q.toLocaleString('es-CO', { maximumFractionDigits: 3 });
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
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [qtyText, setQtyText] = useState('1');
  const [unit, setUnit] = useState('und');
  const [category, setCategory] = useState('otros');
  const [amountDigits, setAmountDigits] = useState('');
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

  useEffect(() => {
    if (!item || !visible) return;
    setExpiryBatches(item.expiryBatches || []);
    setExpiryOpen(false);
  }, [item, visible]);

  useEffect(() => subscribe(() => setCatTick((n) => n + 1)), []);

  useEffect(() => {
    if (!item) return;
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
  }, [item]);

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

  function onAmountType(t: string) {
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
    setPriceMode(next);
    if (next === 'unit' && unitRateRef.current != null) {
      setUnitDigits(String(Math.round(unitRateRef.current)));
    }
  }

  function onUnitWheel(i: number) {
    const next = UNITS[i]?.id || 'und';
    if (next === unit) return;
    setMassDecision(null);
    setMassPrompt(null);
    const converted = convertQty(qty, unit, next);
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
    } else if (unitRateRef.current != null) {
      // und↔paq / masa↔volumen: conservamos precio unitario y recalculamos total.
      syncTotalFromRate(qty, unitRateRef.current);
    }
    setUnit(next);
  }

  function save() {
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
    if (expiryChanged || expiryBatches.length > 0) {
      try {
        checkedExpiry = normalizeExpiryBatches(expiryBatches);
      } catch (e) {
        setExpiryOpen(true);
        setSaveHint(e instanceof Error ? e.message : uiCopy.expiry.invalidBatch);
        return;
      }
    }
    onSave({
      ...(checkedExpiry !== undefined ? { expiryBatches: checkedExpiry } : {}),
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
        setPriceError('No hallé precios solos. Ábrelo en Google aquí mismito.');
      }
    } catch {
      setPriceQuotes([]);
      setPriceError('La búsqueda se trabó. Ábrelo en Google aquí mismito.');
      setGoogleUrl(googlePriceUrl(q));
    } finally {
      setPriceLoading(false);
    }
  }

  function useApprox(approx: number | null) {
    if (approx == null) return;
    const digits = String(Math.round(approx));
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
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrap}
        >
          <View style={styles.sheet}>
            <View style={styles.grabber} />

            <View style={styles.topBar}>
              <Text style={styles.eyebrow}>
                {meta.emoji}  {meta.label}
              </Text>
              <Pressable
                onPress={onClose}
                hitSlop={12}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.closeTxt}>×</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={setName}
                placeholder="Producto"
                placeholderTextColor={colors.muted}
                autoCapitalize="sentences"
              />

              <Text style={styles.stepLabel}>Categoría</Text>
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
                    >
                      <Text style={[styles.catChipTxt, on && styles.catChipTxtOn]}>
                        {c.emoji} {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.wheelsRow}>
                <View style={styles.wheelCol}>
                  <Text style={styles.stepLabel}>Cantidad</Text>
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
                  <Text style={styles.stepLabel}>Unidad</Text>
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
                  Como en báscula: 3 decimales (ej. 1,055 {unit})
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

              <Text style={styles.stepLabel}>Precio</Text>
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
                    Por {unitLabel}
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
                    Total
                  </Text>
                </Pressable>
              </View>
              <View style={styles.priceBox}>
                <Text style={styles.priceCurrency}>$</Text>
                {priceMode === 'unit' ? (
                  <TextInput
                    style={styles.priceInput}
                    value={unitPriceDisplay}
                    onChangeText={onUnitPriceType}
                    keyboardType="number-pad"
                    placeholder={`precio por ${unitLabel}`}
                    placeholderTextColor={colors.placeholder}
                    accessibilityLabel={`Precio por ${unitLabel}`}
                  />
                ) : (
                  <TextInput
                    style={styles.priceInput}
                    value={amountDisplay}
                    onChangeText={onAmountType}
                    keyboardType="number-pad"
                    placeholder="total pagado"
                    placeholderTextColor={colors.placeholder}
                    accessibilityLabel="Precio total"
                  />
                )}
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
                      ? `Escribe cuánto vale 1 ${unitLabel}. El total sale de cantidad por precio.`
                      : 'Escribe el total pagado. Si cambias la cantidad, recalculamos.'}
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
                  style={{ minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={styles.stepLabel}>
                    {expiryOpen ? '▾' : '▸'}  {uiCopy.expiry.optional}
                    {expiryBatches.length ? ` · ${uiCopy.expiry.summary(expiryBatches.length)}` : ''}
                  </Text>
                </Pressable>
                {expiryOpen ? <ExpiryEditor value={expiryBatches} onChange={setExpiryBatches} /> : null}
              </View>

              <View style={styles.photoRow}>
                <Pressable
                  style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.85 }]}
                  onPress={() => void onPhotoAndSearch()}
                >
                  <Text style={styles.photoBtnTxt}>
                    {photoDataUrl ? 'Tomar otra foto y buscar' : 'Foto y buscar precios'}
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
              >
                <Text style={styles.extrasToggleTxt}>
                    {extrasOpen ? '▾' : '▸'}  Comparar precios en tiendas
                </Text>
              </Pressable>

              {extrasOpen && (
                <View style={styles.priceSearch} accessibilityLabel="Comparar precios">
                  <View style={styles.priceSearchHead}>
                    <Text style={styles.priceSearchTitle}>Precios en otras tiendas</Text>
                    <Pressable
                      onPress={() => void loadPrices()}
                      disabled={priceLoading || !name.trim()}
                      hitSlop={8}
                    >
                      <Text style={[styles.link, (!name.trim() || priceLoading) && { opacity: 0.4 }]}>
                        Buscar
                      </Text>
                    </Pressable>
                  </View>

                  {priceHint ? (
                    <Text style={styles.compareMine}>Tu compra · {priceHint}</Text>
                  ) : null}

                  {priceLoading ? (
                    <View style={styles.priceLoading}>
                      <ActivityIndicator color={colors.primary} />
                      <Text style={styles.muted}>Buscando…</Text>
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
                                <Text style={styles.muted}>Sin precio automático</Text>
                              )}
                            </View>
                            <View style={styles.quoteActions}>
                              {q.status === 'ok' && q.approx != null && (
                                <Pressable
                                  style={styles.useBtn}
                                  onPress={() => useApprox(q.approx)}
                                >
                                  <Text style={styles.useBtnTxt}>Usar</Text>
                                </Pressable>
                              )}
                              <Pressable onPress={() => openInAppSearch(`${name} ${q.label}`)} hitSlop={6}>
                                <Text style={styles.link}>{q.status === 'ok' ? 'Ver' : 'Google'}</Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}

                      {priceError ? <Text style={styles.fallback}>{priceError}</Text> : null}
                      <Pressable
                        style={styles.googleBtn}
                        onPress={() => openInAppSearch(name.trim())}
                      >
                        <Text style={styles.googleBtnTxt}>Ver precios aquí</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              )}
            </ScrollView>

            {saveHint ? (
              <Text style={styles.unitPriceHint} accessibilityLiveRegion="polite">
                {saveHint}
              </Text>
            ) : null}

            <View style={styles.footer}>
              <Pressable
                onPress={() => {
                  if (Platform.OS === 'web') {
                    if (typeof window === 'undefined' || window.confirm(`¿Quitar ${shownItem.name} del carrito?`)) {
                      onRemove(shownItem.id);
                    }
                    return;
                  }
                  Alert.alert('Quitar producto', `¿Quitar ${shownItem.name} del carrito?`, [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Quitar', style: 'destructive', onPress: () => onRemove(shownItem.id) },
                  ]);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${shownItem.name}`}
              >
                <Text style={styles.remove}>Quitar</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.primary, pressed && { transform: [{ scale: 0.97 }] }]}
                onPress={save}
              >
                <Text style={styles.primaryTxt}>Listo</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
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
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
  },
  sheetWrap: { justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '90%',
    paddingBottom: space.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.handle,
    marginTop: 10,
    marginBottom: 2,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: 4,
  },
  eyebrow: {
    color: colors.primary,
    fontWeight: '600',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  closeTxt: { fontSize: 22, color: colors.muted, lineHeight: 24 },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: space.md,
  },
  photoBtn: {
    flex: 1,
    ...field(),
    backgroundColor: colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  photoBtnTxt: {
    color: colors.text,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  photoThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.bg,
  },
  body: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  },
  nameInput: {
    fontSize: 32,
    fontWeight: '800',
    fontFamily: 'Inter_800ExtraBold',
    color: colors.text,
    letterSpacing: -0.8,
    paddingVertical: 8,
    marginBottom: space.sm,
  },
  stepLabel: {
    ...type.label,
    marginBottom: 8,
    marginTop: 4,
  },
  catRow: { gap: 8, paddingVertical: 2, paddingRight: 16 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catChipOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  catChipTxt: {
    fontSize: 13,
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
  },
  catChipTxtOn: { color: colors.primaryDark },
  wheelsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: space.sm,
  },
  wheelCol: { flex: 1 },
  qtyEditInput: {
    width: '80%',
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    fontFamily: 'Inter_800ExtraBold',
    color: colors.text,
    paddingVertical: 6,
    backgroundColor: 'transparent',
  },
  scaleHint: {
    ...type.label,
    marginBottom: space.sm,
    color: colors.muted,
  },
  massBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    padding: 12,
    marginBottom: space.md,
    gap: 6,
  },
  massTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.primaryDark,
  },
  massBody: { ...type.label, color: colors.text },
  massActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  massBtnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  massBtnPrimaryTxt: {
    color: colors.surface,
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
  },
  massBtnGhost: {
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  massBtnGhostTxt: {
    color: colors.muted,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  priceEquation: {
    marginTop: 8,
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: colors.primaryDark,
  },
  priceModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  priceModeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  priceModeChipOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryLine,
  },
  priceModeChipTxt: {
    fontSize: 13,
    color: colors.muted,
    fontFamily: 'Inter_600SemiBold',
  },
  priceModeChipTxtOn: {
    color: colors.primary,
  },
  priceBox: {
    ...field(),
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    paddingHorizontal: 18,
    paddingVertical: 18,
    minHeight: 88,
    justifyContent: 'center',
    marginTop: 4,
  },
  priceCurrency: {
    ...type.label,
    marginBottom: 4,
  },
  priceInput: {
    fontSize: 36,
    fontWeight: '800',
    fontFamily: 'Inter_800ExtraBold',
    color: colors.text,
    letterSpacing: -1,
    padding: 0,
  },
  unitPriceHint: {
    marginTop: 8,
    color: colors.primary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  unitPriceHintMuted: {
    marginTop: 8,
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  extrasToggle: { marginTop: space.md, paddingVertical: 8 },
  extrasToggleTxt: {
    color: colors.text,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  priceSearch: {
    ...card(),
    padding: space.md,
    marginTop: 4,
    gap: 10,
  },
  priceSearchHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceSearchTitle: {
    ...type.title,
    fontSize: 15,
  },
  compareMine: {
    color: colors.primaryDark,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: 'hidden',
  },
  link: { color: colors.primary, fontWeight: '600', fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  muted: { color: colors.muted, fontSize: 12, marginTop: 4, fontFamily: 'Inter_400Regular' },
  priceLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  quoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  quoteMissing: { opacity: 0.85 },
  quoteLabel: { fontWeight: '700', color: colors.text, fontFamily: 'Inter_700Bold' },
  quoteApprox: {
    marginTop: 2,
    color: colors.primary,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  quoteUnit: {
    marginTop: 2,
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  quoteActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  useBtn: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  useBtnTxt: { color: colors.primary, fontWeight: '700', fontSize: 12, fontFamily: 'Inter_700Bold' },
  fallback: { color: colors.muted, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
  googleBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  googleBtnTxt: { color: colors.surface, fontWeight: '700', fontFamily: 'Inter_700Bold' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: 12,
  },
  remove: {
    color: colors.danger,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  primary: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 4,
  },
  primaryTxt: {
    color: colors.surface,
    fontWeight: '700',
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
});
