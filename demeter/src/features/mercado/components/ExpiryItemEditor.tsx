import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ExpiryBatch } from '../../../domain/planning';
import { formatExpiryDate, normalizeExpiryBatches } from '../../../domain/expiry';
import { getState, setItemExpiryBatches, subscribe, type CartItem } from '../../../services/store';
import { ExpiryEditor } from '../../../shared/ExpiryEditor';
import { Button } from '../../../shared/ui';
import { FeaturePage, Notice, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { colors, space } from '../../../shared/theme';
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
    <View style={planningStyles.stack}>
      <Text style={planningStyles.heading}>{findItem(tripId, itemId)?.name || c.missing}</Text>
      <ExpiryEditor value={draft} onChange={setDraft} />
      <Text style={[planningStyles.muted, { color: colors.text }]}>{c.safety}</Text>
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
      {batches.length ? (
        <Text style={[planningStyles.muted, { color: colors.text }]}>
          {batches
            .map((b) => `${formatExpiryDate(b.date)} · ${c.statuses[b.status] || c.statuses.untracked}`)
            .join('\n')}
        </Text>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={c.historyItem(current.name)}
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
      >
        <Text style={[planningStyles.label, { color: colors.primaryDark }]}>{c.historyAction}</Text>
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
