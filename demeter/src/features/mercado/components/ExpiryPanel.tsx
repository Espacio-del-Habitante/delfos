import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  availableExpiryBatches,
  daysUntilExpiry,
  expiryText,
  formatExpiryDate,
  localDate,
  addDays,
} from '../../../domain/expiry';
import { foldFood, foodKey, hasFoodWord } from '../../../domain/food';
import { foodConflict, recipeAllowed, type ExpiryBatch } from '../../../domain/planning';
import {
  getPlanning,
  getState,
  initStore,
  listTrips,
  setItemExpiryBatches,
  subscribe,
} from '../../../services/store';
import {
  browserNotificationsSupported,
  disableExpiryReminders,
  enableExpiryReminders,
  getExpiryReminderStatus,
  setExpiryReminderDays,
  subscribeExpiryReminderStatus,
  syncExpiryReminders,
} from '../../../services/expiryReminders';
import { Button, SoftCard } from '../../../shared/ui';
import { Choice, FeaturePage, Field, Notice, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { formatQty } from '../../../shared/format';
import { friendlyError } from '../../../shared/appError';
import { categoryMeta } from '../../../domain/categories';
import { colors, radius, space } from '../../../shared/theme';
import { uiCopy } from '../../../shared/uiCopy';
import { ExpiryAddProduct, UnsavedExpiry } from './ExpiryAddProduct';
import { ExpiryItemEditor } from './ExpiryItemEditor';

const c = uiCopy.expiry;

type Screen =
  | { view: 'list' }
  | { view: 'detail'; tripId: string; itemId: string; batchId: string }
  | { view: 'edit'; tripId: string; itemId: string }
  | { view: 'select' }
  | { view: 'add' };

export function useExpiryNavigation() {
  const [stack, setStack] = useState<Screen[]>([]);
  const [showAll, setShowAll] = useState(false);
  return { stack, setStack, showAll, setShowAll };
}

export function ExpiryPanel({
  onExploreRecipes,
  navigation,
}: {
  onExploreRecipes?: (food: string) => void;
  navigation: ReturnType<typeof useExpiryNavigation>;
}) {
  useStoreTick(subscribe);
  useStoreTick(subscribeExpiryReminderStatus);
  const [now, setNow] = useState(() => new Date());
  const { stack, setStack, showAll, setShowAll } = navigation;
  const [query, setQuery] = useState('');
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRecipes, setShowRecipes] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    void initStore()
      .then(() => {
        setNow(new Date());
        return syncExpiryReminders();
      })
      .catch((e) => setError(friendlyError(e, c.error)));
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const state = getState();
  const planning = getPlanning();
  const settings = planning.reminders;
  const reminderStatus = getExpiryReminderStatus();
  const available = availableExpiryBatches(state.trips);
  const due = available.filter((e) => daysUntilExpiry(e.batch.date, now) <= settings.daysBefore);
  const screen = stack[stack.length - 1];

  function push(next: Screen) {
    setError(null);
    setDirty(false);
    setShowRecipes(false);
    setStack((s) => [...s, next]);
  }

  function guard(action: () => void) {
    if (lock.current) return;
    if (dirty) setPending(() => action);
    else action();
  }

  function back() {
    guard(() => {
      setDirty(false);
      setError(null);
      setStack((s) => s.slice(0, -1));
    });
  }

  function closeAll() {
    guard(() => {
      setDirty(false);
      setError(null);
      setStack([]);
    });
  }

  function finishEdit() {
    setDirty(false);
    setError(null);
    setStack((s) => s.slice(0, -1));
  }

  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e, c.error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function row(entry: (typeof available)[number], openDirect = false) {
    const { trip, item, batch } = entry;
    const relative = expiryText(batch.date, now);
    const expired = daysUntilExpiry(batch.date, now) < 0;
    const multiple = (item.expiryBatches || []).length > 1;
    const batchNumber = (item.expiryBatches || []).findIndex((b) => b.id === batch.id) + 1;
    return (
      <Pressable
        key={entry.key}
        onPress={() => {
          const next: Screen = { view: 'detail', tripId: trip.id, itemId: item.id, batchId: batch.id };
          if (openDirect) {
            setError(null);
            setDirty(false);
            setShowRecipes(false);
            setStack([{ view: 'list' }, next]);
          } else push(next);
        }}
        accessibilityRole="button"
        accessibilityLabel={c.open(item.name, formatExpiryDate(batch.date), relative) + (multiple ? `, ${c.batch(batchNumber)}` : '')}
        style={({ pressed }) => [s.row, expired && { backgroundColor: colors.errorBg }, pressed && { opacity: 0.8 }]}
      >
        <Text style={s.emoji} accessibilityElementsHidden importantForAccessibility="no">
          {categoryMeta(item.category, state.settings.customCategories).emoji}
        </Text>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.name}>
            {item.name} {relative}
          </Text>
          {!openDirect ? (
            <Text style={s.meta}>
              {multiple ? `${c.batch(batchNumber)} · ` : ''}
              {formatExpiryDate(batch.date)}
              {batch.qty != null ? ` · ${formatQty(batch.qty, item.unit)}` : ''}
            </Text>
          ) : null}
          {expired ? <Text style={[s.meta, { color: colors.errorText }]}>{c.expired}</Text> : null}
        </View>
      </Pressable>
    );
  }

  const web = Platform.OS === 'web';
  const webText = !browserNotificationsSupported()
    ? c.webUnsupported
    : reminderStatus === 'denied'
      ? c.webDenied
      : c.webAvailable;

  function reminderSettings() {
    return (
      <View style={planningStyles.card}>
        <Text style={planningStyles.heading} accessibilityRole="header">{c.reminders}</Text>
        <Text style={planningStyles.label}>{c.anticipation}</Text>
        <View style={planningStyles.row}>
          {([1, 3, 7] as const).map((days) => (
            <Choice
              key={days}
              compact
              label={c.before(days)}
              selected={settings.daysBefore === days}
              disabled={busy}
              onPress={() => void run(() => setExpiryReminderDays(days))}
            />
          ))}
        </View>
        {web ? <Notice text={webText} /> : <Text style={s.meta}>{c.nativeHint}</Text>}
        {!web && reminderStatus === 'active' ? <Text style={s.meta}>{c.nativeOn}</Text> : null}
        {!web && (reminderStatus === 'denied' || reminderStatus === 'unsupported') ? (
          <Notice text={c.denied} tone="warn" />
        ) : null}
        {reminderStatus === 'error' ? <Notice text={c.failed} tone="warn" /> : null}
        {!settings.enabled || reminderStatus === 'denied' || reminderStatus === 'error' ? (
          <Button
            label={settings.enabled ? c.retry : c.enable}
            onPress={() => void run(enableExpiryReminders)}
            disabled={busy}
            wrap
          />
        ) : null}
        {settings.enabled ? (
          <Button
            label={c.disable}
            variant="ghost"
            onPress={() => void run(disableExpiryReminders)}
            disabled={busy}
            wrap
          />
        ) : null}
      </View>
    );
  }

  function detail(current: Extract<Screen, { view: 'detail' }>) {
    const trip = state.trips.find((t) => t.id === current.tripId);
    const item = trip?.items.find((i) => i.id === current.itemId);
    const batch = item?.expiryBatches?.find((b) => b.id === current.batchId);
    if (!trip || !item || !batch) return <Notice text={c.missing} tone="warn" />;

    const days = daysUntilExpiry(batch.date, now);
    const expired = days < 0;
    const conflict = foodConflict(planning.profile, [item.name]);
    const reminderDate = addDays(batch.date, -settings.daysBefore);
    const others = (item.expiryBatches || []).filter((b) => b.id !== batch.id && b.status === 'available');
    const purchaseDate = trip.closedAt || trip.createdAt;
    const purchase = new Date(purchaseDate);

    function mark(status: ExpiryBatch['status']) {
      void run(async () => {
        const latest = getState()
          .trips.find((t) => t.id === current.tripId)
          ?.items.find((i) => i.id === current.itemId);
        if (!latest) throw new Error(c.missing);
        await setItemExpiryBatches(
          current.tripId,
          current.itemId,
          (latest.expiryBatches || []).map((b) => (b.id === current.batchId ? { ...b, status } : b)),
        );
        setStack([{ view: 'list' }]);
      });
    }

    const recipes = [...planning.savedRecipes, ...planning.meals.map((m) => m.recipe)]
      .filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
      .filter(
        (r) =>
          recipeAllowed(planning.profile, r) &&
          r.ingredients.some(
            (ing) =>
              foodKey(ing.name) === foodKey(item.name) ||
              hasFoodWord(ing.name, item.name) ||
              hasFoodWord(item.name, ing.name),
          ),
      );

    return (
      <>
        <View style={planningStyles.card}>
          <Text style={planningStyles.question}>{item.name}</Text>
          <Text style={planningStyles.body}>{c.expiryDate(formatExpiryDate(batch.date))}</Text>
          <Text style={[planningStyles.body, expired && { color: colors.errorText }]}>
            {expiryText(batch.date, now)}
          </Text>
          <Text style={planningStyles.body}>{c.purchasedQty(formatQty(item.qty, item.unit))}</Text>
          {batch.qty != null ? (
            <Text style={planningStyles.body}>{c.batchQty(formatQty(batch.qty, item.unit))}</Text>
          ) : null}
          {item.brand ? <Text style={planningStyles.body}>{c.brand(item.brand)}</Text> : null}
          <Text style={planningStyles.body}>
            {c.purchase(
              trip.storeName || 'MercApp',
              Number.isNaN(purchase.getTime()) ? '' : formatExpiryDate(localDate(purchase)),
            )}
          </Text>
          <Text style={s.meta}>{trip.status === 'closed' ? c.closedTrip : c.currentTrip}</Text>
          <Text style={planningStyles.body}>{c.state(c.statuses[batch.status])}</Text>
          <Text style={s.meta}>
            {!settings.enabled
              ? c.reminderOff
              : reminderDate >= localDate(now)
                ? c.reminderAt(formatExpiryDate(reminderDate))
                : c.reminderPast}
          </Text>
        </View>
        <Notice text={expired ? c.expired : c.safety} tone={expired ? 'warn' : 'info'} />
        {conflict ? <Notice text={c.allergy(conflict.term)} tone="warn" /> : null}
        {batch.status === 'available' ? (
          <View style={planningStyles.stack}>
            <Button label={c.consumed} onPress={() => mark('consumed')} disabled={busy} wrap />
            <Button label={c.discarded} variant="danger" onPress={() => mark('discarded')} disabled={busy} wrap />
            <Button label={c.untracked} variant="ghost" onPress={() => mark('untracked')} disabled={busy} wrap />
          </View>
        ) : null}
        <Button
          label={c.edit}
          variant="ghost"
          wrap
          disabled={busy}
          onPress={() => push({ view: 'edit', tripId: trip.id, itemId: item.id })}
        />
        {!expired && batch.status === 'available' && !conflict ? (
          <>
            <Button
              label={c.explore}
              variant="ghost"
              wrap
              onPress={() => {
                if (onExploreRecipes) {
                  setStack([]);
                  onExploreRecipes(item.name);
                } else {
                  setShowRecipes((v) => !v);
                }
              }}
            />
            <Text style={s.meta}>{c.recipeNote}</Text>
            {showRecipes ? (
              <View style={planningStyles.card}>
                <Text style={planningStyles.heading}>{c.related}</Text>
                {recipes.length ? (
                  recipes.map((r) => (
                    <View key={r.id} style={planningStyles.divider}>
                      <Text style={planningStyles.label}>{r.title}</Text>
                      <Text style={planningStyles.body}>{r.ingredients.map((i) => i.name).join(', ')}</Text>
                      {r.steps.map((step, i) => (
                        <Text key={i} style={planningStyles.body}>{`${i + 1}. ${step}`}</Text>
                      ))}
                    </View>
                  ))
                ) : (
                  <Text style={planningStyles.body}>{c.noRecipes}</Text>
                )}
              </View>
            ) : null}
          </>
        ) : null}
        {others.length ? (
          <View style={planningStyles.stack}>
            <Text style={planningStyles.heading}>{c.otherBatches}</Text>
            {available.filter((e) => e.trip.id === trip.id && e.item.id === item.id && e.batch.id !== batch.id).map((e) => row(e))}
          </View>
        ) : null}
      </>
    );
  }

  function selectProducts() {
    const q = foldFood(query);
    const trips = listTrips().filter((t) => !t.voided);
    const rows = trips.flatMap((trip) =>
      trip.items
        .filter((item) => item.category !== 'aseo' && (!q || foldFood(item.name).includes(q)))
        .map((item) => ({ trip, item })),
    );
    return (
      <>
        <Text style={planningStyles.body}>{c.chooseProduct}</Text>
        <Field label={c.search} value={query} onChangeText={setQuery} />
        {rows.length ? (
          rows.map(({ trip, item }) => (
            <Pressable
              key={`${trip.id}:${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={c.historyItem(item.name)}
              style={s.row}
              onPress={() => push({ view: 'edit', tripId: trip.id, itemId: item.id })}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name}>{item.name}</Text>
                <Text style={s.meta}>
                  {trip.status === 'closed' ? c.closedTrip : c.currentTrip}
                  {' · '}
                  {formatExpiryDate(localDate(new Date(trip.closedAt || trip.createdAt)))}
                  {' · '}
                  {c.summary(item.expiryBatches?.length || 0)}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <Text style={planningStyles.body}>{c.noProducts}</Text>
        )}
      </>
    );
  }

  const title =
    screen?.view === 'add'
      ? c.addProductTitle
      : screen?.view === 'edit'
        ? c.optional
        : screen?.view === 'select'
          ? c.register
          : c.title;

  const listed = showAll ? available : due;

  return (
    <SoftCard style={s.panel}>
      <View style={planningStyles.between}>
        <Text style={planningStyles.heading} accessibilityRole="header">
          {due.length ? c.compactTitle(due.length) : c.title}
        </Text>
        <Button
          label={c.manage}
          variant="ghost"
          wrap
          style={{ paddingHorizontal: space.sm }}
          onPress={() => {
            setError(null);
            setDirty(false);
            setStack([{ view: 'list' }]);
          }}
        />
      </View>
      {due.slice(0, 3).map((e) => row(e, true))}
      {!due.length && available.length ? row(available[0], true) : null}
      {web && due.length ? <Text style={s.meta}>{webText}</Text> : null}
      {error && !screen ? <Notice text={error} tone="error" /> : null}

      <FeaturePage
        visible={stack.length > 0}
        title={title}
        onClose={() => {
          if (stack.length > 1) back();
          else closeAll();
        }}
      >
        {stack.length > 1 ? (
          <View style={planningStyles.row}>
            <Button label={c.back} variant="ghost" onPress={back} disabled={busy} />
            <Button label={c.close} variant="ghost" onPress={closeAll} disabled={busy} />
          </View>
        ) : null}
        {pending ? (
          <UnsavedExpiry
            onStay={() => setPending(null)}
            onLeave={() => {
              const action = pending;
              setPending(null);
              setDirty(false);
              action();
            }}
          />
        ) : null}
        {error ? <Notice text={error} tone="error" /> : null}

        {screen?.view === 'list' ? (
          <>
            {listed.length ? listed.map((e) => row(e)) : (
              <Text style={planningStyles.body}>{available.length ? c.noneSoon : c.empty}</Text>
            )}
            {available.length > due.length || showAll ? (
              <Button
                label={showAll ? c.onlySoon : c.allTracked}
                variant="ghost"
                wrap
                onPress={() => setShowAll((v) => !v)}
              />
            ) : null}
            <Button label={c.addProduct} onPress={() => push({ view: 'add' })} wrap />
            <Button
              label={c.register}
              variant="ghost"
              wrap
              onPress={() => {
                setQuery('');
                push({ view: 'select' });
              }}
            />
            {reminderSettings()}
            <Text style={s.meta}>{c.safety}</Text>
          </>
        ) : null}
        {screen?.view === 'detail' ? detail(screen) : null}
        {screen?.view === 'select' ? selectProducts() : null}
        {screen?.view === 'edit' ? (
          <ExpiryItemEditor
            key={`${screen.tripId}:${screen.itemId}`}
            tripId={screen.tripId}
            itemId={screen.itemId}
            onDirtyChange={setDirty}
            onCancel={back}
            onDone={finishEdit}
          />
        ) : null}
        {screen?.view === 'add' ? (
          <ExpiryAddProduct
            onDirtyChange={setDirty}
            onCancel={back}
            onDone={() => {
              setDirty(false);
              setShowAll(true);
              setStack([{ view: 'list' }]);
            }}
          />
        ) : null}
      </FeaturePage>
    </SoftCard>
  );
}

const s = StyleSheet.create({
  panel: {
    padding: space.sm,
    gap: space.xs,
    width: '100%',
    alignSelf: 'stretch',
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emoji: { fontSize: 22 },
  name: { ...planningStyles.label, fontSize: 15 },
  meta: { ...planningStyles.muted, color: colors.text },
});
