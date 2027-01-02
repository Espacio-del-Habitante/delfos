import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { ExpiryBatch } from '../../../domain/planning';
import { normalizeExpiryBatches, rebaseExpiryBatches, validateExpiryPurchase } from '../../../domain/expiry';
import { parseDecimal, parseMoney } from '../../../domain/food';
import { categorizeProduct } from '../../../domain/categories';
import { mergeTarget } from '../../../domain/productEntry';
import { interpret } from '../../../services/productEntry';
import { UNITS } from '../../../domain/units';
import {
  addItem,
  nameKey,
  getActiveTrip,
  getState,
  startTrip,
  updateItem,
} from '../../../services/store';
import { ExpiryEditor } from '../../../shared/ExpiryEditor';
import { Button } from '../../../shared/ui';
import { Choice, FeaturePage, Field, Notice, planningStyles } from '../../../shared/planningUi';
import { formatUnit, uid } from '../../../shared/format';
import { colors, space, typography } from '../../../shared/theme';
import { friendlyError } from '../../../shared/appError';
import { showAlert } from '../../../shared/alerts';
import { uiCopy } from '../../../shared/uiCopy';

const c = uiCopy.expiry;

function initial(text: string) {
  const parsed = text.trim() ? interpret(text) : null;
  if (parsed && 'item' in parsed && parsed.item && parsed.intent === 'add') {
    return {
      name: parsed.item.name,
      qty: String(parsed.item.qty).replace('.', ','),
      unit: parsed.item.unit,
      price: parsed.item.amount != null ? String(parsed.item.amount) : '',
      packQty: parsed.item.packQty,
      packUnit: parsed.item.packUnit,
      expiry: parsed.item.expiryDate || '',
    };
  }
  return { name: text.trim(), qty: '1', unit: 'und', price: '', packQty: undefined, packUnit: undefined, expiry: '' };
}

export function ExpiryAddProduct({
  initialText = '',
  onDone,
  onCancel,
  onDirtyChange,
}: {
  initialText?: string;
  onDone: () => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [start] = useState(() => initial(initialText));
  const [name, setName] = useState(start.name);
  const [qty, setQty] = useState(start.qty);
  const [unit, setUnit] = useState(start.unit);
  const [price, setPrice] = useState(start.price);
  const [batches, setBatches] = useState<ExpiryBatch[]>(() =>
    initialText !== undefined && start.name
      ? [{ id: uid('lote'), date: start.expiry, qty: null, status: 'available' }]
      : [],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  // El contenido dictado solo describe la unidad con la que se abrió el formulario.
  const packFor = (u: string) => (u === start.unit && start.packQty ? { packQty: start.packQty, packUnit: start.packUnit } : { packQty: null, packUnit: null });
  const pack = packFor(unit);
  const findMatch = (n: string) => mergeTarget(getActiveTrip()?.items || [], { name: n, qty: 1, unit, amount: null, category: '', packQty: pack.packQty ?? undefined, packUnit: pack.packUnit ?? undefined }, nameKey);
  const existing = findMatch(name);
  const changeUnit = (next: string) => {
    const q = parseDecimal(qty) ?? 0;
    setBatches((list) => rebaseExpiryBatches(list, { name, qty: q, unit, ...pack }, { name, qty: q, unit: next, ...packFor(next) }));
    setUnit(next);
  };

  const dirty =
    name !== start.name ||
    qty !== start.qty ||
    unit !== start.unit ||
    price !== start.price ||
    batches.some((b) => b.date !== start.expiry || b.qty != null);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function save() {
    if (lock.current) return;
    setError(null);
    try {
      const product = name.trim();
      if (!product) throw new Error(c.nameRequired);
      const quantity = parseDecimal(qty);
      if (quantity == null) throw new Error(c.qtyRequired);
      const amount = price.trim() ? parseMoney(price) : null;
      if (price.trim() && amount == null) throw new Error(c.invalidPrice);
      const checked = normalizeExpiryBatches(
        batches.filter((b) => b.date.trim() !== '' || b.qty != null),
      );
      validateExpiryPurchase({ qty: quantity, unit }, checked);
      const existingMatch = findMatch(product);
      if (existingMatch && (existingMatch.unit || 'und') === unit && checked.length) {
        validateExpiryPurchase(
          { qty: Number(existingMatch.qty) + quantity, unit },
          [...(existingMatch.expiryBatches || []), ...checked],
          { purchase: existingMatch, batches: existingMatch.expiryBatches },
        );
      }
      lock.current = true;
      setSaving(true);
      const current = getActiveTrip();
      if (!current || current.status === 'closed') {
        await startTrip({ budget: getState().settings.budgetDefault });
      }
      const match = findMatch(product);
      if (match && (match.unit || 'und') === unit) {
        await updateItem(match.id, {
          qty: Number(match.qty) + quantity,
          amount:
            amount != null && match.amount != null
              ? Number(match.amount) + amount
              : amount ?? match.amount,
          ...(checked.length ? { expiryBatches: [...(match.expiryBatches || []), ...checked] } : {}),
        });
      } else {
        await addItem({
          name: product,
          qty: quantity,
          unit,
          amount,
          category: categorizeProduct(product),
          ...pack,
          ...(checked.length ? { expiryBatches: checked } : {}),
        });
      }
      onDirtyChange?.(false);
      onDone();
    } catch (e) {
      setError(friendlyError(e, c.error));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <Text style={planningStyles.body}>{c.addNewHint}</Text>
      <View style={[planningStyles.card, { padding: space.lg, gap: space.md }]}>
        <Text style={typography.section} accessibilityRole="header">{c.productDetails}</Text>
        <Field label={c.productName} value={name} onChangeText={setName} />
        {existing ? <Notice text={c.duplicate} /> : null}
        <Field
          label={c.productQty}
          value={qty}
          onChangeText={setQty}
          numeric
          suffix={formatUnit(unit, parseDecimal(qty) ?? 2)}
        />
        <Text style={planningStyles.label}>{c.productUnit}</Text>
        <View style={planningStyles.row}>
          {UNITS.map((u) => (
            <Choice
              key={u.id}
              compact
              tone="plan"
              label={u.label}
              accessibilityLabel={`${c.productUnit}: ${u.label}`}
              selected={unit === u.id}
              onPress={() => changeUnit(u.id)}
            />
          ))}
        </View>
        <Field label={c.price} value={price} onChangeText={setPrice} numeric />
      </View>
      <View style={[planningStyles.card, { padding: space.lg, gap: space.md }]}>
        <Text style={typography.section} accessibilityRole="header">{c.optional}</Text>
        <ExpiryEditor
          value={batches}
          onChange={setBatches}
          purchase={{
            name,
            qty: parseDecimal(qty) ?? 0,
            unit,
            packQty: pack.packQty ?? existing?.packQty ?? null,
            packUnit: pack.packUnit ?? existing?.packUnit ?? null,
          }}
        />
        <Text style={planningStyles.muted}>{c.safety}</Text>
      </View>
      {error ? <Notice text={error} tone="error" /> : null}
      <Button label={saving ? c.saving : c.addToCart} onPress={() => void save()} disabled={saving} wrap />
      <Button label={c.cancel} variant="ghost" onPress={onCancel} disabled={saving} />
    </View>
  );
}

export function UnsavedExpiry({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <View style={[planningStyles.card, { padding: space.lg, gap: space.md, borderColor: colors.expiryAccent }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={typography.section} accessibilityRole="header">{c.unsaved}</Text>
      <Text style={planningStyles.body}>{c.discardChanges}</Text>
      <Button label={c.stay} onPress={onStay} />
      <Button label={c.leave} variant="danger" onPress={onLeave} />
    </View>
  );
}

/** Hoja que abre la barra de escritura de Mercado. */
export function ExpiryAddSheet({
  visible,
  initialText,
  onClose,
  onAdded,
}: {
  visible: boolean;
  initialText: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!visible) {
      setDirty(false);
      setConfirm(false);
    }
  }, [visible]);

  function close() {
    if (dirty) setConfirm(true);
    else onClose();
  }

  return (
    <FeaturePage visible={visible} title={c.addProductTitle} onClose={close}>
      {visible ? (
        <>
          {confirm ? (
            <UnsavedExpiry onStay={() => setConfirm(false)} onLeave={onClose} />
          ) : null}
          <ExpiryAddProduct
            initialText={initialText}
            onDirtyChange={setDirty}
            onCancel={close}
            onDone={() => {
              onAdded();
              showAlert(c.added, 'info', 'expiry');
            }}
          />
        </>
      ) : null}
    </FeaturePage>
  );
}
