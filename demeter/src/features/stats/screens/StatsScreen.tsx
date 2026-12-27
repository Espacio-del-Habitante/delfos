import { useEffect, useMemo, useState } from 'react';
import { PersonalInflation } from '../components/PersonalInflation';
import { View, Text, StyleSheet, ScrollView, Share, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, card, type } from '../../../shared/theme';
import { formatCop, formatPct, formatQty, formatUnit } from '../../../shared/format';
import { navPillTop } from '../../../shared/BottomNav';
import { categoryMeta } from '../../../domain/categories';
import {
  spentTotal,
  categoryBars,
  categoryDetail,
  filterPriceRows,
  priceChangeRows,
  idealMonthlyMarket,
  monthlySpendPoints,
  monthlySpendSummary,
  priceChangePct,
  productFamilyKey,
  unreconciledTotal,
  type PriceFilter,
  type PriceSort,
  type StatsWidgetId,
} from '../../../domain/stats';
import { monthKeyBogota, nextMonthKey } from '../../../domain/dates';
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
import { mergeCategories } from '../../../domain/categories';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { InfoModal } from '../../../shared/InfoModal';
import { uiCopy } from '../../../shared/uiCopy';
import { WidgetPicker } from '../components/WidgetPicker';
import { CategorySpend, PriceHistoryChart, TrendMonthly } from '../components/ChartGadgets';
import { habitualShareMessage } from '../../../domain/shareDetail';

let rememberedPeriod = 'actual';

function formatPctExact(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return `${String(rounded).replace('.', ',')}%`;
}

function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString('es-CO', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

function shortDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Bogota',
  });
}

export function StatsScreen() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [editGadgets, setEditGadgets] = useState(false);
  const [period, setPeriodState] = useState(rememberedPeriod);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [productName, setProductName] = useState<string | null>(null);
  const [trendKey, setTrendKey] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [priceSort, setPriceSort] = useState<PriceSort>('name');
  const [howOpen, setHowOpen] = useState(false);
  const [pricePoint, setPricePoint] = useState<number | null>(null);

  function setPeriod(next: string) {
    rememberedPeriod = next;
    setPeriodState(next);
    setPeriodOpen(false);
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
      periodLabel: period === 'todo' ? 'Todo el historial' : monthLabel(monthKey || currentKey),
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
    await Share.share({
      message: habitualShareMessage(formatCop(data.ideal.total), uiCopy.stats.idealHint, lines),
    });
  }

  const showCategories = widgets.includes('donut') || widgets.includes('bars');

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ paddingBottom: 96, gap: 14 }} showsVerticalScrollIndicator={false}>
        {productName && selectedProduct ? (
          <View style={styles.card}>
            <Pressable onPress={() => { setProductName(null); setPricePoint(null); }} accessibilityRole="button" accessibilityLabel={uiCopy.stats.back}>
              <Text style={styles.link}>{uiCopy.stats.back}</Text>
            </Pressable>
            <Text style={styles.cardTitle}>{selectedProduct.name}</Text>
            <Text style={styles.muted}>{uiCopy.stats.productHistory}</Text>
            <Text style={styles.hero}>{formatCop(selectedProduct.unitPrice)}</Text>
            <Text style={styles.muted}>por {formatUnit(selectedProduct.unit)}</Text>
            {selectedProduct.delta != null && selectedProduct.deltaPct != null ? (
              <Text style={styles.muted}>
                {selectedProduct.delta > 0 ? uiCopy.stats.priceUp : selectedProduct.delta < 0 ? uiCopy.stats.priceDown : uiCopy.stats.priceSame}
                {' '}
                {formatCop(Math.abs(selectedProduct.delta))} · {formatPctExact(selectedProduct.deltaPct)}
              </Text>
            ) : (
              <Text style={styles.muted}>{uiCopy.stats.priceInsufficient}</Text>
            )}
            <PriceHistoryChart history={selectedProduct.history} selected={pricePoint} onSelect={setPricePoint} />
            {pricePoint != null && selectedProduct.history[pricePoint] ? (
              <Text style={styles.amount}>
                {uiCopy.stats.exactPrice} {formatCop(selectedProduct.history[pricePoint].unitPrice)}
                {selectedProduct.history[pricePoint].date ? ` · ${shortDate(selectedProduct.history[pricePoint].date)}` : ''}
              </Text>
            ) : null}
            {selectedProduct.history.map((point, index) => {
              const previous = index > 0 ? selectedProduct.history[index - 1].unitPrice : null;
              const step = previous != null ? priceChangePct(previous, point.unitPrice) : null;
              return (
                <Pressable
                  key={`${point.date}-${index}`}
                  onPress={() => setPricePoint(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${uiCopy.stats.exactPrice} ${formatCop(point.unitPrice)}`}
                  style={[styles.pricePoint, pricePoint === index && styles.catRowOn]}
                >
                  <Text style={styles.rowName}>{shortDate(point.date)}</Text>
                  <Text style={styles.muted}>{step != null ? formatPctExact(step) : ''}</Text>
                  <Text style={styles.amount}>{formatCop(point.unitPrice)}</Text>
                </Pressable>
              );
            })}
            {selectedProduct.overallPct != null ? (
              <Text style={styles.muted}>
                {uiCopy.stats.accumulated} · {formatPctExact(selectedProduct.overallPct)}
              </Text>
            ) : null}
          </View>
        ) : categoryId && detail && detailMeta ? (
          <View style={styles.card}>
            <Pressable onPress={() => setCategoryId(null)} accessibilityRole="button" accessibilityLabel={uiCopy.stats.back}>
              <Text style={styles.link}>{uiCopy.stats.back}</Text>
            </Pressable>
            <Text style={styles.cardTitle}>
              {detailMeta.emoji} {detailMeta.label}
            </Text>
            <Text style={styles.muted}>{data.periodLabel}</Text>
            <Text style={styles.hero}>{formatCop(detail.total)}</Text>
            <Text style={styles.muted}>{uiCopy.stats.categorySpend}</Text>
            <Text style={styles.section}>{uiCopy.stats.products}</Text>
            {detail.products.map((product) => (
              <Pressable
                key={`${product.name}-${product.unit}`}
                onPress={() => {
                  const key = productFamilyKey(product.name);
                  const match = data.prices.find((row) => row.name === key || productFamilyKey(row.name) === key);
                  if (match) setProductName(match.name);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Ver historial de ${product.name}`}
                style={styles.pricePoint}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowName}>{product.name}</Text>
                  <Text style={styles.muted}>{formatQty(product.qty, product.unit)}</Text>
                </View>
                <Text style={styles.amount}>{formatCop(product.amount)}</Text>
              </Pressable>
            ))}
            <Text style={styles.section}>{uiCopy.stats.categoryHistory}</Text>
            {detail.months.map((month) => (
              <View key={month.key} style={styles.pricePoint}>
                <Text style={styles.rowName}>{monthLabel(month.key)}</Text>
                <Text style={styles.amount}>{formatCop(month.amount)}</Text>
              </View>
            ))}
            <Text style={styles.section}>{uiCopy.stats.vsPrevious}</Text>
            {detail.comparable && detail.previousAmount != null ? (
              <Text style={styles.muted}>
                {formatCop(detail.previousAmount)} · ahora {formatCop(detail.total)}
              </Text>
            ) : data.month.incomplete ? (
              <Text style={styles.muted}>{uiCopy.stats.notComparable}</Text>
            ) : (
              <Text style={styles.muted}>{uiCopy.stats.noPrevious}</Text>
            )}
          </View>
        ) : (
          <>
            <View style={styles.headRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{uiCopy.stats.title}</Text>
                <Text style={styles.sub}>{uiCopy.stats.subtitle}</Text>
              </View>
              <TourTarget id="tour-gadgets" style={styles.editHit}>
                <Pressable
                  onPress={() => setEditGadgets((value) => !value)}
                  style={({ pressed }) => [styles.editHit, pressed && { opacity: 0.55 }]}
                  hitSlop={8}
                  accessibilityLabel={editGadgets ? uiCopy.stats.done : uiCopy.stats.customize}
                >
                  <Text style={[styles.editLink, editGadgets && styles.editLinkOn]}>
                    {editGadgets ? uiCopy.stats.done : uiCopy.stats.customize}
                  </Text>
                </Pressable>
              </TourTarget>
            </View>

            {!ready ? (
              <Text style={styles.muted}>{uiCopy.stats.loading}</Text>
            ) : (
              <>
                {editGadgets ? <WidgetPicker selected={widgets} onChange={setStatsWidgets} /> : null}

                <View style={styles.periodRow}>
                  <Pressable
                    onPress={() => setPeriodOpen((value) => !value)}
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy.stats.choosePeriod}
                    style={styles.periodBtn}
                  >
                    <Text style={styles.periodTxt}>{data.periodLabel}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPeriod('todo')}
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy.stats.allHistory}
                    style={[styles.todoBtn, period === 'todo' && styles.todoOn]}
                  >
                    <Text style={styles.periodTxt}>{uiCopy.stats.allHistoryShort}</Text>
                  </Pressable>
                </View>
                {periodOpen ? (
                  <View style={styles.card}>
                    {data.monthChoices.map((key) => (
                      <Pressable
                        key={key}
                        onPress={() => setPeriod(key)}
                        accessibilityRole="button"
                        accessibilityLabel={`Elegir mes ${monthLabel(key)}`}
                        style={styles.pricePoint}
                      >
                        <Text style={styles.rowName}>{monthLabel(key)}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View style={styles.bento}>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>{uiCopy.stats.spent}</Text>
                    <Text style={styles.tileValue}>{formatCop(period === 'todo' ? data.yearTotal : data.month.paid)}</Text>
                  </View>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>
                      {period !== 'todo' && data.month.available < 0 ? uiCopy.stats.over : uiCopy.stats.available}
                    </Text>
                    <Text style={styles.tileValue}>
                      {period === 'todo' || data.month.budget <= 0
                        ? '—'
                        : formatCop(Math.abs(data.month.available))}
                    </Text>
                  </View>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>{uiCopy.stats.purchases}</Text>
                    <Text style={styles.tileValue}>
                      {uiCopy.stats.purchaseCount(period === 'todo' ? data.trips.length : data.month.purchases)}
                    </Text>
                  </View>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>{uiCopy.stats.budgetUsed}</Text>
                    <Text style={styles.tileValue}>
                      {period !== 'todo' && data.month.budget > 0 ? `${formatUsedPct(data.usedPct)}%` : '—'}
                    </Text>
                    {period !== 'todo' && data.month.budget > 0 ? (
                      <View style={styles.track}>
                        <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, data.usedPct))}%` }]} />
                      </View>
                    ) : (
                      <Text style={styles.muted}>{uiCopy.stats.budgetMissing}</Text>
                    )}
                  </View>
                </View>

                {period !== 'todo' && data.month.incomplete ? (
                  <Text style={styles.muted}>{uiCopy.stats.monthOpen}</Text>
                ) : null}
                {period !== 'todo' && data.month.purchases === 0 ? (
                  <Text style={styles.muted}>{uiCopy.stats.emptyMonth} No hay tendencia que comparar.</Text>
                ) : null}
                {period !== 'todo' && data.month.budget > 0 ? (
                  <Text style={styles.muted}>{uiCopy.stats.budgetLine(formatCop(data.month.budget))}</Text>
                ) : null}

                <PersonalInflation />

                {period !== 'todo' ? (
                  <View style={styles.card}>
                    <Text style={styles.tileLabel}>{uiCopy.stats.historyTotal}</Text>
                    <Text style={styles.hero}>{formatCop(data.yearTotal)}</Text>
                    <Text style={styles.muted}>{uiCopy.stats.historyHint}</Text>
                  </View>
                ) : null}

                {data.gap !== 0 ? <Text style={styles.muted}>{uiCopy.stats.gap(formatCop(data.gap))}</Text> : null}

                {showCategories ? (
                  <CategorySpend
                    bars={data.bars}
                    selectedId={highlightId}
                    onSelect={(id) => {
                      setHighlightId(id);
                      setCategoryId(id);
                    }}
                  />
                ) : null}

                {widgets.includes('trend') ? (
                  <TrendMonthly series={data.months} selectedKey={trendKey} onSelect={setTrendKey} />
                ) : null}

                {widgets.includes('ideal') ? (
                  <View style={styles.idealCard}>
                    <Text style={styles.cardTitle}>{uiCopy.stats.ideal}</Text>
                    <Text style={styles.muted}>{uiCopy.stats.idealHint}</Text>
                    {data.ideal.items.length === 0 ? (
                      <Text style={styles.muted}>
                        {data.ideal.limited
                          ? uiCopy.stats.idealLimited(data.ideal.monthsSampled)
                          : `${uiCopy.stats.idealNeed} Ahora hay ${data.ideal.monthsSampled}.`}
                      </Text>
                    ) : (
                      <>
                        <Text style={styles.hero}>{formatCop(data.ideal.total)}</Text>
                        {data.ideal.items.map((item) => (
                          <View key={item.name} style={styles.pricePoint}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.rowName}>{item.name}</Text>
                              <Text style={styles.muted}>
                                {formatQty(item.qty, item.unit)}
                                {item.monthsPresent != null
                                  ? ` · ${uiCopy.stats.idealFreq(item.monthsPresent, item.windowMonths || 3)}`
                                  : ''}
                              </Text>
                            </View>
                            <Text style={styles.amount}>{formatCop(item.amount)}</Text>
                          </View>
                        ))}
                      </>
                    )}
                    <Pressable onPress={() => setHowOpen(true)} accessibilityRole="button" accessibilityLabel={uiCopy.stats.idealHow}>
                      <Text style={styles.link}>{uiCopy.stats.idealHow}</Text>
                    </Pressable>
                    {data.ideal.items.length > 0 ? (
                      <Pressable
                        onPress={() => void shareHabitual()}
                        accessibilityRole="button"
                        accessibilityLabel={uiCopy.stats.shareAction}
                        style={styles.shareInline}
                      >
                        <Text style={styles.shareInlineTxt}>{uiCopy.stats.shareAction}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {widgets.includes('prices') ? (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>{uiCopy.stats.prices}</Text>
                    <Text style={styles.muted}>{uiCopy.stats.pricesHint}</Text>
                    <View style={styles.filters}>
                      {([
                        ['all', uiCopy.stats.filterAll],
                        ['up', uiCopy.stats.filterUp],
                        ['down', uiCopy.stats.filterDown],
                        ['same', uiCopy.stats.filterSame],
                      ] as const).map(([id, label]) => (
                        <Pressable
                          key={id}
                          onPress={() => setPriceFilter(id)}
                          accessibilityRole="button"
                          accessibilityLabel={label}
                          style={[styles.chip, priceFilter === id && styles.chipOn]}
                        >
                          <Text style={styles.chipTxt}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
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
                          style={[styles.chip, priceSort === id && styles.chipOn]}
                        >
                          <Text style={styles.chipTxt}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                    {visiblePrices.length === 0 ? (
                      <Text style={styles.muted}>{uiCopy.stats.pricesEmpty}</Text>
                    ) : (
                      visiblePrices.map((row) => {
                        const unitName = formatUnit(row.unit);
                        const change =
                          row.status === 'insufficient'
                            ? uiCopy.stats.priceInsufficient
                            : row.status === 'same'
                              ? uiCopy.stats.priceSame
                              : `${row.status === 'up' ? uiCopy.stats.priceUp : uiCopy.stats.priceDown} ${formatCop(Math.abs(row.delta || 0))} · ${row.deltaPct != null ? formatPctExact(row.deltaPct) : ''}`;
                        const signed = change;
                        return (
                          <Pressable
                            key={row.name}
                            onPress={() => setProductName(row.name)}
                            accessibilityRole="button"
                            accessibilityLabel={`Ver historial de ${row.name}`}
                            style={styles.pricePoint}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.rowName}>{row.name}</Text>
                              <Text style={styles.muted}>
                                {uiCopy.stats.pricePer(formatCop(row.unitPrice), unitName)}
                                {row.previousPrice != null ? ` · ${uiCopy.stats.priceBefore(formatCop(row.previousPrice))}` : ''}
                              </Text>
                              <Text style={styles.muted}>
                                {row.status === 'up' ? '▲ ' : row.status === 'down' ? '▼ ' : row.status === 'same' ? '= ' : ''}
                                {signed}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                ) : null}

                {widgets.includes('share') && !widgets.includes('ideal') ? (
                  <View style={styles.shareCard}>
                    <Text style={styles.shareTitle}>{uiCopy.stats.shareTitle}</Text>
                    <Text style={styles.shareBody}>
                      {data.ideal.items.length ? uiCopy.stats.idealHint : uiCopy.stats.shareEmpty}
                    </Text>
                    {data.ideal.items.length ? (
                      <Pressable onPress={() => void shareHabitual()} style={styles.shareBtn} accessibilityRole="button" accessibilityLabel={uiCopy.stats.shareAction}>
                        <Text style={styles.shareBtnTxt}>{uiCopy.stats.shareAction}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>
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
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.md },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 4 },
  title: { ...type.title, fontSize: 24 },
  sub: { ...type.label, marginTop: 4 },
  editHit: { marginTop: 6, minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 },
  editLink: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.primary },
  editLinkOn: { color: colors.primaryDark },
  muted: { ...type.label },
  card: { ...card(), padding: space.md, gap: 10 },
  cardTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, color: colors.text },
  amount: { color: colors.primary, fontFamily: 'Inter_700Bold' },
  hero: { fontFamily: 'Inter_800ExtraBold', fontSize: 26, color: colors.primary },
  link: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.primary, minHeight: 44, textAlignVertical: 'center' },
  periodRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  periodBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  todoBtn: {
    minHeight: 44,
    minWidth: 64,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  todoOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  periodTxt: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.text },
  bento: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    ...card(),
    width: '48%',
    flexGrow: 1,
    minWidth: 132,
    padding: space.md,
    gap: 6,
  },
  tileLabel: { ...type.label },
  tileValue: { fontFamily: 'Inter_800ExtraBold', fontSize: 20, color: colors.text },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.primary },
  idealCard: { ...card(), padding: space.md, gap: 8, borderColor: colors.primaryLine },
  section: { fontFamily: 'Inter_700Bold', fontSize: 14, color: colors.text, marginTop: 4 },
  pricePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  catRowOn: { backgroundColor: colors.primarySoft, borderRadius: radius.sm },
  rowName: { fontFamily: 'Inter_600SemiBold', color: colors.text, fontSize: 14 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipTxt: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.text },
  shareCard: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: space.md, gap: 8 },
  shareTitle: { color: colors.surface, fontFamily: 'Inter_800ExtraBold', fontSize: 20 },
  shareBody: { color: colors.onPrimaryMuted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 },
  shareBtn: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  shareBtnTxt: { color: colors.primaryDark, fontFamily: 'Inter_700Bold', fontSize: 13 },
  shareInline: { minHeight: 44, justifyContent: 'center' },
  shareInlineTxt: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.primary },
});
