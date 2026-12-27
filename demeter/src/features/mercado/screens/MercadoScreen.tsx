import { ProductIcon } from '../../../shared/ProductIcon';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPlanning } from '../../../services/store';
import { foodConflict } from '../../../domain/planning';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Animated,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { colors, fonts, layout, motion, radius, shadow, space, card, field, typography } from '../../../shared/theme';
import {
  Button,
  EmptyState,
  ExpandableSection,
  IconButton,
  Input,
  Money,
  ProductRow,
  ProgressBar,
  Surface,
} from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { mercadoCopy as c } from '../../../shared/copy/mercado';
import { useReducedMotion } from '../../../shared/modalMotion';
import { showAlert } from '../../../shared/alerts';
import { shopProfileMeta } from '../../../domain/shopProfiles';
import { formatCop, formatQty, formatUnit } from '../../../shared/format';
import { categoryMeta, mergeCategories } from '../../../domain/categories';
import { parseUtterance, findItemMatches, applyPendingDiscount } from '../../../domain/parseUtterance';
import { categoryBars, categoryBreakdown, shareBlurb } from '../../../domain/stats';
import { budgetUsage, formatUsedPct } from '../../../domain/money';
import { revisedLine } from '../../../domain/cartLine';
import { lineFromSpokenUnitPrice, suggestMassCoerce } from '../../../domain/units';
import {
  initStore,
  subscribe,
  getActiveTrip,
  getState,
  getCustomCategories,
  startTrip,
  addItem,
  updateItem,
  updateActiveTripBudget,
  removeItem,
  tripTotal,
  findCartItemByName,
  nameKey,
  lastPriceFor,
  suggestFromHistory,
  recentHabitSuggestions,
  getShopProfile,
  setShopProfile,
  getProducts,
  type CartItem,
  type Trip,
  type HistorySuggestion,
} from '../../../services/store';
import { profileBuySuggestions } from '../../../domain/profileSuggest';
import { ProfilePicker } from '../../../shared/ProfilePicker';
import { BrandLogo, Illustration } from '../../../shared/assets';
import { Icon } from '../../../shared/icons';
import { friendlyError } from '../../../shared/appError';
import { textMatches } from '../../../shared/searchText';
import {
  startListening,
  stopListening,
  speechAvailable,
  useSpeechRecognitionEvent,
} from '../../../services/speech';
import { ItemEditSheet } from '../components/ItemEditSheet';
import { ExpiryAddSheet } from '../components/ExpiryAddProduct';
import { ExpiryPanel, useExpiryNavigation } from '../components/ExpiryPanel';
import { MarketProposal } from '../components/MarketProposal';
import { CompareProducts } from '../components/CompareProducts';
import { ScrollView } from 'react-native';
import { navPillTop } from '../../../shared/BottomNav';
import { CheckoutSheet } from '../components/CheckoutSheet';
import { TripStatsSheet } from '../components/TripStatsSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import {
  FAB_SIZE,
  floatingDockBottom,
} from '../../../shared/BottomNav';
import { useKeyboardInset } from '../../../shared/keyboardInset';

function MicGlyph() {
  return <Icon name="mic" size={20} color={colors.onPrimary} />;
}

function StopGlyph({ color = colors.onPrimary }: { color?: string }) {
  return <View style={[glyph.stop, { backgroundColor: color }]} accessibilityElementsHidden />;
}

const glyph = StyleSheet.create({
  icon: { width: 20, height: 20 },
  stop: { width: 11, height: 11, borderRadius: 2 },
});

type Props = { onOpenSettings?: () => void; onExploreRecipes?: (food: string) => void };

export function MercadoScreen({ onOpenSettings, onExploreRecipes }: Props) {
  const expiryNavigation = useExpiryNavigation();
  const [planningView, setPlanningView] = useState<'proposal' | 'compare' | null>(null);
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const { width: winW } = useWindowDimensions();
  const small = winW < layout.smallScreen;
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const micPulse = useRef(new Animated.Value(0)).current;
  const [startBudget, setStartBudget] = useState('');
  const [editItem, setEditItem] = useState<CartItem | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [expiryDraft, setExpiryDraft] = useState<string | null>(null);
  const [budgetEdit, setBudgetEdit] = useState<string | null>(null);
  const budgetEditRef = useRef<string | null>(null);
  const [tripStatsOpen, setTripStatsOpen] = useState(false);
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackQuery, setTrackQuery] = useState('');
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const [pendingIntent, setPendingIntent] = useState<'add' | 'update' | 'remove' | 'repeat'>('add');
  const [pendingItem, setPendingItem] = useState<{
    name: string;
    qty: number;
    unit: string;
    amount: number | null;
    category: string;
    unitPrice?: number | null;
    packQty?: number;
    packUnit?: string;
    needsConfirm?: boolean;
    discount?: number;
    discountPercent?: number;
  } | null>(null);
  // RN tipado de TextInput cambia por SDK; solo necesitamos .focus()
  const draftRef = useRef<any>(null);
  const trackRef = useRef<any>(null);
  const applyingRef = useRef(false);
  const listRef = useRef<FlatList<CartItem>>(null);
  const cartY = useRef(0);
  const [dockHeight, setDockHeight] = useState(0);

  const showToast = useCallback((msg: string, tone: 'info' | 'warn' | 'error' = 'info') => {
    showAlert(msg, tone);
  }, []);

  const applyTextRef = useRef<(text: string) => Promise<void>>(async () => {});

  useEffect(() => {
    void initStore()
      .then(() => setReady(true))
      .catch((e: unknown) => showToast(friendlyError(e, c.readError)));
    return subscribe(() => setTick((n) => n + 1));
  }, []);

  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    setComposerOpen(true);
  });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (ev) => {
    const text = ev.results?.[0]?.transcript?.trim();
    if (!text) return;
    setDraft(text);
    if (ev.isFinal) {
      void applyTextRef.current(text).then(() => setDraft(''));
    }
  });
  useSpeechRecognitionEvent('error', (ev) => {
    setListening(false);
    const code = ev.error || '';
    if (code === 'aborted') return;
    showToast(
      code === 'not-allowed'
        ? c.micBlocked
        : code === 'no-speech'
          ? c.noSpeech
          : c.dictationError,
      'warn',
    );
  });

  const trip = useMemo(() => {
    tick;
    return getActiveTrip();
  }, [tick]);

  const total = tripTotal(trip);
  const budget = Number(trip?.budget) || 0;
  const usage = budgetUsage(total, budget);
  const pct = usage.usedPct;
  const over = usage.over;

  const shopProfile = useMemo(() => {
    void tick;
    return getShopProfile();
  }, [tick]);

  useEffect(() => {
    if (!ready || trip) return;
    setStartBudget(String(getState().settings.budgetDefault || ''));
  }, [ready, trip]);

  const habits = useMemo(() => {
    tick;
    return recentHabitSuggestions(8).filter((h) => !findCartItemByName(h.name) && !foodConflict(getPlanning().profile, [h.name]));
  }, [tick]);

  const profileHints = useMemo(() => {
    void tick;
    return profileBuySuggestions(
      shopProfile,
      trip?.items || [],
      getProducts(),
      4,
    ).filter((h) => !findCartItemByName(h.name) && !foodConflict(getPlanning().profile, [h.name]));
  }, [tick, shopProfile, trip]);

  const liveCats = useMemo(() => {
    void tick;
    const catalog = mergeCategories(getCustomCategories());
    if (!trip?.items?.length) {
      return {
        bars: [] as ReturnType<typeof categoryBars>,
        blurb: null as ReturnType<typeof shareBlurb> | null,
        catalog,
      };
    }
    return {
      bars: categoryBars([trip], catalog),
      blurb: shareBlurb(categoryBreakdown(trip)),
      catalog,
    };
  }, [tick, trip]);

  async function ensureTrip(): Promise<Trip> {
    const t = getActiveTrip();
    if (t && t.status !== 'closed') return t;
    return startTrip({ budget: getState().settings.budgetDefault });
  }

  async function commitAdd(
    parsedItem: {
      name: string;
      qty: number;
      unit: string;
      amount: number | null;
      category: string;
      qtyExplicit?: boolean;
      amountExplicit?: boolean;
      unitPrice?: number | null;
      packQty?: number;
      packUnit?: string;
      needsConfirm?: boolean;
      confirmReason?: string;
    },
    opts?: { fromHabit?: boolean },
  ) {
    await ensureTrip();
    const item = { ...parsedItem };
    const habit = suggestFromHistory(item.name);
    const bare = !item.qtyExplicit && !item.amountExplicit;

    // Solo nombre → llena qty/unidad/precio como el mes pasado / última vez.
    if (habit && (bare || opts?.fromHabit)) {
      if (!item.qtyExplicit || opts?.fromHabit) {
        item.qty = habit.qty;
        item.unit = habit.unit;
      }
      if (!item.amountExplicit || opts?.fromHabit) {
        item.amount = habit.amount;
      }
      if (!item.category || item.category === 'otros') item.category = habit.category;
    } else {
      const prev = lastPriceFor(item.name);
      if (item.amount == null && prev) {
        const amt = prev.amountFor(Number(item.qty) || 1);
        if (amt != null) item.amount = amt;
        if (!item.unit || item.unit === 'und') item.unit = prev.unit;
      }
    }

    const qty = Number(item.qty) || 1;
    const unit = item.unit || 'und';
    const mass = suggestMassCoerce(qty, unit);
    if (mass) {
      showToast(`¿${mass.from} ${formatUnit(unit, mass.from)} eran ${mass.to} ${formatUnit(unit, mass.to)}? Ábrelo y confirma la cantidad.`);
    }
    let existing = findCartItemByName(item.name);
    // Conserva separadas las presentaciones distintas del mismo producto.
    if (existing && item.packQty) {
      const samePack = (other: CartItem) =>
        (other.unit || 'und') === unit &&
        (!other.packQty || (other.packQty === item.packQty && other.packUnit === item.packUnit));
      const candidates = (getActiveTrip()?.items || []).filter((other) => nameKey(other.name) === nameKey(item.name));
      const match = candidates.find(samePack);
      if (match) existing = match;
      else if (existing.packQty && (existing.unit || 'und') === unit) existing = null;
    }
    if (existing) {
      const sameUnit = (existing.unit || 'und') === unit;
      if (!sameUnit) {
        await addItem({
          name: item.name,
          qty,
          unit,
          amount: item.amount ?? null,
          category: item.category || existing.category || 'otros',
          unitPrice: item.unitPrice ?? null,
          packQty: item.packQty ?? null,
          packUnit: item.packUnit ?? null,
        });
        showToast(c.added(item.name));
        return;
      }
      const nextQty = Number(existing.qty) + qty;
      const nextAmount =
        item.amount != null && existing.amount != null
          ? Number(existing.amount) + Number(item.amount)
          : item.amount ?? existing.amount;
      await updateItem(existing.id, {
        qty: nextQty,
        unit: existing.unit,
        amount: nextAmount,
        category: existing.category || item.category,
        packQty: item.packQty ?? existing.packQty,
        packUnit: item.packUnit ?? existing.packUnit,
      });
      showToast(c.addedAgain(existing.name));
    } else {
      await addItem({
        name: item.name,
        qty,
        unit,
        amount: item.amount ?? null,
        category: item.category || 'otros',
        unitPrice: item.unitPrice ?? null,
        packQty: item.packQty ?? null,
        packUnit: item.packUnit ?? null,
      });
      if (habit && (bare || opts?.fromHabit)) showToast(`Agregué ${item.name} · ${habit.label}`);
      else showToast(c.added(item.name));
    }
  }

  async function settlePending(
    item: {
      name: string;
      qty: number;
      unit: string;
      amount: number | null;
      category: string;
      unitPrice?: number | null;
      packQty?: number;
      packUnit?: string;
      needsConfirm?: boolean;
      discount?: number;
      discountPercent?: number;
    },
    confirmedAmount: number | null,
    intent: 'add' | 'update' | 'remove' | 'repeat',
    unitPrice?: number,
  ) {
    const amount = applyPendingDiscount(confirmedAmount, item);
    if (confirmedAmount != null && amount == null) {
      showToast('El descuento debe ser menor que el precio. No cambié el carrito.', 'warn');
      return;
    }
    if (intent === 'update') {
      const tripNow = getActiveTrip();
      const match =
        item.name === 'producto' && tripNow?.items.length
          ? tripNow.items[tripNow.items.length - 1]
          : tripNow
            ? findItemMatches(tripNow.items, item.name)[0]
            : null;
      if (match) {
        await updateItem(match.id, { qty: item.qty, unit: item.unit, amount, unitPrice: unitPrice ?? null,
          ...(item.packQty ? { packQty: item.packQty, packUnit: item.packUnit } : {}) });
        showToast(`Actualicé ${match.name}`);
        return;
      }
    }
    await commitAdd({
      ...item,
      amount,
      unitPrice: unitPrice ?? item.unitPrice ?? null,
      qtyExplicit: true,
      amountExplicit: true,
    });
  }

  async function applyText(text: string) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    try {
    const parsed = parseUtterance(text);
    if (parsed.intent === 'invalid') {
      showToast(parsed.reason || 'Esa entrada no cuadra. No cambié el carrito.', 'warn');
      return;
    }
    if (parsed.intent === 'unknown' || parsed.confidence < 0.35) {
      showToast('No entendí ese producto. Prueba así: “papa 8 mil”', 'warn');
      return;
    }
    if (parsed.item?.name && !/[a-záéíóúñü]/i.test(parsed.item.name)) {
      showToast('No entendí ese producto. Escribe el nombre, por ejemplo “papa 8 mil”.', 'warn');
      return;
    }
    if (parsed.intent === 'checkout') {
      showToast('Cuando termines, dale a Cerrar compra');
      return;
    }
    if (parsed.intent === 'sync') {
      showToast('El envío a Delfos todavía no está disponible');
      return;
    }

    const t = await ensureTrip();

    if (parsed.intent === 'update' && /\bmarca\b/.test(text.toLowerCase()) && parsed.item?.amount == null) {
      showToast('Dime el nombre nuevo. No cambio la marca solo.');
      return;
    }

    if (parsed.item?.needsConfirm) {
      setPendingAsk(parsed.item.confirmReason || 'Confirma cantidad y precio antes de sumar.');
      setPendingItem(parsed.item);
      setPendingIntent(parsed.intent === 'update' ? 'update' : 'add');
      setDraft(text);
      return;
    }
    setPendingAsk(null);
    setPendingItem(null);

    if (parsed.intent === 'repeat' && parsed.item) {
      const prev = findCartItemByName(parsed.item.name) || findItemMatches(t.items, parsed.item.name)[0];
      if (!prev) {
        showToast('No encontré ese producto para volver a comprarlo');
        return;
      }
      await commitAdd({
        name: prev.name,
        qty: prev.qty,
        unit: prev.unit,
        amount: prev.amount,
        category: prev.category,
        qtyExplicit: true,
        amountExplicit: prev.amount != null,
      });
      return;
    }

    if (parsed.intent === 'add' && parsed.item) {
      await commitAdd(parsed.item);
      return;
    }

    if (!parsed.item) return;
    const sameUnit =
      parsed.item.name === 'producto'
        ? t.items.filter((it) => it.unit === parsed.item!.unit)
        : [];
    const matches =
      parsed.item.name === 'producto' && t.items.length
        ? [sameUnit.length ? sameUnit[sameUnit.length - 1] : t.items[t.items.length - 1]]
        : findItemMatches(t.items, parsed.item.name);
    if (!matches.length) {
      if (parsed.intent === 'update') {
        await commitAdd(parsed.item);
        return;
      }
      showToast('Eso no está en el carrito todavía');
      return;
    }
    const m = matches[0];
    if (parsed.intent === 'remove') {
      await removeItem(m.id);
      showToast(c.removedGeneric);
      return;
    }
    const next = revisedLine(m, parsed.item);
    await updateItem(m.id, {
      qty: next.qty,
      unit: parsed.item.unit && parsed.item.qtyExplicit ? parsed.item.unit : m.unit,
      amount: next.amount,
      ...(parsed.item.packQty ? { packQty: parsed.item.packQty, packUnit: parsed.item.packUnit } : {}),
    });
    showToast(`Actualicé ${m.name}`);
    } finally {
      applyingRef.current = false;
    }
  }

  applyTextRef.current = applyText;

  async function submitDraft() {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    await applyText(text);
  }

  useEffect(() => {
    if (!listening || reduced) {
      micPulse.stopAnimation();
      micPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(micPulse, { toValue: 1, duration: 850, useNativeDriver: true }),
        Animated.timing(micPulse, { toValue: 0, duration: 850, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, micPulse, reduced]);

  function focusDraft() {
    draftRef.current?.focus();
  }

  function openComposer() {
    setComposerOpen(true);
    setTimeout(() => focusDraft(), 80);
  }

  function closeComposer() {
    if (listening) stopListening();
    setComposerOpen(false);
  }

  async function onMic() {
    if (listening) {
      stopListening();
      return;
    }
    try {
      setComposerOpen(true);
      if (!speechAvailable()) {
        showToast(c.micUnavailable);
        setTimeout(() => focusDraft(), 80);
        return;
      }
      setDraft('');
      showToast('Te escucho…');
      await startListening('es-CO');
    } catch (e: unknown) {
      showToast(friendlyError(e, c.micError));
      setListening(false);
    }
  }

  function commitTripBudget() {
    const raw = budgetEditRef.current;
    if (raw == null) return;
    budgetEditRef.current = null;
    setBudgetEdit(null);
    const n = Number(String(raw).replace(/\D/g, ''));
    if (!Number.isFinite(n) || n < 0) return;
    const current = Number(getActiveTrip()?.budget) || 0;
    void updateActiveTripBudget(n).then(() => {
      if (n !== current) showToast(c.budgetUpdated);
    });
  }

  async function onStart() {
    const raw = String(startBudget).replace(/\D/g, '');
    const budget = raw ? Number(raw) : getState().settings.budgetDefault;
    await startTrip({ budget });
    showToast(c.started);
  }

  function onFinish() {
    const t = getActiveTrip();
    if (!t?.items?.length) {
      showToast(c.closeEmpty);
      return;
    }
    setCheckoutOpen(true);
  }

  async function quickHabit(h: HistorySuggestion) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    try {
    await commitAdd(
      {
        name: h.name,
        qty: h.qty,
        unit: h.unit,
        amount: h.amount,
        category: h.category,
        qtyExplicit: true,
        amountExplicit: h.amount != null,
      },
      { fromHabit: true },
    );
    } finally {
      applyingRef.current = false;
    }
  }

  async function quickProfileHint(h: {
    name: string;
    qty: number;
    unit: string;
    amount: number | null;
    category: string;
  }) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    try {
    await commitAdd(
      {
        name: h.name,
        qty: h.qty,
        unit: h.unit,
        amount: h.amount,
        category: h.category,
        qtyExplicit: true,
        amountExplicit: h.amount != null,
      },
      { fromHabit: true },
    );
    showToast(c.added(h.name));
    } finally {
      applyingRef.current = false;
    }
  }

  if (!ready) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const allItems = [...(trip?.items || [])].reverse();
  const items = trackQuery.trim()
    ? allItems.filter((it) => textMatches(it.name || '', trackQuery))
    : allItems;

  const suggestionInner =
    !!habits.length || !!profileHints.length ? (
      <View>
        {!!habits.length && (
          <>
            <Text style={styles.chipsLabel}>
              {habits.some((h) => h.source === 'last-month') ? uiCopy.habitsLastMonth : uiCopy.habitsAgain}
            </Text>
            <View style={styles.chipsRow}>
              {habits.map((h) => {
                return (
                  <Pressable
                    key={h.name}
                    style={({ pressed }) => [styles.habitCard, pressed && (reduced ? { opacity: 0.85 } : { transform: [{ scale: motion.pressScale }] })]}
                    onPress={() => void quickHabit(h)}
                    accessibilityRole="button"
                  >
                    <ProductIcon name={h.name} category={h.category} size={28} />
                    <View style={styles.habitBody}>
                      <Text style={styles.habitName}>
                        {h.name}
                      </Text>
                      <Text style={styles.habitMeta}>
                        {formatQty(h.qty, h.unit)}
                      </Text>
                      {h.amount != null && (
                        <Text style={styles.habitAmt}>
                          {formatCop(h.amount)}
                        </Text>
                      )}
                    </View>
                    <Icon name="plus" size={18} color={colors.primary} />
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
        {!!profileHints.length && (
          <>
            {habits.length ? (
              <Text style={[styles.chipsLabel, { marginTop: 10 }]}>{uiCopy.ideasForTrip}</Text>
            ) : null}
            <View style={styles.chipsRow}>
              {profileHints.map((h) => {
                return (
                  <Pressable
                    key={`hint-${h.name}`}
                    style={({ pressed }) => [
                      styles.habitCard,
                                            pressed && (reduced ? { opacity: 0.85 } : { transform: [{ scale: motion.pressScale }] }),
                    ]}
                    onPress={() => void quickProfileHint(h)}
                    accessibilityRole="button"
                  >
                    <ProductIcon name={h.name} category={h.category} size={28} />
                    <View style={styles.habitBody}>
                      <Text style={styles.habitName}>
                        {h.name}
                      </Text>
                      <Text style={styles.habitMeta}>
                        {h.why}
                      </Text>
                      <Text style={styles.habitAmt}>
                        {formatQty(h.qty, h.unit)}
                        {h.amount != null ? ` · ${formatCop(h.amount)}` : ''}
                      </Text>
                    </View>
                    <Icon name="plus" size={18} color={colors.primary} />
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </View>
    ) : null;

  const suggestionBlock = (
    <View style={styles.recommendations}>
      <Text style={typography.section} accessibilityRole="header">{uiCopy.ideasTitle}</Text>
      <Text style={[typography.label, { marginTop: space.sm, marginBottom: space.sm }]}>
        {uiCopy.planning.suggestionStyle}
      </Text>
      <ProfilePicker
        compact
        value={shopProfile}
        onChange={(id) => {
          void setShopProfile(id).then(() =>
            showToast(shopProfileMeta(id).chip),
          );
        }}
      />
      {suggestionInner ? (
        <ExpandableSection
          title={uiCopy.ideasProfile(shopProfileMeta(shopProfile).label)}
          style={{ marginHorizontal: 0, marginTop: space.md, marginBottom: 0 }}
        >
          {suggestionInner}
        </ExpandableSection>
      ) : (
        <Text style={[typography.body, { color: colors.secondary, marginTop: space.sm }]}>{c.noSuggestions}</Text>
      )}
    </View>
  );

  const budgetMessage =
    budget <= 0
      ? uiCopy.budgetNone
      : over
        ? uiCopy.budgetOver(formatCop(usage.excess))
        : pct >= 80
          ? uiCopy.budgetLow(formatCop(usage.remaining))
          : uiCopy.budgetLeft(formatCop(usage.remaining));
  const pageTitle = (
    <View style={styles.pageTitle}>
      <Text style={typography.title} accessibilityRole="header">{c.title}</Text>
      <Text style={[typography.body, { color: colors.secondary }]}>
        {trip ? c.subtitleActive : c.subtitleInactive}
      </Text>
    </View>
  );

  const planningActions = (
    <View style={{ paddingHorizontal: space.lg, marginTop: space.md, gap: space.md }}>
      <View style={styles.bentoRow}>
        {([
          { id: 'proposal', label: uiCopy.proposal.title, image: 'propuesta-lista', bg: colors.plan, fg: colors.onPlan },
          { id: 'compare', label: uiCopy.compare.title, image: 'comparar-productos', bg: colors.compare, fg: colors.onCompare },
        ] as const).map((action) => (
          <Pressable
            key={action.id}
            onPress={() => setPlanningView(action.id)}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={({ pressed }) => [
              styles.actionTile,
              { backgroundColor: action.bg },
              small && { padding: space.md },
              pressed && { opacity: 0.92, transform: reduced ? [] : [{ scale: motion.pressScale }] },
            ]}
          >
            <Text style={[styles.actionTitle, { color: action.fg }, small && { fontSize: 15, lineHeight: 20 }]}>
              {action.label}
            </Text>
            <View style={styles.actionBottom}>
              <View style={styles.actionArrow}>
                <Icon name="arrow-right" size={17} color={action.id === 'proposal' ? colors.plan : colors.onCompare} />
              </View>
              <Illustration name={action.image} size={small ? 56 : 68} />
            </View>
          </Pressable>
        ))}
      </View>
      {!trackQuery.trim() ? <ExpiryPanel navigation={expiryNavigation} onExploreRecipes={onExploreRecipes} /> : null}
    </View>
  );

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + space.sm,
          paddingBottom: trip
            ? floatingDockBottom(insets.bottom) + keyboardInset + (dockHeight || (composerOpen ? 128 : FAB_SIZE + 36)) + space.sm
            : 0,
        },
      ]}
    >
      <StatusBar style="dark" />

      <View style={styles.brandRow}>
        <TourTarget id="tour-brand" style={styles.brandTour}>
          <BrandLogo width={small ? 136 : 156} />
        </TourTarget>
        <View style={{ flex: 1 }} />
        {!!trip && (
          <IconButton
            onPress={() => {
              setTrackOpen((v) => {
                const next = !v;
                if (!next) setTrackQuery('');
                else setTimeout(() => {
                  listRef.current?.scrollToOffset({ offset: cartY.current, animated: !reduced });
                  trackRef.current?.focus?.();
                }, 80);
                return next;
              });
            }}
            accessibilityLabel={uiCopy.searchCart}
            selected={trackOpen}
          >
            <Icon name="search" size={22} color={trackOpen ? colors.primary : colors.secondary} />
          </IconButton>
        )}
        {onOpenSettings && (
          <IconButton onPress={onOpenSettings} accessibilityLabel={uiCopy.settings}>
            <Icon name="sliders-horizontal" size={22} />
          </IconButton>
        )}
      </View>

      {!trip ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: navPillTop(insets.bottom) + keyboardInset + space.lg }}
        >
        {pageTitle}
        <Surface tone="brand" style={[styles.hero, small && { padding: space.lg }]}>
          <View style={{ gap: space.xs }}>
            <View style={styles.heroMain}>
              <Text style={[typography.section, styles.flex, { color: colors.onPrimary }, small && { fontSize: 18, lineHeight: 23 }]} accessibilityRole="header">{uiCopy.startTitle}</Text>
              <Illustration name="presupuesto" size={small ? 56 : 80} />
            </View>
            <Text style={styles.heroText}>{uiCopy.startText}</Text>
          </View>
          <View style={styles.startBudget}>
            <Text style={styles.startBudgetLabel}>{uiCopy.startBudget}</Text>
            <Input
              value={startBudget ? Number(startBudget).toLocaleString('es-CO') : ''}
              onChangeText={(t) => setStartBudget(t.replace(/[^\d]/g, ''))}
              keyboardType="number-pad"
              placeholder={c.budgetPlaceholder}
              accessibilityLabel={uiCopy.startBudget}
              returnKeyType="done"
              onSubmitEditing={() => void onStart()}
            />
            <Text style={[typography.caption, { color: colors.onPrimary }]}>{uiCopy.startBudgetHint}</Text>
            <TourTarget id="tour-start">
              <Button
                label={uiCopy.startCta}
                variant="secondary"
                icon="arrow-right"
                onPress={() => void onStart()}
                style={{ minHeight: layout.primaryButtonHeight, borderColor: colors.surface }}
              />
            </TourTarget>
          </View>
        </Surface>
        {planningActions}
        {suggestionBlock}
        </ScrollView>
      ) : (
        <FlatList
          ref={listRef}
          style={styles.listFlex}
          data={items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={[styles.list, { paddingBottom: 16 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View>
              {pageTitle}
              <Surface tone="brand" style={[styles.hero, small && { padding: space.lg }]}>
                <View style={styles.heroMain}>
                  <View style={styles.flex}>
                    <Text style={[typography.label, { color: colors.onPrimary }]}>{uiCopy.totalLabel}</Text>
                    <Money
                      value={total}
                      size="hero"
                      tone="brand"
                      style={[
                        { marginVertical: space.xs },
                        (small || formatCop(total).length > 9) && { fontSize: 28, lineHeight: 34 },
                      ]}
                    />
                    {budgetEdit == null ? (
                      <Pressable
                        onPress={() => {
                          const next = String(budget || '');
                          budgetEditRef.current = next;
                          setBudgetEdit(next);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={uiCopy.editBudget}
                        accessibilityHint={budget > 0 ? uiCopy.common.budget(formatCop(budget)) : uiCopy.budgetNone}
                        style={({ pressed }) => [styles.budgetHit, pressed && { opacity: 0.8 }]}
                      >
                        <Text style={styles.heroBudget}>
                          {budget > 0 ? uiCopy.common.budget(formatCop(budget)) : c.setBudget}
                        </Text>
                        <Icon name="chevron-right" size={16} color={colors.onPrimary} />
                      </Pressable>
                    ) : (
                      <View style={{ gap: space.xs, marginVertical: space.xs }}>
                        <Text style={[typography.label, { color: colors.onPrimary }]}>{uiCopy.budgetLabel}</Text>
                        <TextInput
                          value={budgetEdit}
                          onChangeText={(t) => {
                            budgetEditRef.current = t;
                            setBudgetEdit(t);
                          }}
                          keyboardType="number-pad"
                          selectTextOnFocus
                          autoFocus
                          returnKeyType="done"
                          accessibilityLabel={uiCopy.editBudget}
                          onSubmitEditing={commitTripBudget}
                          onBlur={commitTripBudget}
                          style={styles.budgetInput}
                        />
                      </View>
                    )}
                    {budget > 0 ? (
                      <Text style={[typography.label, { color: colors.onPrimary, fontVariant: ['tabular-nums'] }]}>
                        {over || pct >= 80 ? '⚠️ ' : ''}{budgetMessage}
                      </Text>
                    ) : null}
                  </View>
                  {budgetEdit == null ? (
                    <Illustration name="proponer-mercado" size={small ? 72 : formatCop(total).length > 9 ? 72 : 104} />
                  ) : null}
                </View>
                {budget > 0 ? (
                  <View style={{ gap: space.xs }}>
                    <ProgressBar value={pct} tone="hero" accessibilityLabel={uiCopy.budgetLabel} />
                    <Text style={[typography.caption, { color: colors.onPrimary, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>
                      {uiCopy.budgetUsed(formatUsedPct(pct))}
                    </Text>
                  </View>
                ) : null}
              </Surface>
              {planningActions}

              <View style={styles.cartHeader} onLayout={(e) => { cartY.current = e.nativeEvent.layout.y; }}>
                <Text style={[typography.section, styles.flex]} accessibilityRole="header">
                  {trackQuery.trim()
                    ? uiCopy.cartSearchCount(items.length, allItems.length)
                    : <>{c.cart}<Text style={styles.cartCount}>{c.cartCount(allItems.length)}</Text></>}
                </Text>
                <Button
                  label={uiCopy.addProduct}
                  icon="plus"
                  variant="ghost"
                  onPress={openComposer}
                  accessibilityLabel={c.addToCart}
                  style={{ paddingHorizontal: space.sm, gap: space.xs }}
                />
              </View>

              {trackOpen && (
                <View style={styles.trackRow}>
                  <Input
                    inputRef={trackRef}
                    style={styles.trackInput}
                    value={trackQuery}
                    onChangeText={setTrackQuery}
                    placeholder={uiCopy.searchPlaceholder}
                    autoCapitalize="none"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    accessibilityLabel={uiCopy.searchPlaceholder}
                  />
                  <IconButton
                    icon="close"
                    accessibilityLabel={c.clearSearch}
                    onPress={() => {
                      setTrackQuery('');
                      setTrackOpen(false);
                    }}
                  />
                </View>
              )}
            </View>
          }
          ListFooterComponent={
            <View>
              {liveCats.bars.length > 0 && (
                <View style={styles.statsBtnRow}>
                  <Pressable
                    onPress={() => setTripStatsOpen(true)}
                    style={({ pressed }) => [styles.statsBtn, pressed && { opacity: 0.75 }]}
                    accessibilityRole="button"
                    accessibilityLabel={c.stats}
                  >
                    <Icon name="chart-no-axes-combined" size={20} color={colors.secondary} />
                    <Text style={styles.statsBtnTxt}>{uiCopy.tripStats}</Text>
                    <Icon name="chevron-right" size={18} color={colors.secondary} />
                  </Pressable>
                </View>
              )}
              {!trackQuery.trim() ? suggestionBlock : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.cartEmpty}>
              <Text style={typography.section}>{trackQuery.trim() ? uiCopy.emptySearchTitle : uiCopy.emptyCartTitle}</Text>
              <Text style={[typography.body, { color: colors.secondary }]}>
                {trackQuery.trim() ? uiCopy.emptySearchText : uiCopy.emptyCartText}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const meta = categoryMeta(item.category, liveCats.catalog);
            const edge =
              items.length === 1 ? 'only' : index === 0 ? 'first' : index === items.length - 1 ? 'last' : 'middle';
            const pack = item.packQty ? c.pack(String(item.packQty).replace('.', ','), formatUnit(item.packUnit || c.unit, item.packQty)) : '';
            const review = item.needsReview ? ` · ${uiCopy.reviewQty}` : '';
            return (
              <View style={styles.cartRow}>
                <SwipeableRow
                  flush
                  corner={edge}
                  open={swipeOpenId === item.id}
                  onOpenChange={(open) => setSwipeOpenId(open ? item.id : null)}
                  onPress={() => setEditItem(item)}
                  onDelete={() => {
                    const go = () => {
                      void removeItem(item.id).then(() => {
                        setSwipeOpenId(null);
                        showToast(c.removed(item.name));
                      });
                    };
                    if (Platform.OS === 'web') {
                      if (typeof window === 'undefined' || window.confirm(c.removeQuestion(item.name))) go();
                      return;
                    }
                    Alert.alert(c.removeProduct, c.removeQuestion(item.name), [
                      { text: c.cancelRemove, style: 'cancel', onPress: () => setSwipeOpenId(null) },
                      { text: c.remove, style: 'destructive', onPress: go },
                    ]);
                  }}
                >
                  <ProductRow
                    icon={meta.emoji}
                    category={item.category}
                    photo={item.photoDataUrl}
                    name={item.name}
                    meta={`${formatQty(item.qty, item.unit)} · ${meta.label}${review}${pack}${item.brand ? ` · ${item.brand}` : ''}${item.amount == null && item.estimatedAmount ? ` · ${uiCopy.planning.estimated(formatCop(item.estimatedAmount))}` : ''}`}
                    amount={item.amount == null ? (item.estimatedAmount ? uiCopy.planning.pending : uiCopy.noPrice) : formatCop(item.amount)}
                    missing={item.amount == null}
                    edge={edge}
                  />
                </SwipeableRow>
              </View>
            );
          }}
        />
      )}

      {trip && (
        <View
          pointerEvents="box-none"
          onLayout={(e) => setDockHeight(Math.ceil(e.nativeEvent.layout.height))}
          style={[
            styles.dock,
            {
              bottom: floatingDockBottom(insets.bottom) + keyboardInset,
              left: Math.max(composerOpen && winW < 360 ? space.sm : space.lg, insets.left),
              right: Math.max(composerOpen && winW < 360 ? space.sm : space.lg, insets.right),
            },
          ]}
        >
          {pendingAsk && pendingItem ? (
            <View style={styles.confirmCard}>
              <Text style={styles.confirmAsk}>{pendingAsk}</Text>
              <View style={styles.confirmRow}>
                <Pressable
                  onPress={() => {
                    if (applyingRef.current) return;
                    const item = pendingItem;
                    setPendingAsk(null);
                    setPendingItem(null);
                    setDraft('');
                    const low = item.amount != null && item.amount > 0 && item.amount < 100;
                    const amount = low ? Number(item.amount) * 1000 : item.amount;
                    applyingRef.current = true;
                    void settlePending(item, amount, pendingIntent).finally(() => {
                      applyingRef.current = false;
                    });
                  }}
                  style={({ pressed }) => [styles.confirmBtn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={c.totalPrice}
                >
                  <Text style={styles.confirmBtnTxt}>
                    {pendingItem.amount != null && pendingItem.amount < 100
                      ? c.thousandsTotal(pendingItem.amount)
                      : c.wasTotal}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (applyingRef.current) return;
                    const item = pendingItem;
                    const raw = Number(item.amount) || 0;
                    const unitPrice = raw > 0 && raw < 100 ? raw * 1000 : raw;
                    setPendingAsk(null);
                    setPendingItem(null);
                    setDraft('');
                    applyingRef.current = true;
                    void settlePending(
                      item,
                      lineFromSpokenUnitPrice(Number(item.qty) || 1, item.unit, unitPrice),
                      pendingIntent,
                      unitPrice,
                    ).finally(() => {
                      applyingRef.current = false;
                    });
                  }}
                  style={({ pressed }) => [styles.confirmBtn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={c.unitPrice}
                >
                  <Text style={styles.confirmBtnTxt}>
                    {pendingItem.unit === 'lb'
                      ? c.wasPound
                      : pendingItem.unit === 'kg' || pendingItem.unit === 'g'
                        ? c.wasKilo
                        : pendingItem.unit === 'lt' || pendingItem.unit === 'ml'
                          ? c.wasLiter
                          : pendingItem.amount != null && pendingItem.amount < 100
                            ? c.thousandsEach(pendingItem.amount)
                            : c.wasEach}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          {composerOpen ? (
            <View style={[styles.composer, winW < 360 && { paddingHorizontal: space.xs }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: winW < 360 ? 0 : space.xs, marginBottom: space.xs }}>
                <Button
                  label={uiCopy.closeTrip}
                  variant="secondary"
                  onPress={onFinish}
                  disabled={!trip?.items?.length}
                  style={{ paddingHorizontal: winW < 360 ? space.xs + 2 : space.sm }}
                />
                <Button
                  label={uiCopy.expiry.composer}
                  accessibilityLabel={uiCopy.expiry.composerLabel}
                  variant="ghost"
                  style={{ marginLeft: 'auto', paddingHorizontal: winW < 360 ? 2 : space.xs }}
                  disabled={listening}
                  onPress={() => setExpiryDraft(draft)}
                />
                <Pressable
                  onPress={closeComposer}
                  style={({ pressed }) => [styles.composerClose, pressed && { opacity: 0.75 }]}
                  accessibilityRole="button"
                  accessibilityLabel={c.closeComposer}
                >
                  <Icon name="close" size={20} color={colors.secondary} />
                </Pressable>
              </View>
              <View style={styles.composerRow}>
                <TextInput
                  ref={draftRef}
                  style={styles.composerInput}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={listening ? c.listening : c.composerPlaceholder}
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  onSubmitEditing={() => void submitDraft()}
                  editable={!listening}
                  accessibilityLabel={c.composerLabel}
                  submitBehavior="submit"
                />
                <View style={styles.micWrap}>
                  {listening && (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.micPulse,
                        {
                          opacity: micPulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.45, 0],
                          }),
                          transform: [
                            {
                              scale: micPulse.interpolate({
                                inputRange: [0, 1],
                                outputRange: [1, 1.35],
                              }),
                            },
                          ],
                        },
                      ]}
                    />
                  )}
                  <Pressable
                    style={({ pressed }) => [
                      styles.mic,
                      listening && styles.micOn,
                      pressed && (reduced ? { opacity: 0.85 } : { transform: [{ scale: motion.pressScale }] }),
                    ]}
                    onPress={() => void onMic()}
                    accessibilityRole="button"
                    accessibilityLabel={listening ? c.stopListening : c.dictate}
                    accessibilityState={{ selected: listening }}
                  >
                    {listening ? <StopGlyph /> : <MicGlyph />}
                  </Pressable>
                </View>
                {!!draft.trim() && !listening ? (
                  <Pressable
                    style={({ pressed }) => [styles.composerSubmit, pressed && { opacity: 0.85 }]}
                    onPress={() => void submitDraft()}
                    accessibilityRole="button"
                    accessibilityLabel={c.submit}
                  >
                    <Icon name="arrow-up" size={22} color={colors.onPrimary} />
                  </Pressable>
                ) : null}
              </View>
              {listening && <Text style={styles.listenHint}>{c.listeningHint}</Text>}
            </View>
          ) : (
            <View style={styles.fabRow}>
              <Button
                label={uiCopy.closeTrip}
                variant="secondary"
                onPress={onFinish}
                disabled={!trip?.items?.length}
                style={{ flex: 1, minWidth: 0, minHeight: layout.primaryButtonHeight, paddingHorizontal: space.sm }}
                wrap
              />
              <View style={styles.addGrow}>
                <Button
                  label={uiCopy.addProduct}
                  icon="plus"
                  onPress={openComposer}
                  accessibilityLabel={uiCopy.addProductA11y}
                  style={{ alignSelf: 'stretch', paddingHorizontal: space.sm, gap: space.xs }}
                />
              </View>
            </View>
          )}
        </View>
      )}

      {planningView === 'proposal' ? (
        <MarketProposal visible onClose={() => setPlanningView(null)} />
      ) : null}
      {planningView === 'compare' ? (
        <CompareProducts visible onClose={() => setPlanningView(null)} />
      ) : null}

      <ExpiryAddSheet
        visible={expiryDraft !== null}
        initialText={expiryDraft || ''}
        onClose={() => setExpiryDraft(null)}
        onAdded={() => {
          setExpiryDraft(null);
          setDraft('');
        }}
      />

      <ItemEditSheet
        item={editItem}
        visible={!!editItem}
        onClose={() => setEditItem(null)}
        onSave={(patch) => {
          if (!editItem) return;
          void updateItem(editItem.id, patch).then(() => {
            setEditItem(null);
            showToast(c.saved);
          }).catch((err) => {
            showToast(friendlyError(err, c.saveError), 'warn');
          });
        }}
        onRemove={(id) => {
          void removeItem(id).then(() => {
            setEditItem(null);
            showToast(c.removedGeneric);
          });
        }}
      />

      {trip && (
        <CheckoutSheet
          visible={checkoutOpen}
          trip={trip}
          onClose={() => setCheckoutOpen(false)}
          onDone={(msg) => showToast(msg)}
        />
      )}

      <TripStatsSheet
        visible={tripStatsOpen}
        onClose={() => setTripStatsOpen(false)}
        bars={liveCats.bars}
        blurb={liveCats.blurb}
        catalog={liveCats.catalog}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  listFlex: { flex: 1 },
  brandTour: { borderRadius: radius.md, alignSelf: 'flex-start' },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  pageTitle: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg, gap: 2 },
  bentoRow: { flexDirection: 'row', gap: space.md },
  hero: {
    marginHorizontal: space.lg,
    padding: space.xl,
    gap: space.md,
  },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroText: { ...typography.body, color: colors.onPrimary },
  heroBudget: { ...typography.body, color: colors.onPrimary, flexShrink: 1 },
  budgetHit: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs },
  budgetInput: {
    ...field(),
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 18,
    minHeight: 44,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  actionTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 128,
    borderRadius: radius.lg,
    padding: space.lg,
    justifyContent: 'space-between',
    gap: space.xs,
    ...shadow.card,
  },
  actionTitle: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  actionBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 },
  actionArrow: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  cartCount: { fontFamily: fonts.medium, color: colors.secondary, fontVariant: ['tabular-nums'] },
  cartEmpty: { ...card(), marginHorizontal: space.lg, padding: space.lg, gap: space.xs },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.md },
  trackInput: { flex: 1, minWidth: 0 },
  statsBtnRow: { paddingHorizontal: space.lg, marginTop: space.sm },
  statsBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
  },
  statsBtnTxt: { flex: 1, color: colors.text, fontFamily: fonts.semibold, fontSize: 14 },
  recommendations: { marginHorizontal: space.lg, marginTop: space.xxl },
  confirmCard: {
    ...card(),
    padding: space.md,
    gap: space.md,
    marginBottom: space.sm,
    backgroundColor: colors.surface,
  },
  confirmAsk: { color: colors.text, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  confirmRow: { flexDirection: 'row', gap: space.sm },
  confirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: space.sm,
  },
  confirmBtnTxt: { color: colors.onPrimary, fontFamily: fonts.bold, fontSize: 14, textAlign: 'center' },
  chipsLabel: { ...typography.label, marginBottom: space.sm },
  chipsRow: { flexDirection: 'column' },
  habitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  habitEmoji: { fontSize: 24 },
  habitBody: { flex: 1, minWidth: 0 },
  habitName: { color: colors.text, fontSize: 15, fontFamily: fonts.bold },
  habitMeta: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2, fontFamily: fonts.regular },
  habitAmt: { color: colors.text, fontSize: 13, marginTop: 3, fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] },
  list: { gap: 0 },
  cartRow: { marginHorizontal: space.lg },
  dock: { position: 'absolute', zIndex: 40 },
  addGrow: { flex: 1, minWidth: 0 },
  fabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    maxWidth: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
    ...shadow.card,
  },
  composer: {
    ...card(),
    ...shadow.floatingNav,
    backgroundColor: colors.surface,
    padding: space.sm,
    width: '100%',
    maxWidth: '100%',
  },
  composerRow: { flexDirection: 'row', gap: 6, alignItems: 'center', width: '100%', maxWidth: '100%' },
  composerClose: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    flexShrink: 0,
  },
  composerInput: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: 48,
    ...field(),
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 16,
    color: colors.text,
    fontFamily: fonts.regular,
  },
  composerSubmit: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  micWrap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden', borderRadius: radius.pill },
  micPulse: { position: 'absolute', width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.micListen },
  mic: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: colors.micListen },
  listenHint: { marginTop: space.sm, color: colors.danger, fontFamily: fonts.semibold, fontSize: 12 },
  startBudget: { alignSelf: 'stretch', width: '100%', gap: space.sm },
  startBudgetLabel: { ...typography.label, color: colors.onPrimary },
});
