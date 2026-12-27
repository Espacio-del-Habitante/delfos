import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { personalInflation, statsHistoryName, type InflationProduct } from '../../../domain/personalInflation';
import { priceChangeRows } from '../../../domain/stats';
import { getProducts, initStore, listStatsTrips, subscribe } from '../../../services/store';
import { formatStoreName, formatCop, formatDate, formatMonth, formatQty, formatUnit } from '../../../shared/format';
import { Choice, FeaturePage, Loading, Notice, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { colors, fonts, radius, space, typography } from '../../../shared/theme';
import { Button, SoftCard } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { dataCopy } from '../../../shared/copy/data';
import { Disclosure, InflationChart, PriceHistoryChart } from './ChartGadgets';

const copy = uiCopy.inflation;
type Range = 1 | 3 | 6 | 'all';
const RANGES: Range[] = [1, 3, 6, 'all'];

function percent(value: number, signed = false) {
  const rounded = Math.round(value * 100) / 100;
  const text = Math.abs(rounded).toLocaleString('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${rounded < 0 ? '−' : signed && rounded > 0 ? '+' : ''}${text}\u00a0%`;
}

function signedMoney(value: number) {
  const rounded = Math.round(value);
  if (!rounded) return formatCop(0);
  return `${rounded > 0 ? '+' : '−'}${formatCop(Math.abs(rounded))}`;
}

function monthPart(key: string, part: 'long' | 'year') {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString('es-CO', {
    ...(part === 'year' ? { year: 'numeric' } : { month: 'long' }),
    timeZone: 'America/Bogota',
  });
}

const monthName = (key: string) => formatMonth(key);

function dateName(iso: string) {
  return formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
}

type HistoryTarget = {
  key: string;
  name: string;
  originalName: string;
  unit: string;
};

export function PersonalInflation({ onOpenProduct }: { onOpenProduct?: (name: string) => void }) {
  const tick = useStoreTick(subscribe);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [range, setRange] = useState<Range>('all');
  const [chartMonth, setChartMonth] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<HistoryTarget | null>(null);
  const [historyPoint, setHistoryPoint] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    initStore().then(
      () => {
        if (alive) setReady(true);
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const data = useMemo(() => {
    void tick;
    return personalInflation(listStatsTrips(), { range });
  }, [tick, ready, range]);

  function changeRange(next: Range) {
    setRange(next);
    setChartMonth(null);
  }

  function existingHistory(product: HistoryTarget) {
    if (!onOpenProduct) return null;
    const allowed = new Set(listStatsTrips().map((trip) => trip.id));
    const products = Object.fromEntries(
      Object.entries(getProducts()).map(([key, item]) => [
        key,
        {
          ...item,
          priceHistory: (item.priceHistory || []).filter((point) => !point.tripId || allowed.has(point.tripId)),
        },
      ]),
    );
    return statsHistoryName(priceChangeRows(products), product);
  }

  function openProduct(product: HistoryTarget) {
    const existing = existingHistory(product);
    if (existing && onOpenProduct) onOpenProduct(existing);
    else {
      setHistoryPoint(null);
      setHistoryTarget(product);
    }
  }

  const selected = data.selected;
  const period = (key: string) => {
    const label = monthName(key);
    return data.periods.find((p) => p.key === key)?.incomplete ? copy.withOngoing(label) : label;
  };

  function productRow(product: InflationProduct) {
    const name = product.name || copy.unknownProduct;
    const change = copy.productChange(signedMoney(product.difference), percent(product.pct, true));
    return (
      <Pressable
        key={product.key}
        onPress={() => openProduct(product)}
        accessibilityRole="button"
        accessibilityLabel={`${copy.openProduct(name)}, ${formatQty(product.qty, product.unit)}, ${change}`}
        style={({ pressed }) => [styles.product, pressed && styles.pressed]}
      >
        <View style={styles.between}>
          <ProductIcon name={name} size={24} />
          <Text style={[styles.name, styles.flex]}>{name}</Text>
          <Text style={[styles.amount, { color: product.difference > 0 ? colors.priceUp : product.difference < 0 ? colors.priceDown : colors.secondary }]}>
            {signedMoney(product.difference)} · {percent(product.pct, true)}
          </Text>
        </View>
        <Text style={styles.meta}>
          {copy.productPrices(
            formatQty(product.qty, product.unit),
            formatCop(product.basePrice),
            formatCop(product.currentPrice),
            formatUnit(product.unit),
          )}
        </Text>
      </Pressable>
    );
  }

  const header = (
    <Text accessibilityRole="header" style={styles.title}>
      {copy.title}
    </Text>
  );

  if (!ready) {
    return (
      <SoftCard style={styles.card}>
        {header}
        {failed ? (
          <Notice text={copy.loadError} tone="error" action={copy.retry} onAction={() => setAttempt((n) => n + 1)} />
        ) : (
          <Loading text={copy.loading} />
        )}
      </SoftCard>
    );
  }

  const increases = selected?.products.filter((product) => product.difference > 0).slice(0, 3) || [];
  const reference =
    selected?.status === 'ready'
      ? selected
      : [...data.series].reverse().find((point) => point.status === 'ready') || null;
  const activePoint = data.series.find((point) => point.month === chartMonth) || selected;
  const hasChart = Boolean(reference);
  const history = historyTarget ? data.history.filter((point) => point.key === historyTarget.key) : [];

  const chartPoints = data.series.map((point) => {
    const isBase = point.status === 'base';
    const value = isBase ? 0 : point.pct;
    const label = period(point.month);
    const detail = isBase
      ? copy.baseChart(label, reference?.baseCost == null ? copy.noData : formatCop(reference.baseCost))
      : point.status === 'ready'
        ? copy.chartValue(label, formatCop(point.currentCost!), percent(point.pct!, true))
        : `${label} · ${data.periods.some((p) => p.key === point.month) ? copy.noData : copy.noPurchases}`;
    return {
      key: point.month,
      month: monthPart(point.month, 'long'),
      year: monthPart(point.month, 'year'),
      value,
      valueLabel: isBase
        ? copy.base
        : point.status === 'ready'
          ? percent(point.pct!, true)
          : data.periods.some((p) => p.key === point.month)
            ? copy.noData
            : copy.noPurchases,
      caption:
        isBase && reference
          ? copy.chartCoverage(reference.comparedCount, reference.totalCount)
          : point.status === 'ready'
            ? copy.chartCoverage(point.comparedCount, point.totalCount)
            : '',
      ongoing: data.periods.some((p) => p.key === point.month && p.incomplete),
      accessibilityLabel: copy.chartA11y(detail),
      detail,
    };
  });
  const activeChart = chartPoints.find((point) => point.key === activePoint?.month);

  return (
    <SoftCard style={styles.card}>
      {header}
      {data.periods.length > 1 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.chooseRange} style={styles.ranges}>
          {RANGES.map((item) => (
            <Choice
              key={item}
              compact
              label={range === item ? `✓ ${copy.ranges[item]}` : copy.ranges[item]}
              accessibilityLabel={copy.rangeA11y(copy.ranges[item])}
              selected={range === item}
              onPress={() => changeRange(item)}
            />
          ))}
        </View>
      ) : null}

      {selected ? (
        <Text
          style={styles.body}
          accessibilityLabel={copy.periodA11y(period(selected.baseMonth), period(selected.month))}
        >
          {copy.sameBasket(period(selected.baseMonth), period(selected.month))}
        </Text>
      ) : null}

      {selected?.status === 'ready' ? (
        <>
          <View style={styles.bento}>
            <View style={styles.tile}>
              <Text style={styles.hero}>{percent(selected.pct!, true)}</Text>
              <Text style={styles.meta}>{copy.variation}</Text>
            </View>
            <View style={styles.tile}>
              <Text style={styles.money}>
                {Math.round(selected.difference!) > 0
                  ? copy.more(formatCop(selected.difference))
                  : Math.round(selected.difference!) < 0
                    ? copy.less(formatCop(Math.abs(selected.difference!)))
                    : formatCop(0)}
              </Text>
              <Text style={styles.meta}>
                {Math.round(selected.difference!) > 0
                  ? copy.additional
                  : Math.round(selected.difference!) < 0
                    ? copy.savings
                    : copy.unchanged}
              </Text>
            </View>
          </View>
          <Text style={styles.body}>{copy.costs(formatCop(selected.baseCost), formatCop(selected.currentCost))}</Text>
        </>
      ) : (
        <View style={planningStyles.stack}>
          <Text style={styles.name}>{copy.insufficientTitle}</Text>
          <Text style={styles.body}>{selected ? copy.noComparable : copy.insufficient}</Text>
          {range !== 'all' && data.periods.length > 1 ? (
            <Button label={copy.viewAll} variant="ghost" wrap onPress={() => changeRange('all')} />
          ) : null}
        </View>
      )}

      {selected?.status === 'ready' && selected.incomplete ? <Notice text={copy.provisional} /> : null}

      {selected ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.meta}>
            {copy.coverage(selected.comparedCount, selected.totalCount, percent(selected.coveragePct))}
          </Text>
          {selected.status === 'ready' && (selected.excluded.length > 0 || selected.invalidLines > 0) ? (
            <Text style={styles.meta}>{copy.limited}</Text>
          ) : null}
          {selected.status === 'ready' && selected.comparedCount === 1 ? (
            <Text style={styles.meta}>{copy.single}</Text>
          ) : null}
        </View>
      ) : null}

      {hasChart ? (
        <View style={planningStyles.stack}>
          <Text accessibilityRole="header" style={styles.name}>
            {copy.evolution}
          </Text>
          <InflationChart points={chartPoints} selectedKey={activePoint?.month || null} onSelect={setChartMonth} />
          {activeChart && activePoint && (chartMonth != null || activePoint.month !== selected?.month) ? (
            <View style={styles.chartDetail} accessibilityLiveRegion="polite">
              <Text style={styles.name}>{activeChart.detail}</Text>
              {activePoint.status === 'ready' ? (
                <>
                  <Text style={styles.meta}>
                    {copy.costs(formatCop(activePoint.baseCost), formatCop(activePoint.currentCost))}
                  </Text>
                  <Text style={styles.meta}>
                    {copy.coverage(activePoint.comparedCount, activePoint.totalCount, percent(activePoint.coveragePct))}
                  </Text>
                </>
              ) : activePoint.status === 'base' && reference ? (
                <Text style={styles.meta}>{copy.baseReference(period(activePoint.month))}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {selected?.status === 'ready' ? (
        <>
          <View style={planningStyles.stack}>
            <Text accessibilityRole="header" style={styles.name}>
              {copy.contributors}
            </Text>
            {increases.length ? increases.map(productRow) : <Text style={styles.meta}>{copy.noIncreases}</Text>}
          </View>
          <Disclosure title={copy.allProducts(selected.products.length)}>
            {selected.products.map(productRow)}
          </Disclosure>
        </>
      ) : null}

      {selected && selected.excluded.length > 0 ? (
        <Disclosure title={copy.excluded(selected.excluded.length)}>
          <Text style={styles.meta}>{copy.excludedHint}</Text>
          {selected.excluded.map((product) => (
            <Pressable
              key={product.key}
              onPress={() => openProduct(product)}
              accessibilityRole="button"
              accessibilityLabel={`${copy.openProduct(product.name || copy.unknownProduct)}, ${formatUnit(product.unit)}`}
              style={({ pressed }) => [styles.product, pressed && styles.pressed]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ProductIcon name={product.name || copy.unknownProduct} size={24} />
                <Text style={[styles.name, { flexShrink: 1 }]}>
                  {product.name || copy.unknownProduct} · {formatUnit(product.unit)}
                </Text>
              </View>
              <Text style={styles.meta}>{copy.excludedReason[product.reason]}</Text>
            </Pressable>
          ))}
        </Disclosure>
      ) : null}

      {selected && selected.invalidLines > 0 ? (
        <Text style={styles.meta}>{copy.invalidLines(selected.invalidLines)}</Text>
      ) : null}

      <Disclosure title={copy.how}>
        <Text style={styles.body}>{copy.howBody}</Text>
        <Text style={styles.body}>{copy.howGrouping}</Text>
        {selected?.baseCoveragePct != null ? (
          <Text style={styles.body}>{copy.moneyCoverage(percent(selected.baseCoveragePct))}</Text>
        ) : null}
        {increases.length > 0 ? <Text style={styles.body}>{copy.contributorsHint}</Text> : null}
        {hasChart ? <Text style={styles.body}>{copy.chartHint}</Text> : null}
        {new Set(data.series.filter((p) => p.status === 'ready').map((p) => p.products.map((x) => x.key).sort().join('|'))).size > 1 ? (
          <Text style={styles.body}>{copy.changingCoverage}</Text>
        ) : null}
        <Text style={styles.body}>{dataCopy.stats.spendingMeaning}</Text>
        <Text style={styles.body}>{copy.disclaimer}</Text>
      </Disclosure>

      <FeaturePage
        visible={historyTarget != null}
        title={copy.historyTitle}
        onClose={() => setHistoryTarget(null)}
      >
        {historyTarget ? (
          <>
            <Text accessibilityRole="header" style={styles.title}>
              {historyTarget.name || copy.unknownProduct}
            </Text>
            <Text style={styles.body}>{copy.historyUnit(formatUnit(historyTarget.unit))}</Text>
            {history.length ? (
              <SoftCard style={styles.card}>
                <PriceHistoryChart
                  history={history.map((point) => ({ unitPrice: point.price, date: point.date }))}
                  selected={historyPoint}
                  onSelect={setHistoryPoint}
                  unit={historyTarget.unit}
                />
                {[...history].reverse().map((point, index, rows) => {
                  const previous = rows[index + 1];
                  const change = previous ? ((point.price - previous.price) / previous.price) * 100 : null;
                  const date = dateName(point.date);
                  const chronological = history.length - 1 - index;
                  return (
                    <Pressable
                      key={`${point.date}-${index}`}
                      onPress={() => setHistoryPoint(chronological)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: (historyPoint ?? history.length - 1) === chronological }}
                      style={[styles.product, (historyPoint ?? history.length - 1) === chronological && { backgroundColor: colors.planSoft }]}
                    >
                      <View style={styles.between}>
                        <Text style={[styles.name, styles.flex]}>{date}</Text>
                        <Text style={styles.amount}>{formatCop(point.price)}</Text>
                      </View>
                      <Text style={styles.meta}>
                        {copy.historyPurchase(formatQty(point.qty, point.unit), formatCop(point.amount))}
                      </Text>
                      {point.storeName ? <Text style={styles.meta}>{formatStoreName(point.storeName)}</Text> : null}
                      {change != null ? <Text style={styles.meta}>{percent(change, true)}</Text> : null}
                    </Pressable>
                  );
                })}
              </SoftCard>
            ) : (
              <Text style={styles.body}>{copy.historyEmpty}</Text>
            )}
          </>
        ) : null}
      </FeaturePage>
    </SoftCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: space.lg, gap: space.md, width: '100%', maxWidth: 960, alignSelf: 'center' },
  title: { ...typography.section },
  body: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.secondary },
  name: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  meta: { ...typography.caption, fontVariant: ['tabular-nums'] },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  bento: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  tile: { flexGrow: 1, flexBasis: 130, minWidth: 0, gap: 2 },
  hero: { ...typography.heroAmount, fontSize: 28, lineHeight: 34, color: colors.text },
  money: { ...typography.amount, color: colors.text },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space.xs },
  flex: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
  amount: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
  product: { minHeight: 48, paddingVertical: space.sm, paddingHorizontal: space.xs, gap: 2, borderBottomWidth: 1, borderBottomColor: colors.border, borderRadius: radius.sm },
  pressed: { opacity: 0.7 },
  chartDetail: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm, gap: 2 },
});
