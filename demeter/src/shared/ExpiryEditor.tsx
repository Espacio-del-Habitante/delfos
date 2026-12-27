import { createElement, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ExpiryBatch } from '../domain/planning';
import {
  daysUntilExpiry,
  expiryAssigned,
  expiryBatchAmounts,
  expiryDateFromParts,
  expiryDateParts,
  formatExpiryDate,
  localDate,
  parseExpiryDate,
  withExpiryStatus,
  type ExpiryDateParts,
  type ExpiryPurchase,
} from '../domain/expiry';
import { foodKey, parseDecimal } from '../domain/food';
import { formatEggQty, formatQty, formatUnit, uid } from './format';
import { Button } from './ui';
import { Choice, Field, Notice, planningStyles } from './planningUi';
import { colors, field, fonts, layout, radius, space, typography } from './theme';
import { Icon } from './icons';
import { uiCopy } from './uiCopy';

const c = uiCopy.expiry;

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
  const [open, setOpen] = useState<number | null>(null);
  const parts = expiryDateParts(value);
  const parsed = parseExpiryDate(value);
  const currentYear = Number(localDate().slice(0, 4));
  const years = Array.from({ length: 26 }, (_, i) => String(currentYear - 5 + i));
  if (parts[2] && !years.includes(parts[2])) {
    years.push(parts[2]);
    years.sort();
  }
  const labels = [c.day, c.month, c.year];
  const options: Array<Array<{ value: string; label: string }>> = [
    Array.from({ length: 31 }, (_, i) => {
      const v = String(i + 1).padStart(2, '0');
      return { value: v, label: v };
    }),
    c.months.map((label, i) => ({ value: String(i + 1).padStart(2, '0'), label })),
    years.map((v) => ({ value: v, label: v })),
  ];

  function select(i: number, next: string) {
    Keyboard.dismiss();
    const updated = [...parts] as ExpiryDateParts;
    updated[i] = next;
    onChange(expiryDateFromParts(updated));
    if (Platform.OS !== 'web') {
      const missing = updated.findIndex((p) => !p);
      setOpen(missing >= 0 ? missing : null);
    }
  }

  const complete = parts.every(Boolean);
  return (
    <View style={{ gap: space.xs, minWidth: 0 }}>
      <Text style={planningStyles.label}>{c.date} ({c.dateFormat})</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {labels.map((label, i) => {
          const selected = options[i].find((o) => o.value === parts[i]);
          const aria = c.datePartLabel(label, index + 1);
          return (
            <View key={label} style={{ flex: i === 0 ? 0.85 : 1.1, minWidth: 0, gap: space.xs }}>
              <Text style={planningStyles.muted}>{label}</Text>
              {Platform.OS === 'web' ? (
                createElement(
                  'select',
                  {
                    'aria-label': aria,
                    'aria-invalid': !!value && complete && !parsed,
                    value: parts[i],
                    onPointerDown: () => {
                      const el = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
                      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) el.blur();
                    },
                    onChange: (e: { target: { value: string } }) => select(i, e.target.value),
                    style: {
                      width: '100%',
                      minWidth: 0,
                      minHeight: layout.minTouchTarget,
                      borderRadius: radius.sm,
                      border: `1px solid ${colors.controlBorder}`,
                      backgroundColor: colors.surface,
                      color: colors.text,
                      fontFamily: fonts.medium,
                      fontSize: 16,
                      padding: '0 4px',
                      boxSizing: 'border-box',
                    },
                  },
                  createElement('option', { key: 'empty', value: '' }, '—'),
                  ...options[i].map((o) => createElement('option', { key: o.value, value: o.value }, o.label)),
                )
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${aria}: ${selected?.label || c.selectDate}`}
                  accessibilityState={{ expanded: open === i }}
                  onPress={() => {
                    Keyboard.dismiss();
                    setOpen(open === i ? null : i);
                  }}
                  style={[s.select, open === i && { borderColor: colors.plan }]}
                >
                  <Text style={planningStyles.body} numberOfLines={1}>{selected?.label || '—'}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      {Platform.OS !== 'web' && open !== null ? (
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={s.options}>
          <View style={planningStyles.row}>
            {options[open].map((o) => (
              <Choice
                key={o.value}
                compact
                tone="plan"
                label={o.label}
                accessibilityLabel={`${c.datePartLabel(labels[open], index + 1)}: ${o.label}`}
                selected={parts[open] === o.value}
                onPress={() => select(open, o.value)}
              />
            ))}
          </View>
        </ScrollView>
      ) : null}
      {parsed ? (
        <Text style={planningStyles.label} accessibilityLiveRegion="polite">{formatExpiryDate(parsed)}</Text>
      ) : value ? (
        <Text style={planningStyles.error} accessibilityLiveRegion="polite">
          {complete || !parts.some(Boolean) ? c.nonexistentDate : c.selectDate}
        </Text>
      ) : null}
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
  if (!Number.isFinite(pack) || pack <= 0) return null;
  const unit = purchase.packUnit || 'und';
  const content = pack * qty;
  if (unit === 'und' && foodKey(purchase.name || '').includes('huevo')) {
    return formatEggQty(content);
  }
  return formatQty(content, unit);
}

export function ExpiryAmounts({
  batch,
  purchase,
  batches,
}: {
  batch: ExpiryBatch;
  purchase: ExpiryPurchase;
  batches: readonly ExpiryBatch[];
}) {
  const amounts = expiryBatchAmounts(batch, purchase, batches);
  if (!amounts) return <Text style={planningStyles.muted}>{c.unknownAmount}</Text>;
  const f = (n: number) => formatQty(n, purchase.unit);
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

function BatchFields({
  batch,
  index,
  purchase,
  onChange,
  onRemove,
}: {
  batch: ExpiryBatch;
  index: number;
  purchase?: ExpiryPurchase;
  onChange: (batch: ExpiryBatch) => void;
  onRemove: () => void;
}) {
  const [qtyText, setQtyText] = useState(() => (batch.qty == null ? '' : String(batch.qty).replace('.', ',')));
  const emittedQty = useRef(batch.qty ?? null);

  useEffect(() => {
    if ((batch.qty ?? null) !== emittedQty.current) {
      emittedQty.current = batch.qty ?? null;
      setQtyText(batch.qty == null ? '' : String(batch.qty).replace('.', ','));
    }
  }, [batch.qty]);

  const n = index + 1;
  const unit = purchase ? formatUnit(purchase.unit, batch.qty ?? 2) : '';
  const content = purchase && batch.qty != null && batch.qty > 0 ? expiryPackContent(purchase, batch.qty) : null;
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
        label={purchase ? c.qtyWithUnit(formatUnit(purchase.unit, 2)) : c.qty}
        accessibilityLabel={purchase ? c.qtyWithUnitLabel(n, formatUnit(purchase.unit, 2)) : c.qtyLabel(n)}
        value={qtyText}
        numeric
        suffix={purchase ? unit : undefined}
        hint={content ? c.batchContent(content) : undefined}
        onChangeText={(text) => {
          setQtyText(text);
          const qty = text.trim() === '' ? null : (parseDecimal(text) ?? -1);
          emittedQty.current = qty;
          onChange({ ...batch, qty });
        }}
      />
      {batch.consumedQty ? (
        <ExpiryAmounts batch={batch} purchase={purchase || {}} batches={[batch]} />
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
  return (
    <View style={planningStyles.stack}>
      {purchase ? (
        <View style={{ gap: space.xs }}>
          <Text style={planningStyles.label}>
            {c.purchasedQty(Number.isFinite(purchased) ? formatQty(purchased, purchase.unit) : '—')}
          </Text>
          {content ? (
            <Text style={planningStyles.body}>
              {c.packContent(formatUnit(purchase.unit, 1), content)}
            </Text>
          ) : null}
          {value.length && Number.isFinite(purchased) ? (
            <Text style={planningStyles.muted}>
              {c.assigned(formatQty(assigned, purchase.unit))}
              {' · '}
              {c.unassigned(formatQty(Math.max(0, purchased - assigned), purchase.unit))}
            </Text>
          ) : null}
          {Number.isFinite(purchased) && assigned > purchased + 1e-8 ? (
            <Notice text={c.excess(formatQty(assigned, purchase.unit), formatQty(purchased, purchase.unit))} tone="warn" />
          ) : null}
        </View>
      ) : null}
      <Text style={s.hint}>{c.optionalHint}</Text>
      {value.map((batch, index) => (
        <BatchFields
          key={batch.id}
          batch={batch}
          index={index}
          purchase={purchase}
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
  select: { ...field(), minHeight: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs },
  options: { maxHeight: 220 },
});
