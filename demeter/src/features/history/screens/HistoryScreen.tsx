import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Platform,
  Alert,
  Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, card, type, field } from '../../../shared/theme';
import { formatCop, formatQty } from '../../../shared/format';
import { categoryMeta } from '../../../domain/categories';
import { categoryBreakdown, tripLineTotal, tripReconcile } from '../../../domain/stats';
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
import { navPillTop } from '../../../shared/BottomNav';
import { friendlyError } from '../../../shared/appError';
import { featureEnabled } from '../../../shared/featureFlags';
import { textMatches, tripMatchesSearch } from '../../../shared/searchText';
import { tripShareMessage } from '../../../domain/shareDetail';
import { uiCopy } from '../../../shared/uiCopy';
import { HistoryExpiry } from '../../mercado/components/ExpiryItemEditor';

type Props = { onNewTrip?: () => void };

export function HistoryScreen({ onNewTrip }: Props) {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    initStore().then(() => {
      if (alive) setReady(true);
    });
    return subscribe(() => setTick((n) => n + 1));
  }, []);

  const trips = useMemo(() => {
    void tick;
    const all = listClosedTrips();
    return all.filter((t) => tripMatchesSearch(t, query));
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
      setSyncMsg('Pon la URL de Delfos en Ajustes y listo');
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await syncAllPendingToDelfos(settings);
      if (res.total === 0) setSyncMsg('Nada pendiente · estás al día');
      else if (res.fail === 0)
        setSyncMsg(`¡Listo! ${res.ok} mercado${res.ok === 1 ? '' : 's'} en Delfos`);
      else setSyncMsg(`${res.ok} bien · ${res.fail} se trabaron`);
    } catch (e: unknown) {
      setSyncMsg(friendlyError(e, 'No pudimos hablar con Delfos ahora'));
    } finally {
      setSyncing(false);
    }
  }

  if (openTrip) {
    return (
      <TripDetail
        trip={openTrip}
        paddingTop={insets.top + 8}
        paddingBottom={navPillTop(insets.bottom)}
        onBack={() => setOpenId(null)}
        initialQuery={query}
      />
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.title}>Historial</Text>
        <Text style={styles.sub}>Tus compras finalizadas quedan guardadas en este teléfono.</Text>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar mercado o producto…"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Buscar en historial"
        />
      </View>

      {!ready ? (
        <Text style={styles.muted}>Cargando…</Text>
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingBottom: 16, gap: 12 }}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <Pressable
                onPress={reopen}
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.ctaTxt}>Abrir mercado nuevo</Text>
              </Pressable>
              {featureEnabled('delfosSync') && pendingCount > 0 ? (
                <Pressable
                  disabled={syncing}
                  onPress={() => void onSyncPending()}
                  style={({ pressed }) => [styles.syncBtn, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Enviar ${pendingCount} mercados a Delfos`}
                >
                  {syncing ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <Text style={styles.syncBtnTxt}>
                      Enviar a Delfos · {pendingCount}
                    </Text>
                  )}
                </Pressable>
              ) : null}
              {featureEnabled('delfosSync') && syncMsg ? (
                <Text style={styles.syncMsg}>{syncMsg}</Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'Nada con ese nombre' : 'Todavía no hay compras guardadas'}
              </Text>
              <Text style={styles.muted}>
                {query.trim()
                  ? 'Prueba otra palabra o limpia la búsqueda.'
                  : 'Cuando finalices una compra, aparece aquí.'}
              </Text>
            </View>
          }
          renderItem={({ item: t }) => (
            <TripCard trip={t} onPress={() => setOpenId(t.id)} />
          )}
        />
      )}
    </View>
  );
}

function tripStatusLabel(t: Trip) {
  if (t.voided) return 'anulada';
  if (t.excludeFromStats) return 'prueba';
  if (t.status === 'closed') return 'finalizada';
  if (t.status === 'checkout') return 'por cerrar';
  return 'en curso';
}

function confirmAction(message: string, destructive: boolean, run: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || window.confirm(message)) run();
    return;
  }
  Alert.alert(destructive ? 'Confirmar' : 'Confirmar', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Sí', style: destructive ? 'destructive' : 'default', onPress: run },
  ]);
}

function tripTotalDisplay(t: Trip) {
  return Number(t.receipt?.ticketTotal) || tripLineTotal(t);
}

function tripDate(trip: { closedAt?: string | null; createdAt: string }) {
  const iso = trip.closedAt || trip.createdAt;
  return new Date(iso).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

function TripCard({ trip: t, onPress }: { trip: Trip; onPress: () => void }) {
  const total = tripTotalDisplay(t);
  const cart = tripLineTotal(t);
  const ticket = Number(t.receipt?.ticketTotal);
  const cats = Object.entries(categoryBreakdown(t));

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] }]}
      accessibilityRole="button"
      accessibilityLabel={`Ver compras de ${t.storeName || 'MercApp'}`}
      accessibilityHint="Muestra los productos de este mercado"
    >
      <View style={styles.row}>
        <Text style={styles.store}>{t.storeName || 'MercApp'}</Text>
        <Text style={styles.muted}>{tripDate(t)}</Text>
      </View>
      <Text style={styles.amount}>{formatCop(total)}</Text>
      {Number.isFinite(ticket) && ticket > 0 && ticket !== cart ? (
        <Text style={styles.meta}>
          Pagaste {formatCop(ticket)}. Los productos suman {formatCop(cart)}.
        </Text>
      ) : null}
      <Text style={styles.meta}>
        {t.items.length} producto{t.items.length === 1 ? '' : 's'} · {tripStatusLabel(t)}
        {featureEnabled('delfosSync')
          ? t.sync?.ok
            ? ' · enviado a Delfos'
            : t.sync && !t.sync.ok
              ? ' · no se pudo enviar a Delfos'
              : ''
          : ''}
      </Text>
      {cats.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pills}>
          {cats.map(([cat, amt]) => {
            const meta = categoryMeta(cat, getCustomCategories());
            return (
              <View key={cat} style={styles.pill}>
                <Text style={styles.pillTxt}>
                  {meta.emoji} {meta.label} {formatCop(amt)}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </Pressable>
  );
}

function TripDetail({
  trip: t,
  onBack,
  paddingTop,
  paddingBottom,
  initialQuery = '',
}: {
  trip: Trip;
  onBack: () => void;
  paddingTop: number;
  paddingBottom: number;
  initialQuery?: string;
}) {
  const [itemQuery, setItemQuery] = useState(initialQuery);
  const total = tripTotalDisplay(t);
  const cart = tripLineTotal(t);
  const ticket = Number(t.receipt?.ticketTotal);
  const hasTicket = Number.isFinite(ticket) && ticket > 0;
  const items = useMemo(
    () => (t.items || []).filter((it) => textMatches(it.name || '', itemQuery)),
    [t.items, itemQuery],
  );

  return (
    <View style={[styles.root, { paddingTop, paddingBottom }]}>
      <StatusBar style="dark" />
      <View style={styles.detailTop}>
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          accessibilityLabel="Volver al historial"
          accessibilityRole="button"
        >
          <Text style={styles.backTxt}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.detailStore}>{t.storeName || 'MercApp'}</Text>
          <Text style={styles.muted}>{tripDate(t)}</Text>
        </View>
      </View>

      <View style={styles.detailHero}>
        <Text style={styles.detailHeroLabel}>{hasTicket ? 'Pagaste' : 'Total'}</Text>
        <Text style={styles.detailHeroAmt}>{formatCop(total)}</Text>
        {hasTicket && ticket !== cart && (
          <Text style={styles.muted}>
            Factura {formatCop(ticket)} · detallado {formatCop(cart)} · diferencia{' '}
            {formatCop(tripReconcile(t).gap)}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          <Pressable
            onPress={() => void setTripFlags(t.id, { excludeFromStats: !t.excludeFromStats })}
            accessibilityRole="button"
            accessibilityLabel="Marcar compra de prueba"
          >
            <Text style={styles.actionLink}>{t.excludeFromStats ? 'Contar en los números' : 'No contar en los números'}</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              confirmAction(
                t.voided
                  ? '¿Volver a contar esta compra en el historial y en los números?'
                  : '¿Anular esta compra? Dejará de contar en el historial y en los números. Puedes reactivarla después.',
                !t.voided,
                () => void setTripFlags(t.id, { voided: !t.voided }),
              )
            }
            accessibilityRole="button"
            accessibilityLabel="Anular compra"
          >
            <Text style={styles.actionLink}>{t.voided ? 'Reactivar compra' : 'Anular compra'}</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => {
            const ticketTotal = Number(t.receipt?.ticketTotal);
            const paidWithTicket = Number.isFinite(ticketTotal) && ticketTotal > 0;
            const lines = (t.items || []).map((item) =>
              uiCopy.history.shareLine(
                item.name,
                formatQty(item.qty, item.unit),
                item.amount == null ? uiCopy.history.noPrice : formatCop(item.amount),
              ),
            );
            void Share.share({
              message: tripShareMessage({
                store: t.storeName || 'MercApp',
                date: tripDate(t),
                paidLabel: paidWithTicket ? uiCopy.history.paid : uiCopy.history.total,
                paid: formatCop(total),
                meta: uiCopy.history.tripMeta(t.items.length, tripStatusLabel(t)),
                ticketLine:
                  paidWithTicket && ticketTotal !== cart
                    ? uiCopy.history.ticketLine(formatCop(ticketTotal), formatCop(cart), formatCop(tripReconcile(t).gap))
                    : undefined,
                lines,
              }),
            });
          }}
          accessibilityRole="button"
          accessibilityLabel={uiCopy.history.shareTrip}
          style={styles.shareHit}
        >
          <Text style={styles.actionLink}>{uiCopy.history.shareTrip}</Text>
        </Pressable>
        <Text style={styles.muted}>
          {t.items.length} producto{t.items.length === 1 ? '' : 's'} · {tripStatusLabel(t)}
          {featureEnabled('delfosSync')
          ? t.sync?.ok
            ? ' · enviado a Delfos'
            : t.sync && !t.sync.ok
              ? ' · no se pudo enviar a Delfos'
              : ''
          : ''}
        </Text>
      </View>

      <Text style={styles.section}>Lo que llevaste</Text>
      <TextInput
        style={styles.search}
        value={itemQuery}
        onChangeText={setItemQuery}
        placeholder="Buscar producto en este mercado…"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        accessibilityLabel="Buscar producto en este mercado"
      />
      <FlatList
        data={items}
        keyExtractor={(it) => it.id}
        contentContainerStyle={{ paddingBottom, gap: 10 }}
        ListEmptyComponent={
          <Text style={styles.muted}>
            {itemQuery.trim()
              ? 'No está en este mercado (o el nombre no coincide).'
              : 'Este mercado no tiene productos registrados.'}
          </Text>
        }
        renderItem={({ item }) => {
          const meta = categoryMeta(item.category, getCustomCategories());
          return (
            <View style={styles.itemRow}>
              <Text style={styles.itemEmoji}>{meta.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.muted}>
                  {formatQty(item.qty, item.unit)} · {meta.label}
                </Text>
                <HistoryExpiry tripId={t.id} item={item} />
              </View>
              <Text style={[styles.itemAmt, item.amount == null && styles.itemAmtMissing]}>
                {item.amount == null ? 'sin precio' : formatCop(item.amount)}
              </Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.md },
  header: { marginBottom: space.md },
  title: { ...type.title, fontSize: 24 },
  sub: { ...type.label, marginTop: 4 },
  search: {
    ...field(),
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  muted: { ...type.label },
  actionLink: { ...type.label, color: colors.primary, fontFamily: 'Inter_600SemiBold', paddingVertical: 8 },
  shareHit: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaTxt: { color: colors.surface, fontFamily: 'Inter_700Bold', fontSize: 15 },
  syncBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  syncBtnTxt: { color: colors.primary, fontFamily: 'Inter_700Bold', fontSize: 14 },
  syncMsg: { ...type.label, textAlign: 'center' },
  empty: { paddingVertical: 40, alignItems: 'center', gap: 6 },
  emptyTitle: { ...type.title, fontSize: 18 },
  card: { ...card(), padding: space.md, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  store: { fontFamily: 'Inter_700Bold', fontSize: 16, color: colors.text, flex: 1 },
  amount: { fontFamily: 'Inter_800ExtraBold', fontSize: 22, color: colors.primary, marginTop: 4 },
  meta: { ...type.label },
  pills: { marginTop: 8 },
  pill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
  },
  pillTxt: { fontSize: 12, color: colors.text, fontFamily: 'Inter_600SemiBold' },
  detailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: space.md,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  backTxt: { fontSize: 28, lineHeight: 32, color: colors.text, marginTop: -2 },
  detailStore: { ...type.title, fontSize: 20 },
  detailHero: {
    ...card(),
    padding: space.md,
    gap: 4,
    marginBottom: space.md,
  },
  detailHeroLabel: { ...type.label, textTransform: 'uppercase', letterSpacing: 0.5 },
  detailHeroAmt: { fontFamily: 'Inter_800ExtraBold', fontSize: 28, color: colors.primary },
  section: { ...type.title, fontSize: 16, marginBottom: 10 },
  itemRow: {
    ...card(),
    padding: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  itemEmoji: { fontSize: 22 },
  itemName: { fontFamily: 'Inter_700Bold', fontSize: 15, color: colors.text },
  itemAmt: { fontFamily: 'Inter_700Bold', fontSize: 15, color: colors.primary },
  itemAmtMissing: { color: colors.muted, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
});
