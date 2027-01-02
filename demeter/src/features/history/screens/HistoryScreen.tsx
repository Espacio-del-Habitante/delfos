import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  FlatList,
  Platform,
  Share,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Illustration } from '../../../shared/assets';
import { colors, fonts, layout, radius, softCard, space, typography } from '../../../shared/theme';
import { formatStoreName, formatCop, formatDate, formatMonth, formatQty, formatUnit } from '../../../shared/format';
import { categoryMeta, mergeCategories } from '../../../domain/categories';
import { tripLineTotal, tripReconcile } from '../../../domain/stats';
import { monthKeyBogota } from '../../../domain/dates';
import {
  initStore,
  subscribe,
  listClosedTrips,
  startTrip,
  getState,
  getCustomCategories,
  setTripFlags,
  type Trip,
} from '../../../services/store';
import { pendingSyncTrips, syncAllPendingToDelfos } from '../../../services/syncDelfos';
import { pickBackupFileWeb, restoreBackupFromText, shareOrDownloadBackup } from '../../../services/backup';
import { navPillTop } from '../../../shared/BottomNav';
import { friendlyError } from '../../../shared/appError';
import { featureEnabled } from '../../../shared/featureFlags';
import { textMatches, tripMatchesSearch } from '../../../shared/searchText';
import { tripShareMessage } from '../../../domain/shareDetail';
import { uiCopy } from '../../../shared/uiCopy';
import { historyCopy as c } from '../../../shared/copy/history';
import { mercadoFormsCopy } from '../../../shared/copy/mercadoForms';
import { HistoryExpiry } from '../../mercado/components/ExpiryItemEditor';
import { ReconciliationSummary } from '../../mercado/components/ReceiptReconciliation';
import { Button, EmptyState, IconButton, Input, Money } from '../../../shared/ui';
import { BottomSheet, InfoModal } from '../../../shared/InfoModal';
import { Field, Loading } from '../../../shared/planningUi';
import { Icon } from '../../../shared/icons';
import { showAlert } from '../../../shared/alerts';
import { askConfirm } from '../../../shared/confirm';
import { FeedbackIcon } from '../../../shared/feedback';

type Props = { onNewTrip?: () => void };

export function HistoryScreen({ onNewTrip }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [backupOpen, setBackupOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    initStore().then(() => {
      if (alive) setReady(true);
    });
    return subscribe(() => setTick((n) => n + 1));
  }, []);

  const trips = useMemo(() => {
    void tick;
    return listClosedTrips()
      .filter((t) => tripMatchesSearch(t, query))
      .sort((a, b) => new Date(b.closedAt || b.createdAt).getTime() - new Date(a.closedAt || a.createdAt).getTime());
  }, [tick, ready, query]);

  const pendingCount = useMemo(() => {
    void tick;
    return pendingSyncTrips().length;
  }, [tick, ready]);

  const openTrip = useMemo(
    () => (openId ? trips.find((t) => t.id === openId) || null : null),
    [openId, trips],
  );

  async function reopen() {
    await startTrip({ budget: getState().settings.budgetDefault });
    onNewTrip?.();
  }

  async function onSyncPending() {
    const settings = getState().settings;
    if (!settings.delfosApiBase?.trim()) {
      setSyncMsg(c.syncMissing);
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await syncAllPendingToDelfos(settings);
      if (res.total === 0) setSyncMsg(c.syncNone);
      else if (res.fail === 0) setSyncMsg(c.syncOk(res.ok));
      else setSyncMsg(c.syncPartial(res.ok, res.fail));
    } catch (e: unknown) {
      setSyncMsg(friendlyError(e, c.syncError));
    } finally {
      setSyncing(false);
    }
  }

  const rootStyle = [
    styles.root,
    {
      paddingTop: insets.top + 8,
      paddingBottom: navPillTop(insets.bottom),
      paddingHorizontal: width < layout.smallScreen ? layout.smallPageInset : layout.pageInset,
    },
  ];

  if (openTrip) {
    return (
      <TripDetail
        trip={openTrip}
        rootStyle={rootStyle}
        onBack={() => setOpenId(null)}
        initialQuery={query}
      />
    );
  }

  return (
    <View style={rootStyle}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.between}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text accessibilityRole="header" style={typography.title}>{c.title}</Text>
            {trips.length > 0 ? <Illustration name="historial" size={48} /> : null}
          </View>
          <Button
            label={c.backup}
            accessibilityLabel={c.backupTitle}
            variant="ghost"
            onPress={() => setBackupOpen(true)}
            style={{ paddingHorizontal: space.sm }}
          />
        </View>
        <Search value={query} onChange={setQuery} label={c.search} placeholder={c.searchPlaceholder} />
      </View>

      {!ready ? (
        <Loading text={c.loading} />
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            featureEnabled('delfosSync') && (pendingCount > 0 || syncMsg) ? (
              <View style={{ gap: space.sm }}>
                {pendingCount > 0 ? (
                  <Button
                    label={c.sync(pendingCount)}
                    accessibilityLabel={c.syncA11y(pendingCount)}
                    variant="secondary"
                    loading={syncing}
                    onPress={() => void onSyncPending()}
                  />
                ) : null}
                {syncMsg ? <Text style={typography.caption}>{syncMsg}</Text> : null}
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={{ marginHorizontal: -space.lg }}>
              <EmptyState
                illustration={query.trim() ? undefined : 'historial'}
                feedback={query.trim() ? 'empty-search' : undefined}
                title={query.trim() ? c.noResults : c.emptyTitle}
                text={query.trim() ? c.noResultsText : c.emptyText}
                action={
                  query.trim() ? (
                    <Button label={c.clearSearch} variant="secondary" onPress={() => setQuery('')} />
                  ) : undefined
                }
              />
            </View>
          }
          renderItem={({ item: t, index }) => {
            const month = monthKeyBogota(t.closedAt || t.createdAt) || '';
            const previous = index > 0 ? trips[index - 1] : null;
            const first = !previous || (monthKeyBogota(previous.closedAt || previous.createdAt) || '') !== month;
            return (
              <View style={{ gap: space.sm, marginBottom: space.md }}>
                {first ? (
                  <Text accessibilityRole="header" style={styles.month}>
                    {formatMonth(month).replace(/^./, (letter) => letter.toUpperCase())}
                  </Text>
                ) : null}
                <TripCard trip={t} query={query} onPress={() => setOpenId(t.id)} />
              </View>
            );
          }}
          ListFooterComponent={
            <Button
              label={c.newTrip}
              icon="plus"
              variant={trips.length ? 'secondary' : 'primary'}
              onPress={() => void reopen()}
              style={{ marginTop: space.sm }}
              wrap
            />
          }
        />
      )}
      <BackupSheet visible={backupOpen} onClose={() => setBackupOpen(false)} />
    </View>
  );
}

function Search({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <View style={styles.search}>
      <Icon name="search" size={20} />
      <Input
        style={styles.searchInput}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={label}
      />
      {value ? (
        <IconButton
          icon="close"
          accessibilityLabel={c.clearSearch}
          onPress={() => onChange('')}
          style={{ borderWidth: 0, backgroundColor: colors.transparent }}
        />
      ) : null}
    </View>
  );
}

function tripStatusLabel(t: Trip) {
  if (t.voided) return c.status.voided;
  if (t.excludeFromStats) return c.status.test;
  if (t.status === 'closed') return c.status.closed;
  if (t.status === 'checkout') return c.status.checkout;
  return c.status.open;
}

function confirmAction(message: string, destructive: boolean, run: () => void) {
  void askConfirm({
    title: c.confirm,
    message,
    confirmLabel: c.yes,
    cancelLabel: c.cancel,
    destructive,
    icon: destructive ? 'delete' : 'warning',
  }).then((ok) => {
    if (ok) run();
  });
}

function tripTotalDisplay(t: Trip) {
  return Number(t.receipt?.ticketTotal) || tripLineTotal(t);
}

function tripStore(t: Trip) {
  return formatStoreName(t.storeName);
}

function tripDate(trip: { closedAt?: string | null; createdAt: string }) {
  return formatDate(trip.closedAt || trip.createdAt);
}

function syncLabel(t: Trip) {
  if (!featureEnabled('delfosSync') || !t.sync) return null;
  return t.sync.ok ? c.sent : c.notSent;
}

function TripCard({ trip: t, query, onPress }: { trip: Trip; query: string; onPress: () => void }) {
  const total = tripTotalDisplay(t);
  const { gap } = tripReconcile(t);
  const catalog = mergeCategories(getCustomCategories());
  const matching = query.trim() ? t.items.filter((item) => textMatches(item.name || '', query)) : [];
  const ordered = matching.length
    ? [...matching, ...t.items.filter((item) => !matching.includes(item))]
    : t.items;
  const preview = ordered.slice(0, 3);
  const excluded = t.voided || t.excludeFromStats;
  const sync = syncLabel(t);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel={c.openA11y(tripStore(t))}
      accessibilityHint={c.openHint}
    >
      <View style={[styles.between, { alignItems: 'flex-start', gap: space.md, flexWrap: 'wrap' }]}>
        <View style={[styles.flex, { flexBasis: 140, gap: 2 }]}>
          <View style={styles.date}>
            <Icon name="calendar" size={16} />
            <Text style={[typography.caption, { flexShrink: 1 }]}>{tripDate(t)}</Text>
          </View>
          <Text style={styles.store}>{tripStore(t)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
          <Text style={typography.caption}>{uiCopy.history.paid}</Text>
          <Text style={[typography.amount, t.voided && { textDecorationLine: 'line-through', color: colors.secondary }]}>
            {formatCop(total)}
          </Text>
        </View>
      </View>

      {excluded ? (
        <View style={styles.status}>
          <Icon name={t.voided ? 'close' : 'info'} size={16} color={t.voided ? colors.errorText : colors.secondary} />
          <Text style={[typography.label, t.voided && { color: colors.errorText }]}>
            {t.voided ? c.voided : c.test}
          </Text>
        </View>
      ) : null}

      <View style={styles.preview}>
        <View style={styles.flex}>
          {preview.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ProductIcon name={item.name} category={item.category} photo={item.photoDataUrl} size={20} />
              <Text style={[styles.previewText, { flexShrink: 1 }]}>
                {item.name}
                <Text style={typography.caption}>  ·  {formatQty(item.qty, item.unit)}</Text>
              </Text>
            </View>
          ))}
        </View>
        <Icon name="chevron-right" size={20} />
      </View>
      <View style={styles.between}>
        <Text style={typography.caption}>{c.products(t.items.length)}</Text>
        {gap !== 0 ? <Text style={[typography.caption, { flexShrink: 1 }]}>{c.differenceShort(formatCop(Math.abs(gap)), gap)}</Text> : null}
        {sync ? <Text style={typography.caption}>{sync}</Text> : null}
      </View>
    </Pressable>
  );
}

function TripDetail({
  trip: t,
  onBack,
  rootStyle,
  initialQuery = '',
}: {
  trip: Trip;
  onBack: () => void;
  rootStyle: React.ComponentProps<typeof View>['style'];
  initialQuery?: string;
}) {
  const [itemQuery, setItemQuery] = useState(() =>
    initialQuery && (t.items || []).some((item) => textMatches(item.name || '', initialQuery)) ? initialQuery : '',
  );
  const total = tripTotalDisplay(t);
  const { cart, gap } = tripReconcile(t);
  const ticket = Number(t.receipt?.ticketTotal);
  const hasTicket = Number.isFinite(ticket) && ticket > 0;
  const items = useMemo(
    () => (t.items || []).filter((it) => textMatches(it.name || '', itemQuery)),
    [t.items, itemQuery],
  );
  const catalog = mergeCategories(getCustomCategories());
  const sync = syncLabel(t);

  async function setFlags(flags: Parameters<typeof setTripFlags>[1]) {
    try {
      await setTripFlags(t.id, flags);
    } catch {
      showAlert(c.actionError, 'error');
    }
  }

  async function share() {
    const lines = (t.items || []).map((item) =>
      uiCopy.history.shareLine(
        item.name,
        formatQty(item.qty, item.unit),
        item.amount == null ? uiCopy.history.noPrice : formatCop(item.amount),
      ),
    );
    try {
      await Share.share({
        message: tripShareMessage({
          store: tripStore(t),
          date: tripDate(t),
          paidLabel: hasTicket ? uiCopy.history.paid : uiCopy.history.total,
          paid: formatCop(total),
          meta: uiCopy.history.tripMeta(t.items.length, tripStatusLabel(t)),
          ticketLine:
            hasTicket && ticket !== cart
              ? uiCopy.history.ticketLine(formatCop(ticket), formatCop(cart), formatCop(gap))
              : undefined,
          lines,
        }),
      });
    } catch {
      showAlert(c.shareError, 'error');
    }
  }

  return (
    <View style={rootStyle}>
      <StatusBar style="dark" />
      <View style={styles.detailTop}>
        <IconButton icon="chevron-left" accessibilityLabel={c.back} onPress={onBack} />
        <Text accessibilityRole="header" style={[typography.section, styles.flex]}>{c.detail}</Text>
      </View>

      <FlatList
        data={items}
        keyExtractor={(it) => it.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ gap: space.lg, paddingBottom: space.md }}>
            <View style={[styles.card, { gap: space.sm }]}>
              <View style={[styles.between, { gap: space.sm }]}>
                <View style={[styles.date, styles.flex]}>
                  <Icon name="calendar" size={16} />
                  <Text style={[typography.caption, { flexShrink: 1 }]}>{tripDate(t)}</Text>
                </View>
            <Button
              label={c.share}
              accessibilityLabel={uiCopy.history.shareTrip}
              variant="ghost"
              icon="arrow-up-right"
              onPress={() => void share()}
              style={{ paddingHorizontal: space.xs }}
            />
              </View>
              <Text style={styles.store}>{tripStore(t)}</Text>
              {hasTicket ? (
                <View style={styles.between}>
                  <Text style={[typography.label, styles.flex]}>{c.productsTotal}</Text>
                  <Text style={styles.amount}>{formatCop(cart)}</Text>
                </View>
              ) : null}
              <View style={hasTicket ? styles.paid : { marginTop: space.xs }}>
                <Text style={[typography.label, hasTicket && { color: colors.plan }]}>
                  {hasTicket ? uiCopy.history.paid : uiCopy.history.total}
                </Text>
                <Money value={total} size="hero" style={[hasTicket && { color: colors.plan }, formatCop(total).length > 9 && { fontSize: 28, lineHeight: 34 }]} />
              </View>
              {t.voided || t.excludeFromStats ? (
                <View style={styles.status}>
                  <Icon name="info" size={18} color={t.voided ? colors.errorText : colors.secondary} />
                  <Text style={[typography.label, styles.flex, t.voided && { color: colors.errorText }]}>
                    {t.voided ? c.voided : c.test}. {c.excluded}
                  </Text>
                </View>
              ) : null}
              {hasTicket && ticket !== cart ? (
                <View style={styles.divider}>
                  <Text style={typography.body}>
                    {mercadoFormsCopy.difference(formatCop(Math.abs(gap)), gap)}
                  </Text>
                </View>
              ) : null}
              {t.receipt?.notes ? (
                <View style={styles.divider}>
                  <Text style={typography.label}>{c.receiptNotes}</Text>
                  <Text style={typography.body}>{t.receipt.notes}</Text>
                </View>
              ) : null}
              {sync ? <Text style={typography.caption}>{sync}</Text> : null}
            </View>
            <ReconciliationSummary trip={t} />
            <View style={{ gap: space.sm }}>
              <View style={styles.between}>
                <Text accessibilityRole="header" style={typography.section}>{c.productsTitle}</Text>
                <Text style={typography.caption}>{c.products(t.items.length)}</Text>
              </View>
              {t.items.length > 3 || itemQuery ? (
                <Search value={itemQuery} onChange={setItemQuery} label={c.itemSearch} placeholder={c.itemSearch} />
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.card, itemQuery.trim() ? { alignItems: 'center' } : null]}>
            {itemQuery.trim() ? <FeedbackIcon name="empty-search" size="empty" /> : null}
            <Text style={typography.body}>{itemQuery.trim() ? c.noItem : c.noItems}</Text>
            {itemQuery.trim() ? (
              <Button label={c.showAll} variant="ghost" onPress={() => setItemQuery('')} />
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const first = index === 0;
          const last = index === items.length - 1;
          return (
            <View
              style={[
                styles.itemRow,
                first && styles.itemFirst,
                last && styles.itemLast,
                !last && { borderBottomWidth: 1, borderBottomColor: colors.border },
              ]}
            >
              <View style={styles.itemEmoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <ProductIcon name={item.name} category={item.category} photo={item.photoDataUrl} size={28} />
              </View>
              <View style={[styles.flex, { gap: 2 }]}>
                <View style={[styles.between, { alignItems: 'flex-start' }]}>
                  <Text style={[styles.itemName, { flexGrow: 1, flexShrink: 1, flexBasis: 100 }]}>{item.name}</Text>
                  <Text style={[styles.amount, item.amount == null && { color: colors.secondary }]}>
                    {item.amount == null ? uiCopy.history.noPrice : formatCop(item.amount)}
                  </Text>
                </View>
                <Text style={typography.caption}>
                  {formatQty(item.qty, item.unit)}
                  {item.amount != null && item.qty > 0
                    ? ` · ${c.unitPrice(formatCop(item.amount / item.qty), formatUnit(item.unit))}`
                    : ''}
                </Text>
                <HistoryExpiry tripId={t.id} item={item} />
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          <View style={[styles.card, { marginTop: space.lg }]}>
            <Text accessibilityRole="header" style={typography.section}>{c.moreActions}</Text>
            <View style={{ gap: space.xs }}>
              <Button
                label={t.excludeFromStats ? c.include : c.exclude}
                accessibilityLabel={c.testA11y}
                variant="secondary"
                onPress={() => void setFlags({ excludeFromStats: !t.excludeFromStats })}
                wrap
              />
              <Text style={typography.caption}>{t.excludeFromStats ? c.includeHint : c.excludeHint}</Text>
            </View>
            <View style={[styles.divider, { gap: space.xs }]}>
              <Button
                label={t.voided ? c.restore : c.void}
                accessibilityLabel={c.void}
                variant={t.voided ? 'secondary' : 'danger'}
                onPress={() =>
                  confirmAction(
                    t.voided ? c.confirmRestore : c.confirmVoid,
                    !t.voided,
                    () => void setFlags({ voided: !t.voided }),
                  )
                }
                wrap
              />
              <Text style={typography.caption}>{c.voidHint}</Text>
            </View>
          </View>
        }
      />
    </View>
  );
}

function BackupSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [pendingRestore, setPendingRestore] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await shareOrDownloadBackup();
      setMessage(result.mode === 'download' ? c.backupDownloaded : c.backupShared);
    } catch (e) {
      setMessage(friendlyError(e, c.backupError));
    } finally {
      setBusy(false);
    }
  }

  async function chooseFile() {
    setMessage(null);
    try {
      setPendingRestore(await pickBackupFileWeb());
    } catch {
      // Cancelar la selección del archivo conserva los datos actuales.
    }
  }

  async function restore() {
    if (pendingRestore == null) return;
    const text = pendingRestore;
    setPendingRestore(null);
    setBusy(true);
    try {
      await restoreBackupFromText(text);
      setPaste('');
      setMessage(c.backupRestored);
    } catch (e) {
      setMessage(friendlyError(e, c.restoreError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <BottomSheet
        visible={visible}
        title={c.backupTitle}
        onClose={() => {
          setMessage(null);
          onClose();
        }}
      >
        <Text style={typography.body}>{c.backupText}</Text>
        <Button label={c.backupSave} onPress={() => void save()} loading={busy} wrap />
        {Platform.OS === 'web' ? (
          <Button label={c.backupRestore} variant="secondary" disabled={busy} onPress={() => void chooseFile()} wrap />
        ) : null}
        <Field label={c.backupPaste} value={paste} onChangeText={setPaste} multiline />
        {paste.trim() ? (
          <Button
            label={c.backupPasteRestore}
            variant="secondary"
            disabled={busy}
            onPress={() => setPendingRestore(paste)}
            wrap
          />
        ) : null}
        {message ? <Text accessibilityLiveRegion="polite" style={typography.body}>{message}</Text> : null}
        <InfoModal
          visible={pendingRestore != null}
          title={c.backupRestore}
          body={c.restoreConfirm}
          confirmLabel={c.yes}
          cancelLabel={c.cancel}
          destructive
          icon="backup"
          onClose={() => setPendingRestore(null)}
          onConfirm={() => void restore()}
        />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  header: { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', gap: space.md, marginBottom: space.md },
  list: { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', paddingBottom: space.xxl },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    minHeight: 48,
  },
  searchInput: { flex: 1, minWidth: 0, borderWidth: 0, paddingHorizontal: 0, paddingVertical: space.sm, backgroundColor: colors.transparent },
  month: { ...typography.label, marginTop: space.md, marginBottom: space.xs },
  card: { ...softCard(), padding: space.lg, gap: space.md },
  date: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  store: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.text },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  previewText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 22, color: colors.text },
  detailTop: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.md,
  },
  paid: { borderLeftWidth: 4, borderLeftColor: colors.plan, paddingLeft: space.md, gap: space.xs },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm, gap: space.xs },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
  },
  itemFirst: { borderTopWidth: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  itemLast: { borderBottomWidth: 1, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  itemEmoji: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  amount: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
});
