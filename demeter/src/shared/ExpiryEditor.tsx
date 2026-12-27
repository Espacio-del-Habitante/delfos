import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ExpiryBatch } from '../domain/planning';
import { formatExpiryDate, parseExpiryDate } from '../domain/expiry';
import { parseDecimal } from '../domain/food';
import { uid } from './format';
import { Button } from './ui';
import { Choice, Field, planningStyles } from './planningUi';
import { colors, fonts, space, typography } from './theme';
import { Icon } from './icons';
import { uiCopy } from './uiCopy';

const c = uiCopy.expiry;

function BatchFields({
  batch,
  index,
  onChange,
  onRemove,
}: {
  batch: ExpiryBatch;
  index: number;
  onChange: (batch: ExpiryBatch) => void;
  onRemove: () => void;
}) {
  const [dateText, setDateText] = useState(() => formatExpiryDate(batch.date));
  const [qtyText, setQtyText] = useState(() => (batch.qty == null ? '' : String(batch.qty).replace('.', ',')));
  const emittedDate = useRef(batch.date);
  const emittedQty = useRef(batch.qty ?? null);

  useEffect(() => {
    if (batch.date !== emittedDate.current) {
      emittedDate.current = batch.date;
      setDateText(formatExpiryDate(batch.date));
    }
    if ((batch.qty ?? null) !== emittedQty.current) {
      emittedQty.current = batch.qty ?? null;
      setQtyText(batch.qty == null ? '' : String(batch.qty).replace('.', ','));
    }
  }, [batch.date, batch.qty]);

  const n = index + 1;
  return (
    <View style={s.batch}>
      <View style={planningStyles.between}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="calendar" size={18} color={colors.expiry} />
          <Text style={s.batchTitle}>{c.batch(n)}</Text>
        </View>
        <Button
          label={c.removeBatch}
          accessibilityLabel={c.removeBatchLabel(n)}
          variant="ghost"
          onPress={onRemove}
        />
      </View>
      <Field
        label={c.date}
        accessibilityLabel={c.dateLabel(n)}
        value={dateText}
        placeholder={c.datePlaceholder}
        onChangeText={(text) => {
          setDateText(text);
          const date = parseExpiryDate(text) || text;
          emittedDate.current = date;
          onChange({ ...batch, date });
        }}
      />
      <Field
        label={c.qty}
        accessibilityLabel={c.qtyLabel(n)}
        value={qtyText}
        numeric
        onChangeText={(text) => {
          setQtyText(text);
          const qty = text.trim() === '' ? null : (parseDecimal(text) ?? -1);
          emittedQty.current = qty;
          onChange({ ...batch, qty });
        }}
      />
      <Text style={planningStyles.label}>{c.status}</Text>
      <View style={[planningStyles.row, { gap: space.sm }]}>
        {(Object.keys(c.statuses) as ExpiryBatch['status'][]).map((status) => (
          <Choice
            key={status}
            compact
            label={c.statuses[status]}
            accessibilityLabel={c.statusLabel(n, c.statuses[status])}
            selected={batch.status === status}
            tone="expiry"
            onPress={() => onChange({ ...batch, status })}
          />
        ))}
      </View>
    </View>
  );
}

export function ExpiryEditor({
  value,
  onChange,
}: {
  value: ExpiryBatch[];
  onChange: (value: ExpiryBatch[]) => void;
}) {
  return (
    <View style={planningStyles.stack}>
      <Text style={s.hint}>{c.optionalHint}</Text>
      {value.map((batch, index) => (
        <BatchFields
          key={batch.id}
          batch={batch}
          index={index}
          onChange={(next) => onChange(value.map((b) => (b.id === batch.id ? next : b)))}
          onRemove={() => onChange(value.filter((b) => b.id !== batch.id))}
        />
      ))}
      <Button
        label={value.length ? c.addBatch : c.addFirst}
        variant="secondary"
        icon="plus"
        wrap
        onPress={() => onChange([...value, { id: uid('lote'), date: '', qty: null, status: 'available' }])}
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
  batchTitle: { ...typography.body, fontFamily: fonts.bold, color: colors.expiry },
  hint: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.secondary },
});
