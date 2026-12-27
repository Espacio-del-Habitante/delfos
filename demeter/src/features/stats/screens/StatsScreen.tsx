import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { PersonalInflation } from '../components/PersonalInflation';
import { View, Text, StyleSheet, ScrollView, Share, Pressable, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, layout, radius, space, typography } from '../../../shared/theme';
import { formatStoreName, formatCop, formatDate, formatMonth, formatPercent, formatQty, formatUnit } from '../../../shared/format';
import { navPillTop } from '../../../shared/BottomNav';
import { categoryMeta, mergeCategories } from '../../../domain/categories';
import {
  spentTotal,
  categoryBars,
  categoryDetail,
  equivalentMonthComparison,
  filterPriceRows,
  priceChangeRows,
  idealMonthlyMarket,
  monthlySpendPoints,
  monthlySpendSummary,
  priceChangePct,
  productFamilyKey,
  unreconciledTotal,
  type CategoryProduct,
  type PriceFilter,
  type PriceSort,
} from '../../../domain/stats';
import { isCurrentMonthBogota, monthKeyBogota, nextMonthKey } from '../../../domain/dates';
import { formatUsedPct } from '../../../domain/money';
import {
  initStore,
  subscribe,
  listStatsTrips,
  getProducts,
  getStatsWidgets,
  setStatsWidgets,
  getCustomCategories,
  getState,
} from '../../../services/store';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { BottomSheet, InfoModal } from '../../../shared/InfoModal';
import { uiCopy } from '../../../shared/uiCopy';
import { dataCopy } from '../../../shared/copy/data';
import { WidgetPicker } from '../components/WidgetPicker';
import { CategorySpend, Disclosure, MonthBars, PriceHistoryChart, TrendMonthly } from '../components/ChartGadgets';
import { categoryColor, ds, signedPercent } from '../components/statsStyles';
import { habitualShareMessage } from '../../../domain/shareDetail';
import { BudgetProgress, Button, EmptyState, Money, Surface } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { Illustration } from '../../../shared/assets';
import { showAlert } from '../../../shared/alerts';

let rememberedPeriod = 'actual';
const c = dataCopy.stats;

function capital(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Comparison = NonNullable<ReturnType<typeof equivalentMonthComparison>>;

function comparisonRange(period: Comparison['current'], partial: boolean) {
  return c.range(formatMonth(period.key), period.endDay, partial);
}

function ComparisonSummary({ comparison, category = false }: { comparison: Comparison; category?: boolean }) {
  if (!comparison.comparable) {
    return (
      <Text style={ds.body}>
        {category && comparison.current.purchases > 0 && comparison.previous.purchases > 0
          ? c.noCategoryPrevious
          : c.noComparison}
      </Text>
    );
  }
  const diff = Math.round(comparison.diff);
  return (
    <View style={{ gap: space.xs }}>
      <View style={ds.between}>
        <Text style={[ds.name, { flexGrow: 1, flexShrink: 1, flexBasis: 150 }]}>
          {diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : '= '}
          {diff > 0 ? c.spentMore(formatCop(diff)) : diff < 0 ? c.spentLess(formatCop(Math.abs(diff))) : c.spentSame}
        </Text>
        {comparison.pct != null ? <Text style={ds.amount}>{signedPercent(comparison.pct)}</Text> : null}
      </View>
    </View>
  );
}

function ComparisonCard({ comparison, category = false }: { comparison: Comparison; category?: boolean }) {
  return (
    <View style={ds.card}>
      <Text accessibilityRole="header" style={ds.title}>{c.comparison}</Text>
      <ComparisonSummary comparison={comparison} category={category} />
      {comparison.comparable && comparison.partial ? <Text style={ds.meta}>{c.provisionalComparison}</Text> : null}
      <View style={{ gap: space.sm }}>
        {[comparison.current, comparison.previous].map((period, index) => (
          <View key={period.key} style={ds.between}>
            <Text style={[ds.body, ds.flex]}>{capital(comparisonRange(period, comparison.partial))}</Text>
            <Text style={ds.amount}>
              {period.purchases > 0 || index === 0 ? formatCop(period.amount) : uiCopy.inflation.noPurchases}
            </Text>
          </View>
        ))}
      </View>
      <Disclosure title={c.comparisonInfo}>
        <Text style={ds.body}>{c.comparisonHelp}</Text>
        <Text style={ds.body}>{c.spendingMeaning}</Text>
      </Disclosure>
    </View>
  );
}

function changeColor(delta: number | null) {
  return delta == null || delta === 0 ? colors.secondary : delta > 0 ? colors.priceUp : colors.priceDown;
}

export function StatsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [editGadgets, setEditGadgets] = useState(false);
  const [period, setPeriodState] = useState(rememberedPeriod);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [categoryMonth, setCategoryMonth] = useState<string | null>(null);
  const [productName, setProductName] = useState<string | null>(null);
  const [fallbackProduct, setFallbackProduct] = useState<CategoryProduct | null>(null);
  const [trendKey, setTrendKey] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [priceSort, setPriceSort] = useState<PriceSort>('name');
  const [howOpen, setHowOpen] = useState(false);
  const [pricePoint, setPricePoint] = useState<number | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const savedOffsets = useRef({ main: 0, category: 0 });

  const view = (productName || fallbackProduct) ? 'product' : categoryId ? 'category' : 'main';
  const previousView = useRef(view);
  useEffect(() => {
    const before = previousView.current;
    if (before === view) return;
    previousView.current = view;
    const returning = view === 'main' || (before === 'product' && view === 'category');
    const y = returning ? (view === 'category' ? savedOffsets.current.category : savedOffsets.current.main) : 0;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(timer);
  }, [view]);

  function openCategory(id: string) {
    savedOffsets.current.main = offset.current;
    setHighlightId(id);
    setCategoryId(id);
    setCategoryMonth(null);
  }

  function openProduct(name: string) {
    if (view === 'category') savedOffsets.current.category = offset.current;
    else if (view === 'main') savedOffsets.current.main = offset.current;
    setPricePoint(null);
    setFallbackProduct(null);
    setProductName(name);
  }

  function setPeriod(next: string) {
    rememberedPeriod = next;
    setPeriodState(next);
    setPeriodOpen(false);
    setTrendKey(null);
    setHighlightId(null);
  }

  useEffect(() => {
    let alive = true;
    initStore().then(() => {
      if (alive) setReady(true);
    });
    return subscribe(() => setTick((n) => n + 1));
  }, []);

  const widgets = useMemo(() => {
    void tick;
    return getStatsWidgets();
  }, [tick, ready]);

  const data = useMemo(() => {
    void tick;
    const trips = listStatsTrips();
    const allowedTrips = new Set(trips.map((trip) => trip.id));
    const products = Object.fromEntries(
      Object.entries(getProducts()).map(([key, product]) => [
        key,
        {
          ...product,
          priceHistory: (product.priceHistory || []).filter(
            (point) => !point.tripId || allowedTrips.has(point.tripId),
          ),
        },
      ]),
    );
    const catalog = mergeCategories(getCustomCategories());
    const tripMonths = [...new Set(trips.map((trip) => monthKeyBogota(trip.closedAt || trip.createdAt)).filter(Boolean))] as string[];
    const currentKey = monthKeyBogota(new Date()) || '';
    const monthChoices: string[] = [];
    let cursor = tripMonths.sort()[0] || currentKey;
    const last = currentKey || tripMonths.sort().at(-1) || '';
    while (cursor && last && cursor <= last) {
      monthChoices.push(cursor);
      const next = nextMonthKey(cursor);
      if (!next || next === cursor) break;
      cursor = next;
    }
    const monthKey = period === 'actual' ? currentKey : period === 'todo' ? '' : period;
    const periodTrips = monthKey ? trips.filter((trip) => monthKeyBogota(trip.closedAt || trip.createdAt) === monthKey) : trips;
    const monthlyBudget = Number(getState().settings.monthlyBudget) || 0;
    const month = monthlySpendSummary(trips, monthlyBudget, monthKey || currentKey);
    return {
      trips,
      yearTotal: spentTotal(trips),
      bars: categoryBars(periodTrips, catalog),
      prices: priceChangeRows(products),
      ideal: idealMonthlyMarket(products),
      months: monthlySpendPoints(trips, 12),
      month,
      usedPct: month.budget > 0 ? (month.paid / month.budget) * 100 : 0,
      gap: unreconciledTotal(periodTrips),
      catalog,
      monthChoices,
      monthKey,
      currentKey,
      comparison: monthKey ? equivalentMonthComparison(trips, monthKey) : null,
      periodLabel: period === 'todo' ? c.historyTotal : formatMonth(monthKey || currentKey),
    };
  }, [tick, ready, period]);

  const visiblePrices = useMemo(
    () => filterPriceRows(data.prices, priceFilter, priceSort),
    [data.prices, priceFilter, priceSort],
  );
  const selectedProduct = data.prices.find((row) => row.name === productName) || null;
  const detail = categoryId ? categoryDetail(data.trips, categoryId, data.monthKey) : null;
  const detailMeta = categoryId ? categoryMeta(categoryId, data.catalog) : null;

  async function shareHabitual() {
    if (!data.ideal.items.length) return;
    const lines = data.ideal.items.map((item) =>
      uiCopy.stats.shareLine(item.name, formatQty(item.qty, item.unit), formatCop(item.amount)),
    );
    try {
      await Share.share({
        message: habitualShareMessage(formatCop(data.ideal.total), uiCopy.stats.idealHint, lines),
      });
    } catch {
      showAlert(c.shareError, 'warn');
    }
  }

  const showCategories = widgets.includes('donut') || widgets.includes('bars');
  const all = period === 'todo';
  const hasBudget = !all && data.month.budget > 0;
  const purchases = all ? data.trips.length : data.month.purchases;
  const spent = all ? data.yearTotal : data.month.paid;
  const trendSelected =
    trendKey ||
    (data.months.some((point) => point.key === data.monthKey) ? data.monthKey : data.months.at(-1)?.key || null);
  const trendComparison =
    trendSelected && trendSelected !== data.monthKey ? equivalentMonthComparison(data.trips, trendSelected) : null;

  const back = (onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={uiCopy.stats.back} style={ds.back}>
      <Icon name="chevron-left" size={20} color={colors.primaryDark} />
      <Text style={ds.link}>{uiCopy.stats.back}</Text>
    </Pressable>
  );

  const emoji = (category: string) => (
    <View style={ds.emoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={ds.emojiText}>{categoryMeta(category, data.catalog).emoji}</Text>
    </View>
  );

  const activePriceIndex = selectedProduct
    ? pricePoint != null && selectedProduct.history[pricePoint]
      ? pricePoint
      : selectedProduct.history.length - 1
    : -1;
  const activePrice = selectedProduct?.history[activePriceIndex];
  const activeStore = activePrice?.tripId ? data.trips.find((trip) => trip.id === activePrice.tripId)?.storeName : null;

  const categoryMonths = detail?.months || [];
  const selectedCategoryMonth =
    categoryMonths.find((month) => month.key === categoryMonth) ||
    categoryMonths.find((month) => month.key === data.monthKey) ||
    categoryMonths.at(-1);
  const categoryComparison =
    categoryId && data.monthKey ? equivalentMonthComparison(data.trips, data.monthKey, new Date(), categoryId) : null;
  const categoryBar = data.bars.find((bar) => bar.id === categoryId);

  return (
    <View
      style={[
        ds.root,
        {
          paddingTop: insets.top + 8,
          paddingBottom: navPillTop(insets.bottom),
          paddingHorizontal: width < layout.smallScreen ? layout.smallPageInset : layout.pageInset,
        },
      ]}
    >
      <StatusBar style="dark" />
      <ScrollView
        ref={scroll}
        contentContainerStyle={ds.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y; }}
      >
        {productName && selectedProduct ? (
          <>
            {back(() => { setProductName(null); setPricePoint(null); })}
            <View style={styles.detailHead}>
              <View style={ds.emoji}><ProductIcon name={selectedProduct.name} category={selectedProduct.category} size={28} /></View>
              <View style={ds.flex}>
                <Text accessibilityRole="header" style={typography.title}>{capital(selectedProduct.name)}</Text>
                <Text style={ds.meta}>{uiCopy.stats.productHistory}</Text>
              </View>
            </View>

            <Surface tone="compare" style={[ds.card, styles.compareCard]}>
              <Text style={[ds.label, { color: colors.onCompare }]}>{c.lastPrice(formatUnit(selectedProduct.unit))}</Text>
              <Money value={selectedProduct.unitPrice} size="hero" tone="compare" style={width < 340 ? styles.smallHero : undefined} />
              {selectedProduct.delta != null && selectedProduct.deltaPct != null ? (
                <Text style={[ds.name, { color: colors.onCompare }]}>
                  {selectedProduct.delta > 0 ? '↑ ' : selectedProduct.delta < 0 ? '↓ ' : '= '}
                  {selectedProduct.delta > 0 ? uiCopy.stats.priceUp : selectedProduct.delta < 0 ? uiCopy.stats.priceDown : uiCopy.stats.priceSame}
                  {selectedProduct.delta !== 0
                    ? ` ${formatCop(Math.abs(selectedProduct.delta))} · ${signedPercent(selectedProduct.deltaPct, true)}`
                    : ''}
                  {' '}{c.previousPurchase}
                </Text>
              ) : (
                <Text style={[ds.body, { color: colors.onCompare }]}>{uiCopy.stats.priceInsufficient}</Text>
              )}
            </Surface>

            <View style={ds.card}>
              <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.history}</Text>
              <PriceHistoryChart
                history={selectedProduct.history}
                selected={activePriceIndex}
                onSelect={setPricePoint}
                unit={selectedProduct.unit}
              />
              {activePrice ? (
                <View style={ds.divider} accessibilityLiveRegion="polite">
                  <View style={ds.between}>
                    <Text style={[ds.name, ds.flex]}>{formatDate(activePrice.date)}</Text>
                    <Text style={ds.amount}>
                      {uiCopy.stats.pricePer(formatCop(activePrice.unitPrice), formatUnit(selectedProduct.unit))}
                    </Text>
                  </View>
                  {activePrice.qty != null && activePrice.amount != null ? (
                    <Text style={ds.body}>
                      {c.purchase(formatQty(activePrice.qty, activePrice.unit), formatCop(activePrice.amount))}
                      {activeStore ? ` · ${formatStoreName(activeStore)}` : ''}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View>
                {selectedProduct.history.map((point, index) => {
                  const previous = index > 0 ? selectedProduct.history[index - 1].unitPrice : null;
                  const step = previous != null ? priceChangePct(previous, point.unitPrice) : null;
                  const store = point.tripId ? data.trips.find((trip) => trip.id === point.tripId)?.storeName : null;
                  return (
                    <Pressable
                      key={`${point.date}-${index}`}
                      onPress={() => setPricePoint(index)}
                      accessibilityRole="button"
                      accessibilityLabel={`${uiCopy.stats.exactPrice} ${formatCop(point.unitPrice)}, ${formatDate(point.date)}`}
                      accessibilityState={{ selected: activePriceIndex === index }}
                      style={({ pressed }) => [ds.row, activePriceIndex === index && ds.selected, pressed && ds.pressed]}
                    >
                      <View style={[ds.flex, { gap: 2 }]}>
                        <Text style={ds.name}>{formatDate(point.date)}</Text>
                        {point.qty != null && point.amount != null ? (
                          <Text style={ds.meta}>
                            {c.purchase(formatQty(point.qty, point.unit), formatCop(point.amount))}
                            {store ? ` · ${formatStoreName(store)}` : ''}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                        <Text style={ds.amount}>{formatCop(point.unitPrice)}</Text>
                        <Text style={[ds.meta, { color: changeColor(step), textAlign: 'right' }]}>
                          {step != null ? signedPercent(step, true) : c.firstRecord}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {selectedProduct.overallPct != null ? (
                <View style={[ds.divider, ds.between]}>
                  <Text style={[ds.body, ds.flex]}>{c.accumulated}</Text>
                  <Text style={[ds.amount, { color: changeColor(selectedProduct.overallPct) }]}>
                    {signedPercent(selectedProduct.overallPct, true)}
                  </Text>
                </View>
              ) : null}
              <Disclosure title={c.priceHelp}>
                <Text style={ds.body}>{c.priceHelpBody}</Text>
              </Disclosure>
            </View>
          </>
        ) : fallbackProduct ? (
          <>
            {back(() => setFallbackProduct(null))}
            <View style={styles.detailHead}>
              <ProductIcon name={fallbackProduct.name} size={28} />
              <Text accessibilityRole="header" style={[typography.title, ds.flex]}>{capital(fallbackProduct.name)}</Text>
            </View>
            <View style={ds.card}>
              <Text style={ds.meta}>{capital(data.periodLabel)}</Text>
              <Money value={fallbackProduct.amount} size="hero" />
              <Text style={ds.body}>{formatQty(fallbackProduct.qty, fallbackProduct.unit)}</Text>
              <Text style={ds.body}>{c.noProductHistory}</Text>
            </View>
          </>
        ) : categoryId && detail && detailMeta ? (
          <>
            {back(() => setCategoryId(null))}
            <View style={styles.detailHead}>
              {emoji(categoryId)}
              <View style={ds.flex}>
                <Text accessibilityRole="header" style={typography.title}>{detailMeta.label}</Text>
                <Text style={ds.meta}>{capital(data.periodLabel)}</Text>
              </View>
            </View>
            <View style={ds.card}>
              <Text style={ds.label}>{uiCopy.stats.categorySpend}</Text>
              <Money value={detail.total} size="hero" style={width < 340 ? styles.smallHero : undefined} />
              {categoryBar ? (
                <>
                  <View style={ds.track}>
                    <View style={[ds.fill, { width: `${Math.min(100, categoryBar.pct)}%`, backgroundColor: categoryColor(categoryId) }]} />
                  </View>
                  <Text style={ds.meta}>{c.categoryShare(formatPercent(categoryBar.pct))}</Text>
                </>
              ) : null}
            </View>

            <View style={ds.card}>
              <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.products}</Text>
              <View>
                {detail.products.map((product) => {
                  const key = productFamilyKey(product.name);
                  const match = data.prices.find((row) => row.name === key || productFamilyKey(row.name) === key);
                  return (
                    <Pressable
                      key={`${product.name}-${product.unit}`}
                      onPress={() => {
                        if (match) openProduct(match.name);
                        else {
                          savedOffsets.current.category = offset.current;
                          setFallbackProduct(product);
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Ver historial de ${product.name}`}
                      style={({ pressed }) => [ds.row, pressed && ds.pressed]}
                    >
                      <ProductIcon name={product.name} category={categoryId || undefined} size={28} />
                      <View style={[ds.flex, { gap: 2 }]}>
                        <Text style={ds.name}>{capital(product.name)}</Text>
                        <Text style={ds.meta}>{formatQty(product.qty, product.unit)}</Text>
                        {product.qty > 0 ? (
                          <Text style={ds.meta}>
                            {c.averagePrice(formatCop(product.amount / product.qty), formatUnit(product.unit))}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={ds.amount}>{formatCop(product.amount)}</Text>
                      <Icon name="chevron-right" size={16} />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {categoryMonths.length > 0 ? (
              <View style={ds.card}>
                <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.categoryHistory}</Text>
                <MonthBars
                  points={categoryMonths.map((month) => ({
                    key: month.key,
                    value: month.amount,
                    incomplete: isCurrentMonthBogota(month.key),
                  }))}
                  selectedKey={selectedCategoryMonth?.key || null}
                  onSelect={setCategoryMonth}
                  accessibilityLabel={(point) => `${c.categoryMonth(formatMonth(point.key), formatCop(point.value))}, ${point.incomplete ? c.ongoing : c.completeMonth}`}
                />
                {selectedCategoryMonth ? (
                  <View style={[ds.divider, ds.between]} accessibilityLiveRegion="polite">
                    <Text style={[ds.name, ds.flex]}>
                      {capital(formatMonth(selectedCategoryMonth.key))}
                      {isCurrentMonthBogota(selectedCategoryMonth.key) ? ` · ${c.ongoing}` : ''}
                    </Text>
                    <Text style={ds.amount}>{formatCop(selectedCategoryMonth.amount)}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            {categoryComparison ? <ComparisonCard comparison={categoryComparison} category /> : null}
          </>
        ) : (
          <>
            <View style={styles.headRow}>
              <Text accessibilityRole="header" style={[typography.title, ds.flex, width < 360 && { fontSize: 24, lineHeight: 30 }]}>{uiCopy.stats.title}</Text>
              <TourTarget id="tour-gadgets">
                <Pressable
                  onPress={() => setEditGadgets((value) => !value)}
                  style={({ pressed }) => [styles.customize, editGadgets && styles.customizeOn, pressed && ds.pressed]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: editGadgets }}
                  aria-expanded={editGadgets}
                  accessibilityLabel={editGadgets ? uiCopy.stats.done : uiCopy.stats.customize}
                >
                  <Icon name={editGadgets ? 'check' : 'sliders-horizontal'} size={18} color={editGadgets ? colors.onPlan : colors.text} />
                  <Text style={[ds.chipText, editGadgets && { color: colors.onPlan }]}>
                    {editGadgets ? uiCopy.stats.done : uiCopy.stats.customize}
                  </Text>
                </Pressable>
              </TourTarget>
            </View>

            {!ready ? (
              <Text style={ds.body}>{uiCopy.stats.loading}</Text>
            ) : (
              <>
                {editGadgets ? <WidgetPicker selected={widgets} onChange={setStatsWidgets} /> : null}

                <View style={styles.periodRow}>
                  <Pressable
                    onPress={() => setPeriodOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy.stats.choosePeriod}
                    accessibilityHint={data.periodLabel}
                    accessibilityState={{ expanded: periodOpen }}
                    aria-expanded={periodOpen}
                    style={({ pressed }) => [styles.periodBtn, pressed && ds.pressed]}
                  >
                    <Icon name="calendar" size={18} />
                    <Text style={[ds.name, ds.flex]}>{capital(data.periodLabel)}</Text>
                    <Icon name="chevron-down" size={18} />
                  </Pressable>
                  <Pressable
                    onPress={() => setPeriod('todo')}
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy.stats.allHistory}
                    accessibilityState={{ selected: all }}
                    aria-selected={all}
                    style={({ pressed }) => [ds.chip, all && styles.chipOn, pressed && ds.pressed]}
                  >
                    <Text style={[ds.chipText, all && { color: colors.onPlan }]}>{uiCopy.stats.allHistoryShort}</Text>
                  </Pressable>
                </View>

                {data.trips.length === 0 ? (
                  <EmptyState
                    illustration="inflacion-personal"
                    title={c.emptyTitle}
                    text={c.emptyText}
                  />
                ) : null}

                {data.trips.length > 0 ? (
                  <View style={{ gap: space.sm }}>
                    <Surface tone="brand" style={styles.hero}>
                      <View style={ds.between}>
                        <Text style={[ds.label, { color: colors.onPrimary }]}>{uiCopy.stats.spent}</Text>
                        {!all ? (
                          <Text style={[ds.label, { color: colors.onPrimary }]}>
                            {data.month.incomplete ? c.ongoing : c.completeMonth}
                          </Text>
                        ) : null}
                      </View>
                      <Money value={spent} size="hero" tone="brand" style={width < 340 || spent >= 10000000 ? styles.smallHero : undefined} />
                      {hasBudget ? (
                        <>
                          <BudgetProgress spent={data.month.paid} budget={data.month.budget} accessibilityLabel={uiCopy.stats.budgetUsed} />
                          <View style={ds.between}>
                            <Text style={[ds.meta, { color: colors.onPrimary }]}>
                              {uiCopy.stats.budgetLine(formatCop(data.month.budget))}
                            </Text>
                            <Text style={[ds.label, { color: colors.onPrimary, fontVariant: ['tabular-nums'] }]}>
                              {c.used(`${formatUsedPct(data.usedPct)}%`)}
                            </Text>
                          </View>
                        </>
                      ) : null}
                    </Surface>
                    <View style={styles.bento}>
                      {!all ? (
                        <View style={[ds.card, styles.tile]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                            {hasBudget && data.month.available < 0 ? <Icon name="alert" size={16} color={colors.errorText} /> : null}
                            <Text style={[ds.label, { flexShrink: 1 }, hasBudget && data.month.available < 0 && { color: colors.errorText }]}>
                              {hasBudget && data.month.available < 0 ? uiCopy.stats.over : uiCopy.stats.available}
                            </Text>
                          </View>
                          <Text style={[typography.amount, hasBudget && data.month.available < 0 && { color: colors.errorText }]}>
                            {hasBudget ? formatCop(Math.abs(data.month.available)) : '—'}
                          </Text>
                          {!hasBudget ? <Text style={ds.meta}>{c.noBudget}</Text> : null}
                        </View>
                      ) : null}
                      <View style={[ds.card, styles.tile]}>
                        <Text style={ds.label}>{uiCopy.stats.purchases}</Text>
                        <Text style={typography.amount}>{uiCopy.stats.purchaseCount(purchases)}</Text>
                      </View>
                      {all ? (
                        <View style={[ds.card, styles.tile]}>
                          <Text style={ds.label}>{c.average}</Text>
                          <Text style={typography.amount}>{formatCop(purchases ? spent / purchases : 0)}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {data.trips.length > 0 && !all && data.month.purchases === 0 ? (
                  <Text style={ds.body}>{uiCopy.stats.emptyMonth}</Text>
                ) : null}

                {data.comparison && data.comparison.current.purchases > 0 ? (
                  <ComparisonCard comparison={data.comparison} />
                ) : null}

                {showCategories && data.trips.length > 0 ? (
                  <CategorySpend
                    bars={data.bars}
                    selectedId={highlightId}
                    onSelect={openCategory}
                    showDistribution={widgets.includes('donut')}
                  >
                    {data.gap !== 0 ? <Text style={ds.meta}>{uiCopy.stats.gap(formatCop(data.gap))}</Text> : null}
                  </CategorySpend>
                ) : data.gap !== 0 ? (
                  <View>
                    <Text style={ds.meta}>{uiCopy.stats.gap(formatCop(data.gap))}</Text>
                    <Disclosure title={c.categoriesHelp}>
                      <Text style={ds.body}>{c.categoriesHelpBody}</Text>
                    </Disclosure>
                  </View>
                ) : null}

                {widgets.includes('trend') && data.trips.length > 0 ? (
                  <TrendMonthly series={data.months} selectedKey={trendSelected} onSelect={setTrendKey}>
                    {trendSelected && trendSelected !== data.monthKey ? (
                      <>
                        {trendComparison ? (
                          <>
                            <ComparisonSummary comparison={trendComparison} />
                            {trendComparison.comparable && trendComparison.partial ? (
                              <Text style={ds.meta}>{c.provisionalComparison}</Text>
                            ) : null}
                            {trendComparison.comparable ? (
                              <Text style={ds.meta}>
                                {capital(comparisonRange(trendComparison.current, trendComparison.partial))}
                                {' · '}
                                {comparisonRange(trendComparison.previous, trendComparison.partial)}: {formatCop(trendComparison.previous.amount)}
                              </Text>
                            ) : null}
                          </>
                        ) : null}
                        <Button
                          label={c.viewThisMonth}
                          accessibilityLabel={c.viewMonth(formatMonth(trendSelected))}
                          variant="ghost"
                          icon="arrow-right"
                          onPress={() => setPeriod(trendSelected)}
                          style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
                        />
                      </>
                    ) : null}
                  </TrendMonthly>
                ) : null}

                {widgets.includes('prices') && data.trips.length > 0 ? (
                  <View style={ds.card}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                      <Text accessibilityRole="header" style={[ds.title, { flex: 1 }]}>{uiCopy.stats.prices}</Text>
                      <Illustration name="inflacion-personal" size={56} />
                    </View>
                    <View style={styles.filters}>
                      {([
                        ['all', uiCopy.stats.filterAll],
                        ['up', uiCopy.stats.filterUp],
                        ['down', uiCopy.stats.filterDown],
                        ['same', uiCopy.stats.filterSame],
                        ['insufficient', uiCopy.stats.filterInsufficient],
                      ] as const).map(([id, label]) => {
                        const count = id === 'all' ? data.prices.length : data.prices.filter((row) => row.status === id).length;
                        const on = priceFilter === id;
                        return (
                          <Pressable
                            key={id}
                            onPress={() => setPriceFilter(id)}
                            accessibilityRole="button"
                            accessibilityLabel={label}
                            accessibilityState={{ selected: on }}
                            aria-selected={on}
                            style={({ pressed }) => [ds.chip, styles.filter, on && styles.filterOn, pressed && ds.pressed]}
                          >
                            <Text style={[ds.chipText, on && { color: colors.onPlan }]}>
                              {on ? '✓ ' : ''}{label} ({count})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={{ gap: space.xs }}>
                      <Text style={ds.meta}>{c.sort}</Text>
                      <View style={styles.filters}>
                        {([
                          ['up', uiCopy.stats.sortUp],
                          ['down', uiCopy.stats.sortDown],
                          ['name', uiCopy.stats.sortName],
                        ] as const).map(([id, label]) => (
                          <Pressable
                            key={id}
                            onPress={() => setPriceSort(id)}
                            accessibilityRole="button"
                            accessibilityLabel={label}
                            accessibilityState={{ selected: priceSort === id }}
                            aria-selected={priceSort === id}
                            style={({ pressed }) => [ds.chip, priceSort === id && styles.chipOn, pressed && ds.pressed]}
                          >
                            <Text style={[ds.chipText, priceSort === id && { color: colors.onPlan }]}>{label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    {visiblePrices.length === 0 ? (
                      <Text style={ds.body}>
                        {data.prices.length === 0 ? uiCopy.stats.pricesEmpty : c.filterEmpty}
                      </Text>
                    ) : (
                      <View>
                        {visiblePrices.map((row) => (
                          <Pressable
                            key={row.name}
                            onPress={() => openProduct(row.name)}
                            accessibilityRole="button"
                            accessibilityLabel={`Ver historial de ${row.name}`}
                            style={({ pressed }) => [ds.row, pressed && ds.pressed]}
                          >
                            <View style={ds.emoji}><ProductIcon name={row.name} category={row.category} size={28} /></View>
                            <View style={[ds.flex, { gap: 2 }]}>
                              <Text style={ds.name}>{capital(row.name)}</Text>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.xs }}>
                                <Text style={ds.amountLeft}>
                                  {uiCopy.stats.pricePer(formatCop(row.unitPrice), formatUnit(row.unit))}
                                </Text>
                                {row.previousPrice != null ? (
                                  <Text style={ds.meta}>{uiCopy.stats.priceBefore(formatCop(row.previousPrice))}</Text>
                                ) : null}
                              </View>
                              <Text style={[ds.meta, { color: changeColor(row.delta) }]}>
                                {row.status === 'insufficient'
                                  ? uiCopy.stats.priceInsufficient
                                  : row.status === 'same'
                                    ? `= ${uiCopy.stats.priceSame}`
                                    : `${row.status === 'up' ? '↑ ' + uiCopy.stats.priceUp : '↓ ' + uiCopy.stats.priceDown} ${formatCop(Math.abs(row.delta || 0))} · ${row.deltaPct != null ? signedPercent(row.deltaPct, true) : ''}`}
                              </Text>
                            </View>
                            <Icon name="chevron-right" size={16} />
                          </Pressable>
                        ))}
                      </View>
                    )}
                    <Disclosure title={c.priceHelp}>
                      <Text style={ds.body}>{c.priceHelpBody}</Text>
                    </Disclosure>
                  </View>
                ) : null}

                <PersonalInflation onOpenProduct={openProduct} />

                {widgets.includes('ideal') && data.trips.length > 0 ? (
                  <View style={ds.card}>
                    <View style={styles.detailHead}>
                      <View style={[ds.flex, { gap: space.xs }]}>
                        <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.ideal}</Text>
                        {data.ideal.items.length > 0 ? (
                          <>
                            <Text style={[typography.heroAmount, { color: colors.plan }]}>{formatCop(data.ideal.total)}</Text>
                            <Text style={ds.meta}>{c.estimate}</Text>
                          </>
                        ) : null}
                      </View>
                      <Illustration name="proponer-mercado" size={width < 340 ? 64 : 80} />
                    </View>
                    {data.ideal.items.length === 0 ? (
                      <Text style={ds.body}>
                        {data.ideal.limited
                          ? uiCopy.stats.idealLimited(data.ideal.monthsSampled)
                          : data.ideal.ready
                            ? c.noRepeatedProducts
                            : `${uiCopy.stats.idealNeed} ${c.currentMonths(data.ideal.monthsSampled)}`}
                      </Text>
                    ) : (
                      <View>
                        {data.ideal.items.map((item) => {
                          const match = data.prices.find((row) => row.name === item.name);
                          return (
                            <Pressable
                              key={item.name}
                              disabled={!match}
                              onPress={() => match && openProduct(match.name)}
                              accessibilityRole={match ? 'button' : undefined}
                              accessibilityLabel={match ? `Ver historial de ${item.name}` : undefined}
                              style={({ pressed }) => [ds.row, pressed && ds.pressed]}
                            >
                              <View style={ds.emoji}><ProductIcon name={item.name} category={item.category} size={28} /></View>
                              <View style={[ds.flex, { gap: 2 }]}>
                                <Text style={ds.name}>{capital(item.name)}</Text>
                                <Text style={ds.meta}>
                                  {formatQty(item.qty, item.unit)}
                                  {item.monthsPresent != null
                                    ? ` · ${uiCopy.stats.idealFreq(item.monthsPresent, item.windowMonths || 3)}`
                                    : ''}
                                </Text>
                              </View>
                              <Text style={ds.amount}>{formatCop(item.amount)}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                    <Pressable
                      onPress={() => setHowOpen(true)}
                      accessibilityRole="button"
                      accessibilityLabel={uiCopy.stats.idealHow}
                      style={ds.disclosure}
                    >
                      <Text style={[ds.label, ds.flex]}>{uiCopy.stats.idealHow}</Text>
                      <Icon name="info" size={20} />
                    </Pressable>
                    {data.ideal.items.length > 0 ? (
                      <Button
                        label={c.share}
                        accessibilityLabel={uiCopy.stats.shareAction}
                        variant="plan"
                        icon="arrow-up-right"
                        onPress={() => void shareHabitual()}
                      />
                    ) : null}
                  </View>
                ) : null}

                {widgets.includes('share') && !widgets.includes('ideal') ? (
                  <Surface tone="plan" style={[ds.card, { borderColor: colors.plan }]}>
                    <Text accessibilityRole="header" style={[ds.title, { color: colors.onPlan }]}>{uiCopy.stats.shareTitle}</Text>
                    <Text style={[ds.body, { color: colors.onPlan }]}>
                      {data.ideal.items.length ? uiCopy.stats.idealHint : uiCopy.stats.shareEmpty}
                    </Text>
                    {data.ideal.items.length ? (
                      <Button
                        label={c.share}
                        accessibilityLabel={uiCopy.stats.shareAction}
                        variant="secondary"
                        onPress={() => void shareHabitual()}
                      />
                    ) : null}
                  </Surface>
                ) : null}

                {!all && data.trips.length > 0 ? (
                  <Pressable
                    onPress={() => setPeriod('todo')}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.historyTotal}, ${formatCop(data.yearTotal)}`}
                    style={({ pressed }) => [ds.card, styles.lifetime, pressed && ds.pressed]}
                  >
                    <View style={ds.flex}>
                      <Text style={ds.label}>{c.historyTotal}</Text>
                      <Text style={typography.amount}>{formatCop(data.yearTotal)}</Text>
                    </View>
                    <Icon name="chevron-right" size={20} />
                  </Pressable>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      <BottomSheet visible={periodOpen} title={c.choosePeriod} onClose={() => setPeriodOpen(false)}>
        <View>
          {[...data.monthChoices].reverse().map((key) => {
            const on = !all && data.monthKey === key;
            return (
              <Pressable
                key={key}
                onPress={() => setPeriod(key)}
                accessibilityRole="button"
                accessibilityLabel={`Elegir mes ${formatMonth(key)}`}
                accessibilityState={{ selected: on }}
                aria-selected={on}
                style={({ pressed }) => [ds.row, { paddingHorizontal: space.sm }, on && ds.selected, pressed && ds.pressed]}
              >
                <View style={ds.flex}>
                  <Text style={ds.name}>{capital(formatMonth(key))}</Text>
                  {key === data.currentKey ? <Text style={ds.meta}>{c.ongoing}</Text> : null}
                </View>
                {on ? <Icon name="check" size={20} color={colors.plan} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      <InfoModal
        visible={howOpen}
        title={uiCopy.stats.idealHow}
        body={uiCopy.stats.idealHowBody}
        onClose={() => setHowOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  customize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  customizeOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  periodRow: { flexDirection: 'row', gap: space.sm, alignItems: 'stretch' },
  periodBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hero: { padding: space.xl, gap: space.sm },
  smallHero: { fontSize: 30, lineHeight: 36 },
  bento: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { flexGrow: 1, flexBasis: 120, minWidth: 0, gap: space.xs, padding: space.md },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  compareCard: { borderColor: colors.compare, borderRadius: radius.hero },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  filter: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: space.sm },
  filterOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  chipOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  lifetime: { flexDirection: 'row', alignItems: 'center' },
});
