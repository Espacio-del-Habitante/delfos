import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  availableExpiryBatches,
  daysUntilExpiry,
  expiryKey,
  expiryText,
  formatExpiryDate,
  localDate,
  addDays,
  expiryBatchAmounts,
  expiryScale,
  type ExpiryScale,
  withExpiryStatus,
} from '../../../domain/expiry';
import { foldFood, foodKey, hasFoodWord, parseDecimal } from '../../../domain/food';
import { foodConflict, recipeAllowed, type ExpiryBatch } from '../../../domain/planning';
import {
  consumeItemExpiryBatch,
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
import { Illustration } from '../../../shared/assets';
import { Icon } from '../../../shared/icons';
import { useReducedMotion } from '../../../shared/modalMotion';
import { Choice, FeaturePage, Field, Notice, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { formatStoreName, formatQty, formatUnit } from '../../../shared/format';
import { ExpiryAmounts, expiryPackContent, expiryPurchased } from '../../../shared/ExpiryEditor';
import { friendlyError } from '../../../shared/appError';
import { categoryMeta } from '../../../domain/categories';
import { colors, fonts, motion, radius, shadow, space, typography } from '../../../shared/theme';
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
  const [showArchive, setShowArchive] = useState(false);
  const reduced = useReducedMotion();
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
  const archived = state.trips.flatMap((trip) =>
    trip.voided || !Array.isArray(trip.items) ? [] : trip.items.flatMap((item) =>
      item.category === 'aseo' ? [] : (item.expiryBatches || [])
        .filter((batch) => batch && batch.status !== 'available')
        .map((batch) => ({ key: expiryKey(trip.id, item.id, batch.id), trip, item, batch })),
    ),
  );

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
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(friendlyError(e, c.error));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function setBatchStatus(tripId: string, itemId: string, batchId: string, status: ExpiryBatch['status']) {
    void run(async () => {
      const latest = getState()
        .trips.find((t) => t.id === tripId)
        ?.items.find((i) => i.id === itemId);
      if (!latest) throw new Error(c.missing);
      await setItemExpiryBatches(
        tripId,
        itemId,
        (latest.expiryBatches || []).map((b) => (b.id === batchId ? withExpiryStatus(b, status) : b)),
      );
      setStack([{ view: 'list' }]);
    });
  }

  function row(entry: (typeof available)[number], withAction = false) {
    const { trip, item, batch } = entry;
    const relative = expiryText(batch.date, now);
    const expired = daysUntilExpiry(batch.date, now) < 0;
    const active = batch.status === 'available';
    const alert = active && daysUntilExpiry(batch.date, now) <= settings.daysBefore;
    const multiple = (item.expiryBatches || []).length > 1;
    const batchNumber = (item.expiryBatches || []).findIndex((b) => b.id === batch.id) + 1;
    const status = c.statuses[batch.status] || c.statuses.untracked;
    return (
      <View key={entry.key} style={[s.row, expired && active && { borderColor: colors.expiryAccent }]}>
        <Pressable
          onPress={() => push({ view: 'detail', tripId: trip.id, itemId: item.id, batchId: batch.id })}
          accessibilityRole="button"
          accessibilityLabel={(active
            ? c.open(item.name, formatExpiryDate(batch.date), relative)
            : c.archiveOpen(item.name, status, formatExpiryDate(batch.date))) + (multiple ? `, ${c.batch(batchNumber)}` : '')}
          style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}
        >
          <ProductIcon name={item.name} category={item.category} photo={item.photoDataUrl} size={28} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={s.name}>
              {item.name}
              {active ? <Text style={alert ? s.expiry : s.available}>{'\n'}{relative}</Text> : null}
            </Text>
            {!active ? <Text style={s.meta}>✓ {status}</Text> : null}
            <Text style={s.meta}>
              {multiple ? `${c.batch(batchNumber)} · ` : ''}
              {formatExpiryDate(batch.date)}
            </Text>
            <ExpiryAmounts batch={batch} purchase={item} batches={item.expiryBatches || []} />
            {expired && active ? <Text style={s.expiry}>⚠️ {c.expiredShort}</Text> : null}
          </View>
          {!(withAction && active && !expired) ? <Icon name="chevron-right" size={20} color={colors.secondary} /> : null}
        </Pressable>
        {withAction && active && !expired ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.consumeLabel(item.name, multiple ? batchNumber : undefined)}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => setBatchStatus(trip.id, item.id, batch.id, 'consumed')}
            style={({ pressed }) => [s.consume, (pressed || busy) && { opacity: 0.7 }]}
          >
            <Icon name="check" size={16} color={colors.primary} />
            <Text style={s.consumeText}>{c.consumeShort}</Text>
          </Pressable>
        ) : null}
      </View>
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
      <View style={s.card}>
        <View style={s.inline}>
          <Icon name="bell" size={22} color={colors.plan} />
          <Text style={[s.heading, { flex: 1 }]} accessibilityRole="header">{c.reminders}</Text>
        </View>
        <Text style={s.name}>{settings.enabled ? c.reminderEnabled : c.reminderOff}</Text>
        <Text style={planningStyles.label}>{c.anticipation}</Text>
        <View style={planningStyles.row}>
          {([1, 3, 7] as const).map((days) => (
            <Choice
              key={days}
              compact
              tone="plan"
              label={c.before(days)}
              selected={settings.daysBefore === days}
              disabled={busy}
              onPress={() => void run(() => setExpiryReminderDays(days))}
            />
          ))}
        </View>
        {!settings.enabled ? <Text style={s.meta}>{c.permissionHint}</Text> : null}
        {web ? <View style={s.webNotice}><Icon name="info" size={20} color={colors.secondary} /><Text style={[planningStyles.body, { flex: 1 }]}>{webText}</Text></View> : <Text style={s.meta}>{c.nativeHint}</Text>}
        {web && reminderStatus === 'denied' ? <Text style={s.meta}>{c.webDeniedHelp}</Text> : null}
        {!web && reminderStatus === 'active' ? <Text style={s.meta}>{c.nativeOn}</Text> : null}
        {!web && (reminderStatus === 'denied' || reminderStatus === 'unsupported') ? (
          <Notice text={c.denied} tone="warn" icon="expiry" />
        ) : null}
        {reminderStatus === 'error' ? <Notice text={c.failed} tone="warn" icon="expiry" /> : null}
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
    if (!trip || !item || !batch) return <Notice text={c.missing} tone="warn" icon="expiry" />;

    const days = daysUntilExpiry(batch.date, now);
    const expired = days < 0;
    const conflict = foodConflict(planning.profile, [item.name]);
    const reminderDate = addDays(batch.date, -settings.daysBefore);
    const others = (item.expiryBatches || []).filter((b) => b.id !== batch.id && b.status === 'available');
    const purchaseDate = trip.closedAt || trip.createdAt;
    const purchase = new Date(purchaseDate);

    function mark(status: ExpiryBatch['status']) {
      setBatchStatus(current.tripId, current.itemId, current.batchId, status);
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
        <View style={s.card}>
          <View style={s.inline}>
            <ProductIcon name={item.name} category={item.category} photo={item.photoDataUrl} size={40} />
            <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
              <Text style={typography.title} accessibilityRole="header">{item.name}</Text>
              <Text style={batch.status === 'available' ? (days <= settings.daysBefore ? s.expiry : s.available) : s.meta}>
                {batch.status === 'available' ? c.detailRelative(expiryText(batch.date, now)) : c.statuses[batch.status]}
              </Text>
            </View>
          </View>
          <Text style={s.name}>{c.expiryDate(formatExpiryDate(batch.date))}</Text>
          <View style={planningStyles.divider}>
            <Text style={planningStyles.body}>{c.purchasedQty(expiryPurchased(item, item.expiryBatches))}</Text>
            {expiryPackContent(item) ? (
              <Text style={planningStyles.body}>
                {c.packContent(formatUnit(item.unit, 1), expiryPackContent(item)!)}
              </Text>
            ) : null}
            {(() => {
              const amounts = expiryBatchAmounts(batch, item, item.expiryBatches || []);
              if (!amounts) return <Text style={planningStyles.body}>{c.unknownAmount}</Text>;
              const f = expiryScale(item, item.expiryBatches).format;
              return (
                <>
                  <Text style={planningStyles.body}>{c.original(f(amounts.original))}</Text>
                  <Text style={planningStyles.body}>{c.consumedAmount(f(amounts.consumed))}</Text>
                  <Text style={planningStyles.body}>{c.availableAmount(f(amounts.available))}</Text>
                  {batch.status === 'discarded' && amounts.remaining > 0 ? (
                    <Text style={planningStyles.body}>{c.discardedAmount(f(amounts.remaining))}</Text>
                  ) : null}
                  {batch.status === 'untracked' && amounts.remaining > 0 ? (
                    <Text style={planningStyles.body}>{c.archivedAmount(f(amounts.remaining))}</Text>
                  ) : null}
                </>
              );
            })()}
            {item.brand ? <Text style={planningStyles.body}>{c.brand(item.brand)}</Text> : null}
            <Text style={planningStyles.body}>
              {c.purchase(
                formatStoreName(trip.storeName),
                Number.isNaN(purchase.getTime()) ? '' : formatExpiryDate(localDate(purchase)),
              )}
            </Text>
            <Text style={s.meta}>{trip.status === 'closed' ? c.closedTrip : c.currentTrip}</Text>
            <Text style={planningStyles.body}>{c.state(c.statuses[batch.status])}</Text>
          </View>
          <View style={planningStyles.divider}>
            <View style={s.inline}>
              <Icon name="bell" size={18} color={colors.secondary} />
              <Text style={[s.meta, { flex: 1 }]}>
                {batch.status !== 'available'
                  ? c.archivedHint
                  : !settings.enabled
                    ? c.reminderOff
                    : reminderDate >= localDate(now)
                      ? c.reminderAt(formatExpiryDate(reminderDate))
                      : c.reminderPast}
              </Text>
            </View>
            {web ? <Text style={s.meta}>{webText}</Text> : null}
          </View>
        </View>
        {expired && batch.status === 'available' ? (
          <Notice text={c.expired} tone="warn" icon="expiry" />
        ) : (
          <View style={[s.card, s.inline, { alignItems: 'flex-start' }]}>
            <Icon name="info" size={20} color={colors.secondary} />
            <Text style={[planningStyles.body, { flex: 1 }]}>{c.safety}</Text>
          </View>
        )}
        {conflict ? <Notice text={c.allergy(conflict.term)} tone="warn" /> : null}
        {batch.status === 'available' ? (
          <View style={planningStyles.stack}>
            <Button label={c.consumed} onPress={() => mark('consumed')} disabled={busy} wrap />
            {(expiryBatchAmounts(batch, item, item.expiryBatches || [])?.available ?? 0) > 0 ? (
              <PartialConsumption
                key={expiryKey(trip.id, item.id, batch.id)}
                scale={expiryScale(item, item.expiryBatches)}
                available={expiryBatchAmounts(batch, item, item.expiryBatches || [])!.available}
                busy={busy}
                onConsume={(amount) =>
                  run(async () => {
                    const before = expiryBatchAmounts(batch, item, item.expiryBatches || [])!;
                    await consumeItemExpiryBatch(trip.id, item.id, batch.id, amount);
                    if (amount >= before.available - 1e-8) setStack([{ view: 'list' }]);
                  })
                }
              />
            ) : null}
            <Button label={c.discarded} variant="secondary" onPress={() => mark('discarded')} disabled={busy} wrap />
            <Button label={c.untracked} variant="ghost" onPress={() => mark('untracked')} disabled={busy} wrap />
          </View>
        ) : (
          <Button label={c.restore} variant="secondary" onPress={() => mark('available')} disabled={busy} wrap />
        )}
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
            <Text style={s.heading}>{c.otherBatches}</Text>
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
              style={({ pressed }) => [s.row, s.selectRow, pressed && { opacity: 0.7 }]}
              onPress={() => push({ view: 'edit', tripId: trip.id, itemId: item.id })}
            >
              <ProductIcon name={item.name} category={item.category} photo={item.photoDataUrl} size={28} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={s.name}>{item.name}</Text>
                <Text style={s.meta}>
                  {formatQty(item.qty, item.unit)}
                  {' · '}
                  {trip.status === 'closed' ? c.closedTrip : c.currentTrip}
                  {' · '}
                  {formatExpiryDate(localDate(new Date(trip.closedAt || trip.createdAt)))}
                  {' · '}
                  {c.summary(item.expiryBatches?.length || 0)}
                </Text>
              </View>
              <Icon name="chevron-right" size={20} color={colors.secondary} />
            </Pressable>
          ))
        ) : (
          <View style={s.card}><Text style={planningStyles.body}>{c.noProducts}</Text></View>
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

  let compactSummary = c.compactEmpty;
  if (due.length) {
    const expiredCount = due.filter((e) => daysUntilExpiry(e.batch.date, now) < 0).length;
    const first = due[0];
    const firstDays = daysUntilExpiry(first.batch.date, now);
    const count = expiredCount > 1
      ? expiredCount
      : due.filter((e) => e.batch.date === first.batch.date).length;
    compactSummary = expiredCount > 1
      ? c.compactExpired(expiredCount)
      : c.compactSummary(count, firstDays);
    if (due.length > count) compactSummary = c.compactMore(compactSummary, due.length - count);
  } else if (available.length) {
    const first = available[0];
    const count = available.filter((e) => e.batch.date === first.batch.date).length;
    compactSummary = c.compactSummary(count, daysUntilExpiry(first.batch.date, now));
  }

  return (
    <SoftCard style={s.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={c.manage}
        accessibilityHint={`${c.title}. ${compactSummary}`}
        onPress={() => {
          setError(null);
          setDirty(false);
          setStack([{ view: 'list' }]);
        }}
        style={({ pressed }) => [
          s.compact,
          pressed && { opacity: 0.8, transform: reduced ? [] : [{ scale: motion.pressScale }] },
        ]}
      >
        <Illustration name="vencimientos" size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.name}>{c.title}</Text>
          <Text style={due.length ? s.expiry : available.length ? s.available : s.meta}>{compactSummary}</Text>
        </View>
        <Icon name="chevron-right" size={20} color={colors.secondary} />
      </Pressable>
      {error && !screen ? <View style={{ padding: space.sm }}><Notice text={error} tone="error" /></View> : null}

      <FeaturePage
        visible={stack.length > 0}
        title={title}
        scrollKey={`${stack.length}:${screen?.view || ''}`}
        onClose={() => {
          if (stack.length > 1) back();
          else closeAll();
        }}
      >
        {stack.length > 1 ? (
          <View style={planningStyles.row}>
            <Button label={c.back} icon="chevron-left" variant="ghost" onPress={back} disabled={busy} />
            <View style={{ flex: 1 }} />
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
            <View style={s.listIntro}>
              <Illustration name="vencimientos" size={72} />
              <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                <Text style={s.heading} accessibilityRole="header">{showAll ? c.all : c.soon}</Text>
                <Text style={s.meta}>{c.listIntro}</Text>
              </View>
            </View>
            {listed.length ? listed.map((e) => row(e, true)) : (
              <View style={s.card}>
                <Text style={planningStyles.body}>{available.length ? c.noneSoon : c.empty}</Text>
              </View>
            )}
            {available.length > 0 || showAll ? (
              <Button
                label={showAll ? c.onlySoon : c.allTracked}
                variant="secondary"
                wrap
                onPress={() => setShowAll((v) => !v)}
              />
            ) : null}
            <View style={planningStyles.stack}>
              <Button
                label={c.register}
                variant="plan"
                wrap
                onPress={() => {
                  setQuery('');
                  push({ view: 'select' });
                }}
              />
              <Text style={s.meta}>{c.registerHint}</Text>
            </View>
            <View style={planningStyles.stack}>
              <Button label={c.addProduct} icon="plus" variant="secondary" onPress={() => push({ view: 'add' })} wrap />
              <Text style={s.meta}>{c.addNewHint}</Text>
            </View>
            {archived.length ? (
              <View style={planningStyles.stack}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={c.archive(archived.length)}
                  accessibilityState={{ expanded: showArchive }}
                  aria-expanded={showArchive}
                  onPress={() => setShowArchive((v) => !v)}
                  style={({ pressed }) => [s.row, s.selectRow, pressed && { opacity: 0.7 }]}
                >
                  <Icon name="check" size={20} color={colors.primary} />
                  <Text style={[s.name, { flex: 1 }]}>{c.archive(archived.length)}</Text>
                  <Icon name={showArchive ? 'chevron-up' : 'chevron-down'} size={20} color={colors.secondary} />
                </Pressable>
                {showArchive ? archived.map((e) => row(e)) : null}
              </View>
            ) : null}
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

function PartialConsumption({
  scale,
  available,
  busy,
  onConsume,
}: {
  scale: ExpiryScale;
  available: number;
  busy: boolean;
  onConsume: (amount: number) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const typed = parseDecimal(text);
    if (typed == null || typed <= 0 || typed > scale.show(available) + 1e-8) {
      setError(c.partialInvalid);
      return;
    }
    // Consumir todo lo que se muestra cierra el lote sin dejar residuos de redondeo.
    const amount = typed >= scale.show(available) - 1e-8 ? available : scale.store(typed);
    setError(null);
    if (await onConsume(amount)) {
      setText('');
      setOpen(false);
    }
  }

  if (!open) {
    return <Button label={c.partial} variant="secondary" onPress={() => setOpen(true)} disabled={busy} wrap />;
  }
  return (
    <View style={planningStyles.stack}>
      <Field
        label={c.partialUnit(scale.unit())}
        value={text}
        numeric
        suffix={scale.unit(parseDecimal(text) ?? 2)}
        error={error}
        hint={c.availableAmount(scale.format(available))}
        onChangeText={(value) => {
          setText(value);
          setError(null);
        }}
      />
      <Button label={c.partialSave} variant="secondary" onPress={() => void save()} disabled={busy} wrap />
      <Button
        label={c.cancel}
        variant="ghost"
        disabled={busy}
        onPress={() => {
          setOpen(false);
          setText('');
          setError(null);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
  },
  compact: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.xl,
  },
  card: { ...planningStyles.card, padding: space.lg, gap: space.md },
  heading: { ...typography.section },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  listIntro: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: {
    ...shadow.soft,
    minHeight: 56,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowMain: { flexGrow: 1, flexBasis: 160, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
  selectRow: { flexWrap: 'nowrap', gap: space.md, minHeight: 64 },
  emoji: { fontSize: 28 },
  detailEmoji: { fontSize: 40 },
  name: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.text },
  expiry: { ...typography.label, color: colors.expiry },
  available: { ...typography.label, color: colors.primary },
  meta: { ...typography.label, fontFamily: fonts.medium, fontWeight: '500', color: colors.secondary, fontVariant: ['tabular-nums'] },
  consume: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    marginLeft: 'auto',
  },
  consumeText: { ...typography.label, color: colors.primary },
  webNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
