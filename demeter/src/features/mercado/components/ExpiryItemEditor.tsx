import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ExpiryBatch } from '../../../domain/planning';
import { daysUntilExpiry, formatExpiryDate, normalizeExpiryBatches, validateExpiryPurchase } from '../../../domain/expiry';
import { validDateOnly } from '../../../domain/planning';
import { getPlanning, getState, setItemExpiryBatches, subscribe, type CartItem } from '../../../services/store';
import { ExpiryAmounts, ExpiryEditor } from '../../../shared/ExpiryEditor';
import { Button } from '../../../shared/ui';
import { FeaturePage, Notice, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { colors, radius, space, typography } from '../../../shared/theme';
import { Icon } from '../../../shared/icons';
import { friendlyError } from '../../../shared/appError';
import { showAlert } from '../../../shared/alerts';
import { uiCopy } from '../../../shared/uiCopy';
import { UnsavedExpiry } from './ExpiryAddProduct';

const c = uiCopy.expiry;

function findItem(tripId: string, itemId: string): CartItem | undefined {
  return getState().trips.find((t) => t.id === tripId)?.items.find((i) => i.id === itemId);
}

export function ExpiryItemEditor({
  tripId,
  itemId,
  onDone,
  onCancel,
  onDirtyChange,
}: {
  tripId: string;
  itemId: string;
  onDone: () => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [original] = useState<ExpiryBatch[]>(() =>
    (findItem(tripId, itemId)?.expiryBatches || []).map((b) => ({ ...b })),
  );
  const [draft, setDraft] = useState<ExpiryBatch[]>(original);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function save() {
    if (lock.current) return;
    try {
      const checked = normalizeExpiryBatches(draft);
      const item = findItem(tripId, itemId);
      if (!item) throw new Error(c.missing);
      if (JSON.stringify(item.expiryBatches || []) !== JSON.stringify(original)) {
        throw new Error(c.changed);
      }
      lock.current = true;
      setSaving(true);
      validateExpiryPurchase(item, checked, { purchase: item, batches: item.expiryBatches });
      await setItemExpiryBatches(tripId, itemId, checked);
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
      <View style={[planningStyles.card, { padding: space.lg, gap: space.md }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          {findItem(tripId, itemId) ? (
            <ProductIcon
              name={findItem(tripId, itemId)!.name}
              category={findItem(tripId, itemId)!.category}
              photo={findItem(tripId, itemId)!.photoDataUrl}
              size={28}
            />
          ) : null}
          <Text style={[typography.title, { flexShrink: 1 }]} accessibilityRole="header">{findItem(tripId, itemId)?.name || c.missing}</Text>
        </View>
        <ExpiryEditor value={draft} onChange={setDraft} purchase={findItem(tripId, itemId)} />
      </View>
      <Text style={[planningStyles.muted, { color: colors.secondary }]}>{c.safety}</Text>
      {error ? <Notice text={error} tone="error" /> : null}
      <Button label={saving ? c.saving : c.save} onPress={() => void save()} disabled={saving} wrap />
      <Button label={c.cancel} variant="ghost" onPress={onCancel} disabled={saving} />
    </View>
  );
}

/** Control por producto para el detalle del historial. */
export function HistoryExpiry({ tripId, item }: { tripId: string; item: CartItem }) {
  useStoreTick(subscribe);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const current = findItem(tripId, item.id) || item;
  const batches = current.expiryBatches || [];

  function close() {
    setOpen(false);
    setDirty(false);
    setConfirm(false);
  }

  function requestClose() {
    if (dirty) setConfirm(true);
    else close();
  }

  return (
    <View style={{ gap: space.xs }}>
      {batches.map((b, i) => {
        if (!b) return null;
        const alert =
          b.status === 'available' &&
          validDateOnly(b.date) &&
          daysUntilExpiry(b.date) <= getPlanning().reminders.daysBefore &&
          !getState().trips.find((t) => t.id === tripId)?.voided;
        return (
          <View key={b.id || i}>
            <Text style={[planningStyles.muted, { color: alert ? colors.expiry : colors.secondary }]}>
              {`${formatExpiryDate(b.date)} · ${c.statuses[b.status] || c.statuses.untracked}`}
            </Text>
            <ExpiryAmounts batch={b} purchase={current} batches={batches} />
          </View>
        );
      })}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={c.historyItem(current.name)}
        style={({ pressed }) => ({
          minHeight: 44,
          minWidth: 44,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: 'flex-start',
          gap: space.xs,
          paddingHorizontal: space.md,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="calendar" size={16} color={colors.plan} />
        <Text style={[planningStyles.label, { color: colors.plan }]}>
          {batches.length ? c.historyAction : c.registerHistory}
        </Text>
      </Pressable>
      <FeaturePage visible={open} title={c.optional} onClose={requestClose}>
        {open ? (
          <>
            {confirm ? <UnsavedExpiry onStay={() => setConfirm(false)} onLeave={close} /> : null}
            {getState().trips.find((t) => t.id === tripId)?.voided ? <Notice text={c.voided} /> : null}
            <ExpiryItemEditor
              tripId={tripId}
              itemId={item.id}
              onDirtyChange={setDirty}
              onCancel={requestClose}
              onDone={() => {
                close();
                showAlert(c.saved);
              }}
            />
          </>
        ) : null}
      </FeaturePage>
    </View>
  );
}
