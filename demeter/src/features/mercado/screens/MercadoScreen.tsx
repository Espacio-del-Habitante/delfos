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
  Image,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { colors, radius, space, card, field, type } from '../../../shared/theme';
import {
  BentoGrid,
  BudgetCard,
  BudgetIndicator,
  Button,
  EmptyState,
  ExpandableSection,
  IconButton,
  Input,
  ProductCountCard,
  ProductRow,
  SummaryCard,
} from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { showAlert } from '../../../shared/alerts';
import { shopProfileMeta } from '../../../domain/shopProfiles';
import { formatCop, formatQty, formatUnit } from '../../../shared/format';
import { categoryMeta, mergeCategories } from '../../../domain/categories';
import { parseUtterance, findItemMatches } from '../../../domain/parseUtterance';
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

/** SVG en data-URI: viewBox cuadrado → centro geométrico fiable en el botón. */
const MIC_URI =
  'data:image/svg+xml,' +
  encodeURIComponent(
    // translate(0,0.5): el mic es más pesado arriba; un pelín abajo se ve centrado.
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colors.onPrimary}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(0 0.5)"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0"/><line x1="12" y1="17" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></g></svg>`,
  );

function MicGlyph() {
  return (
    <Image
      source={{ uri: MIC_URI }}
      style={glyph.icon}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

function StopGlyph({ color = colors.onPrimary }: { color?: string }) {
  return <View style={[glyph.stop, { backgroundColor: color }]} accessibilityElementsHidden />;
}

const glyph = StyleSheet.create({
  icon: { width: 20, height: 20 },
  stop: { width: 11, height: 11, borderRadius: 2 },
});

function headerSvg(paths: string, stroke: string) {
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
    )
  );
}

const SEARCH_PATH =
  '<circle cx="11" cy="11" r="7"/><line x1="20.5" y1="20.5" x2="16.2" y2="16.2"/>';
const GEAR_PATH =
  '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>';

function HeaderGlyph({ paths, active }: { paths: string; active?: boolean }) {
  return (
    <Image
      source={{ uri: headerSvg(paths, active ? colors.primary : colors.muted) }}
      style={headerGlyph.icon}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

const headerGlyph = StyleSheet.create({
  icon: { width: 22, height: 22 },
});

type Props = { onOpenSettings?: () => void; onExploreRecipes?: (food: string) => void };

export function MercadoScreen({ onOpenSettings, onExploreRecipes }: Props) {
  const expiryNavigation = useExpiryNavigation();
  const [planningView, setPlanningView] = useState<'proposal' | 'compare' | null>(null);
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const { height: winH } = useWindowDimensions();
  const compact = winH < 700;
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
  } | null>(null);
  // RN tipado de TextInput cambia por SDK; solo necesitamos .focus()
  const draftRef = useRef<any>(null);
  const trackRef = useRef<any>(null);
  const applyingRef = useRef(false);

  const showToast = useCallback((msg: string, tone: 'info' | 'warn' | 'error' = 'info') => {
    showAlert(msg, tone);
  }, []);

  const applyTextRef = useRef<(text: string) => Promise<void>>(async () => {});

  useEffect(() => {
    void initStore()
      .then(() => setReady(true))
      .catch((e: unknown) => showToast(friendlyError(e, 'No pudimos leer tus datos')));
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
        ? 'El micrófono está bloqueado. Activa el permiso y vuelve a intentar.'
        : code === 'no-speech'
          ? 'No te oí. Prueba otra vez o escríbelo.'
          : 'No se pudo dictar. Escríbelo aquí.',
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
    const existing = findCartItemByName(item.name);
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
        showToast(`Agregué ${item.name}`);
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
      showToast(`Sumé otra vez ${existing.name}`);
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
      else showToast(`Agregué ${item.name}`);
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
    },
    amount: number | null,
    intent: 'add' | 'update' | 'remove' | 'repeat',
    unitPrice?: number,
  ) {
    if (intent === 'update') {
      const tripNow = getActiveTrip();
      const match =
        item.name === 'producto' && tripNow?.items.length
          ? tripNow.items[tripNow.items.length - 1]
          : tripNow
            ? findItemMatches(tripNow.items, item.name)[0]
            : null;
      if (match) {
        await updateItem(match.id, { qty: item.qty, unit: item.unit, amount, unitPrice: unitPrice ?? null });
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
      showToast('Lo quité del carrito');
      return;
    }
    const next = revisedLine(m, parsed.item);
    await updateItem(m.id, {
      qty: next.qty,
      unit: parsed.item.unit && parsed.item.qtyExplicit ? parsed.item.unit : m.unit,
      amount: next.amount,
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
    if (!listening) {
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
  }, [listening, micPulse]);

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
        showToast('El micrófono no está disponible. Escríbelo aquí.');
        setTimeout(() => focusDraft(), 80);
        return;
      }
      setDraft('');
      showToast('Te escucho…');
      await startListening('es-CO');
    } catch (e: unknown) {
      showToast(friendlyError(e, 'No pudimos usar el micrófono. Escríbelo o inténtalo otra vez.'));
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
      if (n !== current) showToast('Presupuesto actualizado');
    });
  }

  async function onStart() {
    const raw = String(startBudget).replace(/\D/g, '');
    const budget = raw ? Number(raw) : getState().settings.budgetDefault;
    await startTrip({ budget });
    showToast('Mercado abierto. Ya puedes agregar productos.');
  }

  function onFinish() {
    const t = getActiveTrip();
    if (!t?.items?.length) {
      showToast('Agrega al menos un producto antes de cerrar la compra');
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
    showToast(`Agregué ${h.name}`);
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
                const meta = categoryMeta(h.category, liveCats.catalog);
                return (
                  <Pressable
                    key={h.name}
                    style={({ pressed }) => [styles.habitCard, pressed && { transform: [{ scale: 0.985 }] }]}
                    onPress={() => void quickHabit(h)}
                  >
                    <Text style={styles.habitEmoji}>{meta.emoji}</Text>
                    <View style={styles.habitBody}>
                      <Text style={styles.habitName} numberOfLines={1}>
                        {h.name}
                      </Text>
                      <Text style={styles.habitMeta} numberOfLines={1}>
                        {formatQty(h.qty, h.unit)}
                      </Text>
                      {h.amount != null && (
                        <Text style={styles.habitAmt} numberOfLines={1}>
                          {formatCop(h.amount)}
                        </Text>
                      )}
                    </View>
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
                const meta = categoryMeta(h.category, liveCats.catalog);
                return (
                  <Pressable
                    key={`hint-${h.name}`}
                    style={({ pressed }) => [
                      styles.habitCard,
                      styles.hintCard,
                      pressed && { transform: [{ scale: 0.985 }] },
                    ]}
                    onPress={() => void quickProfileHint(h)}
                  >
                    <Text style={styles.habitEmoji}>{meta.emoji}</Text>
                    <View style={styles.habitBody}>
                      <Text style={styles.habitName} numberOfLines={1}>
                        {h.name}
                      </Text>
                      <Text style={styles.habitMeta} numberOfLines={1}>
                        {h.why}
                      </Text>
                      <Text style={styles.habitAmt} numberOfLines={1}>
                        {formatQty(h.qty, h.unit)}
                        {h.amount != null ? ` · ${formatCop(h.amount)}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </View>
    ) : null;

  const suggestionBlock = suggestionInner ? (
    <ExpandableSection
      title={uiCopy.ideasTitle}
      subtitle={uiCopy.ideasProfile(shopProfileMeta(shopProfile).label)}
    >
      {suggestionInner}
    </ExpandableSection>
  ) : null;

  const budgetMessage =
    budget <= 0
      ? uiCopy.budgetNone
      : over
        ? uiCopy.budgetOver(formatCop(usage.excess))
        : pct >= 80
          ? uiCopy.budgetLow(formatCop(usage.remaining))
          : uiCopy.budgetLeft(formatCop(usage.remaining));
  const budgetTone = budget <= 0 ? 'none' : over ? 'over' : pct >= 80 ? 'low' : 'ok';

  const planningActions = (
    <View style={{ paddingHorizontal: trip ? space.lg : 0, marginVertical: space.sm, gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button
          label={uiCopy.proposal.title}
          onPress={() => setPlanningView('proposal')}
          style={{ flex: 1, minWidth: 0, paddingHorizontal: space.sm }}
          wrap
        />
        <Button
          label={uiCopy.compare.title}
          variant="ghost"
          onPress={() => setPlanningView('compare')}
          style={{ flex: 1, minWidth: 0, paddingHorizontal: space.sm }}
          wrap
        />
      </View>
      {!trackQuery.trim() ? <ExpiryPanel navigation={expiryNavigation} onExploreRecipes={onExploreRecipes} /> : null}
    </View>
  );

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + (compact ? 4 : 8),
          paddingBottom: trip
            ? floatingDockBottom(insets.bottom) + keyboardInset + (composerOpen ? 128 : FAB_SIZE + 36)
            : 0,
        },
      ]}
    >
      <StatusBar style="dark" />

      <View style={styles.brandRow}>
        <TourTarget id="tour-brand" style={styles.brandTour}>
          <View style={styles.brandLockup} accessibilityLabel={uiCopy.brand}>
            <View style={styles.brandMarkWrap}>
              <Image
                source={require('../../../../assets/mercapp-mark.png')}
                style={styles.brandMark}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.brandWord}>
              <Text style={styles.brandMerc}>Merc</Text>
              <Text style={styles.brandApp}>App</Text>
            </Text>
          </View>
        </TourTarget>
        <View style={{ flex: 1 }} />
        {!!trip && (
          <IconButton
            onPress={() => {
              setTrackOpen((v) => {
                const next = !v;
                if (!next) setTrackQuery('');
                else setTimeout(() => trackRef.current?.focus?.(), 80);
                return next;
              });
            }}
            accessibilityLabel={uiCopy.searchCart}
            selected={trackOpen}
          >
            <HeaderGlyph paths={SEARCH_PATH} active={trackOpen} />
          </IconButton>
        )}
        {onOpenSettings && (
          <IconButton onPress={onOpenSettings} accessibilityLabel={uiCopy.settings}>
            <HeaderGlyph paths={GEAR_PATH} />
          </IconButton>
        )}
      </View>

      <View style={styles.profileHome}>
        <ProfilePicker
          compact
          value={shopProfile}
          onChange={(id) => {
            void setShopProfile(id).then(() =>
              showToast(shopProfileMeta(id).chip),
            );
          }}
        />
      </View>

      {!trip ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: navPillTop(insets.bottom) + space.lg }}
        >
        <EmptyState
          icon="🛒"
          title={uiCopy.startTitle}
          text={uiCopy.startText}
          action={
            <View style={styles.startBudget}>
              <Text style={styles.startBudgetLabel}>{uiCopy.startBudget}</Text>
              <Input
                value={startBudget ? Number(startBudget).toLocaleString('es-CO') : ''}
                onChangeText={(t) => setStartBudget(t.replace(/[^\d]/g, ''))}
                keyboardType="number-pad"
                placeholder="200.000"
                accessibilityLabel={uiCopy.startBudget}
                returnKeyType="done"
                onSubmitEditing={() => void onStart()}
              />
              <Text style={styles.startBudgetHint}>{uiCopy.startBudgetHint}</Text>
              <TourTarget id="tour-start">
                <Button label={uiCopy.startCta} onPress={() => void onStart()} />
              </TourTarget>
            </View>
          }
        />
        {planningActions}
        </ScrollView>
      ) : (
        <FlatList
          style={styles.listFlex}
          data={items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={[styles.list, { paddingBottom: 16 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View>
              <BentoGrid>
                <SummaryCard label={uiCopy.totalLabel} amount={formatCop(total)} />
                <View style={styles.bentoRow}>
                  <BudgetCard
                    label={uiCopy.budgetLabel}
                    amount={
                      budgetEdit == null ? (
                        formatCop(budget)
                      ) : (
                        <TextInput
                          value={budgetEdit}
                          onChangeText={(t) => {
                            budgetEditRef.current = t;
                            setBudgetEdit(t);
                          }}
                          keyboardType="number-pad"
                          selectTextOnFocus
                          autoFocus
                          onSubmitEditing={commitTripBudget}
                          onBlur={commitTripBudget}
                          style={styles.budgetInput}
                        />
                      )
                    }
                    usedLabel={budget > 0 ? uiCopy.budgetUsed(formatUsedPct(pct)) : uiCopy.budgetNone}
                    pct={budget > 0 ? pct : 0}
                    over={over}
                    onPress={() => {
                      const next = String(budget || '');
                      budgetEditRef.current = next;
                      setBudgetEdit(next);
                    }}
                    editing={budgetEdit != null}
                  />
                  <ProductCountCard
                    label={uiCopy.productsLabel}
                    count={trip.items.length}
                    hint={uiCopy.productsInCart}
                  />
                </View>
              </BentoGrid>
              <BudgetIndicator text={budgetMessage} tone={budgetTone} />
              {planningActions}

              {liveCats.bars.length > 0 && !compact && (
                <View style={styles.statsBtnRow}>
                  <Pressable
                    onPress={() => setTripStatsOpen(true)}
                    style={({ pressed }) => [styles.statsBtn, pressed && { opacity: 0.75 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Ver cómo va esta compra"
                  >
                    <Text style={styles.statsBtnTxt}>{uiCopy.tripStats}</Text>
                  </Pressable>
                </View>
              )}

              {trackOpen && (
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
              )}
              {allItems.length > 0 ? (
                <Text style={styles.listTitle}>
                  {trackQuery.trim()
                    ? uiCopy.cartSearchCount(items.length, allItems.length)
                    : uiCopy.cartTitle}
                </Text>
              ) : null}
            </View>
          }
          ListFooterComponent={suggestionBlock ?? undefined}
          ListEmptyComponent={
            <EmptyState
              icon="🧺"
              title={trackQuery.trim() ? uiCopy.emptySearchTitle : uiCopy.emptyCartTitle}
              text={trackQuery.trim() ? uiCopy.emptySearchText : uiCopy.emptyCartText}
            />
          }
          renderItem={({ item, index }) => {
            const meta = categoryMeta(item.category, liveCats.catalog);
            const edge =
              items.length === 1 ? 'only' : index === 0 ? 'first' : index === items.length - 1 ? 'last' : 'middle';
            const pack = item.packQty ? ` · ${item.packQty} ${item.packUnit || 'unidad'} cada uno` : '';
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
                        showToast(`Quité ${item.name}`);
                      });
                    };
                    if (Platform.OS === 'web') {
                      if (typeof window === 'undefined' || window.confirm(`¿Quitar ${item.name} del carrito?`)) go();
                      return;
                    }
                    Alert.alert('Quitar producto', `¿Quitar ${item.name} del carrito?`, [
                      { text: 'Mejor no', style: 'cancel', onPress: () => setSwipeOpenId(null) },
                      { text: 'Quitar', style: 'destructive', onPress: go },
                    ]);
                  }}
                >
                  <ProductRow
                    icon={meta.emoji}
                    name={item.name}
                    meta={`${formatQty(item.qty, item.unit)}${review}${pack}${item.brand ? ` · ${item.brand}` : ''}${item.amount == null && item.estimatedAmount ? ` · ${uiCopy.planning.estimated(formatCop(item.estimatedAmount))}` : ''}`}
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
          style={[
            styles.dock,
            {
              bottom: floatingDockBottom(insets.bottom) + keyboardInset,
              left: Math.max(space.lg, insets.left),
              right: Math.max(space.lg, insets.right),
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
                  accessibilityLabel="El precio era el total"
                >
                  <Text style={styles.confirmBtnTxt}>
                    {pendingItem.amount != null && pendingItem.amount < 100
                      ? `${pendingItem.amount} mil en total`
                      : 'Era el total'}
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
                  accessibilityLabel="El precio era de cada uno"
                >
                  <Text style={styles.confirmBtnTxt}>
                    {pendingItem.unit === 'lb'
                      ? 'Era la libra'
                      : pendingItem.unit === 'kg' || pendingItem.unit === 'g'
                        ? 'Era el kilo'
                        : pendingItem.unit === 'lt' || pendingItem.unit === 'ml'
                          ? 'Era el litro'
                          : pendingItem.amount != null && pendingItem.amount < 100
                            ? `${pendingItem.amount} mil cada uno`
                            : 'Era cada uno'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          {composerOpen ? (
            <View style={styles.composer}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.xs }}>
                <Button
                  label={uiCopy.closeTrip}
                  variant="ghost"
                  onPress={onFinish}
                  disabled={!trip?.items?.length}
                />
                <Button
                  label={uiCopy.expiry.composer}
                  accessibilityLabel={uiCopy.expiry.composerLabel}
                  variant="ghost"
                  disabled={listening}
                  onPress={() => setExpiryDraft(draft)}
                />
              </View>
              <View style={styles.composerRow}>
                <Pressable
                  onPress={closeComposer}
                  style={({ pressed }) => [styles.composerClose, pressed && { opacity: 0.75 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar barra de escritura"
                >
                  <Text style={styles.composerCloseTxt}>✕</Text>
                </Pressable>
                <TextInput
                  ref={draftRef}
                  style={styles.composerInput}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={listening ? 'Te escucho…' : 'Ej: papa 8 mil'}
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  onSubmitEditing={() => void submitDraft()}
                  editable={!listening}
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
                      pressed && { transform: [{ scale: 0.96 }] },
                    ]}
                    onPress={() => void onMic()}
                    accessibilityRole="button"
                    accessibilityLabel={listening ? 'Detener dictado' : 'Dictar con la voz'}
                    accessibilityState={{ selected: listening }}
                  >
                    {listening ? <StopGlyph /> : <MicGlyph />}
                  </Pressable>
                </View>
              </View>
              {listening && <Text style={styles.listenHint}>Te escucho · toca para cortar</Text>}
            </View>
          ) : (
            <View style={styles.fabRow}>
              <Button
                label={uiCopy.closeTrip}
                variant="ghost"
                onPress={onFinish}
                disabled={!trip?.items?.length}
              />
              <View style={styles.addGrow}>
                <Button
                  label={`+  ${uiCopy.addProduct}`}
                  onPress={openComposer}
                  accessibilityLabel={uiCopy.addProductA11y}
                  style={{ alignSelf: 'stretch' }}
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
            showToast('Quedó guardado');
          }).catch((err) => {
            showToast(err instanceof Error ? err.message : 'Ese cambio no cuadra. Dejé el producto como estaba.', 'warn');
          });
        }}
        onRemove={(id) => {
          void removeItem(id).then(() => {
            setEditItem(null);
            showToast('Lo quité del carrito');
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
  root: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  listFlex: { flex: 1 },
  listTitle: {
    paddingHorizontal: space.lg,
    marginBottom: 8,
    marginTop: 2,
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: colors.muted,
    letterSpacing: 0.2,
  },
  brandTour: { borderRadius: 16, alignSelf: 'flex-start' },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMarkWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  brandMark: { width: 36, height: 36 },
  brandWord: { fontFamily: 'Inter_800ExtraBold', fontSize: 22, letterSpacing: -0.4 },
  brandMerc: { color: colors.primaryDark, fontFamily: 'Inter_800ExtraBold' },
  brandApp: { color: colors.brandSecondary, fontFamily: 'Inter_800ExtraBold' },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  bentoRow: { flexDirection: 'row', gap: 10 },
  budgetInput: {
    color: colors.text,
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    marginTop: 4,
    padding: 0,
  },
  profileHome: {
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  hintCard: {
    borderColor: colors.primaryLine,
    borderWidth: 1,
  },
  trackInput: {
    marginHorizontal: space.lg,
    marginBottom: space.sm,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerBtnOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  hero: {
    marginHorizontal: space.lg,
    marginBottom: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.heroFrom,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 8,
  },
  heroLabel: {
    color: colors.onPrimaryMuted,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    fontFamily: 'Inter_600SemiBold',
  },
  heroAmount: {
    color: colors.surface,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 4,
    fontFamily: 'Inter_800ExtraBold',
  },
  heroStats: { flexDirection: 'row', gap: 28, marginTop: 14 },
  budgetHit: { minHeight: 44, justifyContent: 'center', paddingRight: 8 },
  heroStatLabel: { color: colors.onPrimaryMuted, fontSize: 11, fontWeight: '600' },
  heroStatValue: { color: colors.surface, fontWeight: '700', marginTop: 2, fontFamily: 'Inter_700Bold' },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 14,
  },
  heroStatus: { color: colors.onPrimaryMuted, fontSize: 13, flex: 1, lineHeight: 18 },
  pill: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  pillTxt: { color: colors.surface, fontSize: 12, fontWeight: '600' },
  budgetBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primarySoft,
    marginTop: 14,
    overflow: 'hidden',
  },
  budgetFill: { height: '100%', backgroundColor: colors.soft },
  budgetOver: { backgroundColor: colors.errorBg },
  statsBtnRow: {
    paddingHorizontal: space.lg,
    marginTop: 2,
    marginBottom: space.sm,
  },
  confirmCard: {
    ...card(),
    padding: space.md,
    gap: 10,
    marginBottom: 8,
    backgroundColor: colors.surface,
  },
  confirmAsk: {
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  confirmRow: { flexDirection: 'row', gap: 8 },
  confirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  confirmBtnTxt: {
    color: colors.surface,
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  statsBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  statsBtnTxt: {
    color: colors.primary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  chipsBlock: { marginBottom: space.sm },
  chipsLabel: {
    fontSize: 12,
    color: colors.muted,
    letterSpacing: 0.2,
    marginBottom: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  habitCard: {
    ...card(),
    borderColor: colors.border,
    borderWidth: 1,
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    minWidth: '47%',
    flexGrow: 1,
    maxWidth: '100%',
  },
  habitEmoji: { fontSize: 22 },
  habitBody: { flex: 1, minWidth: 0 },
  habitName: {
    color: colors.text,
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  habitMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  habitAmt: {
    color: colors.text,
    fontSize: 13,
    marginTop: 3,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  list: { gap: 0 },
  cartRow: { marginHorizontal: space.lg },
  card: {
    ...card(),
  },
  emptyIcon: { fontSize: 36, marginBottom: 8 },
  emptyTitle: { ...type.title, fontSize: 18 },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
    fontFamily: 'Inter_400Regular',
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: radius.pill,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 4,
  },
  primaryBtnTxt: { color: colors.surface, fontWeight: '700', fontFamily: 'Inter_700Bold' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...card(),
    padding: space.md,
  },
  itemEmoji: { fontSize: 22 },
  itemName: {
    fontWeight: '700',
    color: colors.text,
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
  itemMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },
  itemAmt: { fontWeight: '700', color: colors.text, fontFamily: 'Inter_700Bold' },
  itemAmtMissing: { color: colors.primary, fontWeight: '600', fontSize: 13 },
  dock: {
    position: 'absolute',
    zIndex: 40,
    width: undefined,
  },
  addGrow: { flex: 1 },
  fabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    maxWidth: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  closeFab: {
    height: FAB_SIZE,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
  closeFabTxt: { color: colors.surface, fontFamily: 'Inter_700Bold', fontSize: 14 },
  closeFabDisabled: { opacity: 0.4 },
  addFab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 6,
  },
  addFabTxt: {
    color: colors.surface,
    fontSize: 28,
    lineHeight: 30,
    fontFamily: 'Inter_700Bold',
    marginTop: -2,
  },
  composer: {
    ...card(),
    backgroundColor: colors.surfaceSoft,
    padding: 8,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  composerRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    width: '100%',
    maxWidth: '100%',
  },
  composerClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    flexShrink: 0,
  },
  composerCloseTxt: { fontSize: 14, color: colors.muted, fontFamily: 'Inter_600SemiBold' },
  composerInput: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    ...field(),
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
    fontFamily: 'Inter_400Regular',
  },
  micWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  micPulse: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.micListen,
  },
  mic: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 4,
  },
  micOn: {
    backgroundColor: colors.micListen,
    shadowColor: colors.micListen,
    shadowOpacity: 0.4,
  },
  listenHint: {
    marginTop: 8,
    color: colors.danger,
    fontWeight: '600',
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  startBudget: { alignSelf: 'stretch', width: '100%', gap: 8, marginTop: 4 },
  startBudgetLabel: {
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'center',
  },
  startBudgetHint: {
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
  },
});
