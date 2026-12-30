import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExpiryBatch } from '../domain/planning';
import {
  daysUntilExpiry,
  expiryAssigned,
  expiryBatchAmounts,
  expiryContentPerPack,
  expiryScale,
  formatExpiryDate,
  isEggPurchase,
  legacyContentBatches,
  parseExpiryDate,
  withExpiryStatus,
  type ExpiryPurchase,
  type ExpiryScale,
} from '../domain/expiry';
import { parseDecimal } from '../domain/food';
import { isMeasuredUnit } from '../domain/productModel';
import { formatEggQty, formatQty, formatUnit, uid } from './format';
import { Button } from './ui';
import { Choice, Field, Notice, planningStyles } from './planningUi';
import { colors, fonts, layout, radius, space, typography } from './theme';
import { Icon } from './icons';
import { uiCopy } from './uiCopy';
import { uxCopy } from './copy/ux';
import { DateField } from './DateField';

const c = uiCopy.expiry;
const u = uxCopy.batches;

function DateSelector({
  value,
  index,
  active,
  onChange,
}: {
  value: string;
  index: number;
  active: boolean;
  onChange: (date: string) => void;
}) {
  const parsed = parseExpiryDate(value);
  return (
    <View style={{ gap: space.xs, minWidth: 0 }}>
      <DateField
        label={`${c.date} (${c.dateFormat})`}
        accessibilityLabel={uxCopy.date.batch(index + 1)}
        partLabel={(part) => c.datePartLabel(part, index + 1)}
        value={parsed || ''}
        onChange={onChange}
        error={value && !parsed ? c.nonexistentDate : null}
      />
      {parsed && active && daysUntilExpiry(parsed) < 0 ? (
        <Text style={planningStyles.error} accessibilityLiveRegion="polite">
          {c.pastDate(formatExpiryDate(parsed))}
        </Text>
      ) : null}
    </View>
  );
}

export function expiryPackContent(purchase: ExpiryPurchase, qty = 1): string | null {
  const pack = Number(purchase.packQty);
  if (!Number.isFinite(pack) || pack <= 0 || isMeasuredUnit(purchase.unit)) return null;
  const unit = purchase.packUnit || 'und';
  const content = pack * qty;
  if (unit === 'und' && isEggPurchase(purchase)) {
    return formatEggQty(content);
  }
  return formatQty(content, unit);
}

/** Cantidad comprada con su contenido total cuando se cuenta por unidades. */
export function expiryPurchased(purchase: ExpiryPurchase, batches: readonly ExpiryBatch[] = []) {
  const packs = formatQty(purchase.qty, purchase.unit);
  const scale = expiryScale(purchase, batches);
  return scale.content ? u.withContent(packs, scale.format(Number(purchase.qty))) : packs;
}

export function ExpiryAmounts({
  batch,
  purchase,
  batches,
  scale,
}: {
  batch: ExpiryBatch;
  purchase: ExpiryPurchase;
  batches: readonly ExpiryBatch[];
  scale?: ExpiryScale;
}) {
  const amounts = expiryBatchAmounts(batch, purchase, batches);
  if (!amounts) return <Text style={planningStyles.muted}>{c.unknownAmount}</Text>;
  const f = (scale || expiryScale(purchase, batches)).format;
  return (
    <Text style={planningStyles.muted}>
      {[
        c.original(f(amounts.original)),
        c.consumedAmount(f(amounts.consumed)),
        c.availableAmount(f(amounts.available)),
        ...(batch.status === 'discarded' && amounts.remaining > 0 ? [c.discardedAmount(f(amounts.remaining))] : []),
        ...(batch.status === 'untracked' && amounts.remaining > 0 ? [c.archivedAmount(f(amounts.remaining))] : []),
      ].join(' · ')}
    </Text>
  );
}

/** Filtro violeta con texto blanco. */
export function FilterChip({ label, accessibilityLabel, selected, onPress }: {
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && { opacity: 0.8 }]}
    >
      {selected ? <Icon name="check" size={16} color={colors.onPlan} /> : null}
      <Text style={[s.chipText, selected && { color: colors.onPlan }]}>{label}</Text>
    </Pressable>
  );
}

const qtyInput = (qty: number | null | undefined, scale: ExpiryScale) =>
  qty == null ? '' : String(scale.show(qty)).replace('.', ',');

function BatchFields({
  batch,
  index,
  purchase,
  scale,
  onChange,
  onRemove,
}: {
  batch: ExpiryBatch;
  index: number;
  purchase?: ExpiryPurchase;
  scale: ExpiryScale;
  onChange: (batch: ExpiryBatch) => void;
  onRemove: () => void;
}) {
  const [qtyText, setQtyText] = useState(() => qtyInput(batch.qty, scale));
  const emitted = useRef(batch.qty ?? null);

  useEffect(() => {
    if ((batch.qty ?? null) !== emitted.current) {
      emitted.current = batch.qty ?? null;
      setQtyText(qtyInput(batch.qty, scale));
    }
  }, [batch.qty, scale]);

  const n = index + 1;
  const valid = batch.qty != null && batch.qty > 0;
  const unit = scale.unit(valid ? scale.show(batch.qty!) : 2);
  const content = purchase && valid ? expiryPackContent(purchase, batch.qty!) : null;
  const hint = scale.content && valid
    ? u.equivalent(formatQty(batch.qty, purchase?.unit))
    : content ? c.batchContent(content) : undefined;
  return (
    <View style={s.batch}>
      <View style={planningStyles.between}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="calendar" size={18} color={colors.plan} />
          <Text style={s.batchTitle}>{c.batch(n)}</Text>
        </View>
        <Button
          label={c.removeBatch}
          accessibilityLabel={c.removeBatchLabel(n)}
          variant="ghost"
          onPress={onRemove}
        />
      </View>
      <DateSelector
        value={batch.date}
        index={index}
        active={batch.status === 'available'}
        onChange={(date) => onChange({ ...batch, date })}
      />
      <Field
        label={purchase ? c.qtyWithUnit(scale.unit()) : c.qty}
        accessibilityLabel={purchase ? c.qtyWithUnitLabel(n, scale.unit()) : c.qtyLabel(n)}
        value={qtyText}
        numeric
        suffix={purchase ? unit : undefined}
        hint={hint}
        onChangeText={(text) => {
          setQtyText(text);
          const typed = parseDecimal(text);
          const qty = text.trim() === '' ? null : typed == null ? -1 : scale.store(typed);
          emitted.current = qty;
          onChange({ ...batch, qty });
        }}
      />
      {batch.consumedQty ? (
        <ExpiryAmounts batch={batch} purchase={purchase || {}} batches={[batch]} scale={scale} />
      ) : null}
      <Text style={planningStyles.label}>{c.status}</Text>
      <View style={[planningStyles.row, { gap: space.sm }]}>
        {(Object.keys(c.statuses) as ExpiryBatch['status'][]).map((status) => (
          <Choice
            key={status}
            compact
            label={c.statuses[status]}
            accessibilityLabel={c.statusLabel(n, c.statuses[status])}
            selected={batch.status === status}
            tone="brand"
            onPress={() => onChange(withExpiryStatus(batch, status))}
          />
        ))}
      </View>
    </View>
  );
}

export function ExpiryEditor({
  value,
  onChange,
  purchase,
}: {
  value: ExpiryBatch[];
  onChange: (value: ExpiryBatch[]) => void;
  purchase?: ExpiryPurchase;
}) {
  const assigned = expiryAssigned(value);
  const purchased = Number(purchase?.qty);
  const content = purchase ? expiryPackContent(purchase) : null;
  // Se decide al abrir: escribir de más no debe cambiar la unidad del campo.
  const [preferContent, setPreferContent] = useState(() => !(purchased > 0 && assigned > purchased + 1e-8));
  const scale = expiryScale(purchase || {}, [], preferContent);
  const per = purchase ? expiryContentPerPack(purchase) : null;
  const legacy = purchase && !preferContent ? legacyContentBatches(purchase, value) : null;
  const contentUnit = per ? expiryScale(purchase!).unit() : '';
  return (
    <View style={planningStyles.stack}>
      {purchase ? (
        <View style={{ gap: space.xs }}>
          <Text style={planningStyles.label}>
            {c.purchasedQty(Number.isFinite(purchased) ? expiryPurchased(purchase) : '—')}
          </Text>
          {content ? (
            <Text style={planningStyles.body}>
              {c.packContent(formatUnit(purchase.unit, 1), content)}
            </Text>
          ) : null}
          {per ? (
            <View style={{ gap: space.xs, marginVertical: space.xs }}>
              <Text style={planningStyles.label}>{u.countIn}</Text>
              <View style={[planningStyles.row, { gap: space.sm }]} accessibilityRole="radiogroup" accessibilityLabel={u.countIn}>
                {[contentUnit, formatUnit(purchase.unit, 2)].map((label, i) => (
                  <FilterChip
                    key={label}
                    label={label}
                    accessibilityLabel={u.countInLabel(label)}
                    selected={preferContent === (i === 0)}
                    onPress={() => setPreferContent(i === 0)}
                  />
                ))}
              </View>
            </View>
          ) : null}
          {value.length && Number.isFinite(purchased) ? (
            <Text style={planningStyles.muted}>
              {c.assigned(scale.format(assigned))}
              {' · '}
              {c.unassigned(scale.format(Math.max(0, purchased - assigned)))}
            </Text>
          ) : null}
          {Number.isFinite(purchased) && assigned > purchased + 1e-8 ? (
            <Notice text={c.excess(scale.format(assigned), scale.format(purchased))} tone="warn" />
          ) : null}
          {legacy ? (
            <View style={planningStyles.stack}>
              <Text style={planningStyles.body}>{u.legacy(contentUnit)}</Text>
              <Button
                label={u.legacyFix(contentUnit)}
                variant="plan"
                wrap
                onPress={() => {
                  onChange(legacy);
                  setPreferContent(true);
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <Text style={s.hint}>{c.optionalHint}</Text>
      {value.map((batch, index) => (
        <BatchFields
          key={`${batch.id}:${scale.per}`}
          batch={batch}
          index={index}
          purchase={purchase}
          scale={scale}
          onChange={(next) => onChange(value.map((b) => (b.id === batch.id ? next : b)))}
          onRemove={() => onChange(value.filter((b) => b.id !== batch.id))}
        />
      ))}
      <Button
        label={value.length ? c.addBatch : c.addFirst}
        variant="secondary"
        wrap
        onPress={() => {
          Keyboard.dismiss();
          onChange([...value, { id: uid('lote'), date: '', qty: null, status: 'available' }]);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  batch: {
    gap: space.md,
    paddingTop: space.md,
    paddingBottom: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    minWidth: 0,
  },
  batchTitle: { ...typography.body, fontFamily: fonts.bold, color: colors.text },
  hint: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.secondary },
  chip: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, flexShrink: 1 },
});
