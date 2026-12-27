import { useEffect, useRef, useState, type ComponentRef } from 'react';
import Svg, { Circle, Line } from 'react-native-svg';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, space, type } from '../../../shared/theme';
import { formatCop, formatPct } from '../../../shared/format';
import { chartPalette as CHART_PALETTE } from '../../../shared/theme';
import { niceMoneyScale, type MonthSpendPoint } from '../../../domain/stats';
import { uiCopy } from '../../../shared/uiCopy';

type Bar = {
  id: string;
  label: string;
  emoji: string;
  amount: number;
  pct: number;
};

function milesLabel(amount: number) {
  if (amount <= 0) return '$0';
  const miles = amount / 1000;
  const text = Number.isInteger(miles) ? String(miles) : miles.toLocaleString('es-CO', { maximumFractionDigits: 1 });
  return `$${text} mil`;
}

export function CategorySpend({
  bars,
  selectedId,
  onSelect,
}: {
  bars: Bar[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (!bars.length) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{uiCopy.stats.categories}</Text>
        <Text style={styles.muted}>{uiCopy.stats.categoriesEmpty}</Text>
      </View>
    );
  }
  const total = bars.reduce((sum, bar) => sum + bar.amount, 0) || 1;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{uiCopy.stats.categories}</Text>
      <Text style={styles.muted}>{uiCopy.stats.categoryOpen}</Text>
      <View style={styles.stack}>
        {bars.map((bar, index) => {
          const pct = (bar.amount / total) * 100;
          return (
            <Pressable
              key={`seg-${bar.id}`}
              onPress={() => onSelect(bar.id)}
              accessibilityRole="button"
              accessibilityLabel={uiCopy.stats.selectCategory(bar.label, formatCop(bar.amount), formatPct(pct))}
              style={{
                flex: Math.max(bar.amount, 1),
                backgroundColor: CHART_PALETTE[index % CHART_PALETTE.length],
                opacity: selectedId && selectedId !== bar.id ? 0.35 : 1,
              }}
            />
          );
        })}
      </View>
      {bars.map((bar, index) => {
        const selected = selectedId === bar.id;
        const pct = (bar.amount / total) * 100;
        return (
          <Pressable
            key={bar.id}
            onPress={() => onSelect(bar.id)}
            accessibilityRole="button"
            accessibilityLabel={uiCopy.stats.selectCategory(bar.label, formatCop(bar.amount), formatPct(pct))}
            style={[styles.catRow, selected && styles.catRowOn]}
          >
            <View style={[styles.swatch, { backgroundColor: CHART_PALETTE[index % CHART_PALETTE.length] }]} />
            <View style={styles.catCopy}>
              <Text style={styles.catName}>
                {bar.emoji} {bar.label}
              </Text>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(pct, 4)}%`,
                      backgroundColor: CHART_PALETTE[index % CHART_PALETTE.length],
                    },
                  ]}
                />
              </View>
            </View>
            <View style={styles.catNums}>
              <Text style={styles.amount}>{formatCop(bar.amount)}</Text>
              <Text style={styles.muted}>{formatPct(pct)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TrendMonthly({
  series,
  selectedKey,
  onSelect,
}: {
  series: MonthSpendPoint[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  if (series.length < 2) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{uiCopy.stats.trend}</Text>
        <Text style={styles.muted}>{uiCopy.stats.trendEmpty}</Text>
      </View>
    );
  }
  const scale = niceMoneyScale(Math.max(...series.map((point) => point.value)));
  const selected = series.find((point) => point.key === selectedKey) || series[series.length - 1];
  const selectedIndex = series.findIndex((point) => point.key === selected.key);
  const prev = selectedIndex > 0 ? series[selectedIndex - 1] : null;
  const comparable = Boolean(prev && !selected.incomplete && !prev.incomplete);
  const diff = prev ? selected.value - prev.value : null;
  const pct = prev && prev.value && diff != null ? Math.round((diff / prev.value) * 10000) / 100 : null;

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{uiCopy.stats.trend}</Text>
      <Text style={styles.muted}>{uiCopy.stats.trendHint}</Text>
      <View style={styles.chartRow}>
        <View style={styles.axis}>
          {[...scale.ticks].reverse().map((tick) => (
            <Text key={tick} style={styles.axisTxt}>
              {milesLabel(tick)}
            </Text>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bars}>
          {series.map((point) => {
            const height = Math.max(8, Math.round((point.value / scale.top) * 132));
            const on = point.key === selected.key;
            return (
              <Pressable
                key={point.key}
                onPress={() => onSelect(point.key)}
                accessibilityRole="button"
                accessibilityLabel={`Ver gasto de ${point.label}${point.incomplete ? ' en curso' : ''}, ${formatCop(point.value)}`}
                style={styles.barCol}
              >
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      { height },
                      point.incomplete && styles.barOpen,
                      on && styles.barOn,
                    ]}
                  />
                </View>
                <Text style={styles.barLabel}>{point.label}</Text>
                {point.incomplete ? <Text style={styles.openTag}>{uiCopy.stats.trendOpen}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={styles.detail}>
        <Text style={styles.catName}>
          {selected.label}
          {selected.incomplete ? ` · ${uiCopy.stats.trendOpen}` : ''}
        </Text>
        <Text style={styles.amount}>{formatCop(selected.value)}</Text>
        <Text style={styles.muted}>{uiCopy.stats.trendPurchases(selected.purchases)}</Text>
        {comparable && diff != null && pct != null ? (
          <Text style={styles.muted}>
            {uiCopy.stats.trendVsPrevious} {diff >= 0 ? '+' : '−'}
            {formatCop(Math.abs(diff))} · {String(pct).replace('.', ',')}%
          </Text>
        ) : selected.incomplete ? (
          <Text style={styles.muted}>{uiCopy.stats.trendNotComparable}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: 10,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  cardTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, color: colors.text },
  muted: { ...type.label },
  stack: { flexDirection: 'row', height: 28, borderRadius: radius.pill, overflow: 'hidden', gap: 2 },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  catRowOn: { backgroundColor: colors.primarySoft },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  catCopy: { flex: 1, minWidth: 0, gap: 4, alignSelf: 'stretch' },
  catName: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.text },
  track: { height: 8, width: '100%', borderRadius: radius.pill, backgroundColor: colors.primaryLine, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill },
  catNums: { alignItems: 'flex-end' },
  amount: { color: colors.primary, fontFamily: 'Inter_700Bold', fontSize: 14 },
  chartRow: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  axis: { width: 54, justifyContent: 'space-between', paddingBottom: 36 },
  axisTxt: { color: colors.muted, fontSize: 10, fontFamily: 'Inter_400Regular' },
  bars: { alignItems: 'flex-end', gap: 4, paddingRight: 4, minHeight: 168 },
  barCol: { width: 46, alignItems: 'center', gap: 4 },
  barTrack: { height: 132, justifyContent: 'flex-end' },
  bar: { width: 28, borderRadius: 8, backgroundColor: colors.primary },
  barOpen: { backgroundColor: colors.brandSecondary },
  barOn: { borderWidth: 2, borderColor: colors.primaryDark },
  barLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 11, color: colors.text },
  openTag: { fontFamily: 'Inter_600SemiBold', fontSize: 10, color: colors.muted, textAlign: 'center' },
  detail: { gap: 2, paddingTop: 4 },
  priceChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, minHeight: 132, paddingTop: 8 },
  priceCol: { flex: 1, minWidth: 36, alignItems: 'center', gap: 4 },
  priceTrack: { height: 96, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  priceBar: { width: 18, borderRadius: 6, backgroundColor: colors.primary },
  priceBarOn: { backgroundColor: colors.primaryDark, borderWidth: 2, borderColor: colors.primaryDark },
});

export function PriceHistoryChart({
  history,
  selected,
  onSelect,
}: {
  history: Array<{ unitPrice: number; date?: string }>;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const max = Math.max(...history.map((point) => point.unitPrice), 1);
  return (
    <View>
      <Text style={styles.muted}>{uiCopy.stats.priceChart}</Text>
      <View style={styles.priceChart}>
        {history.map((point, index) => {
          const height = Math.max(8, Math.round((point.unitPrice / max) * 96));
          const on = selected === index;
          return (
            <Pressable
              key={`${point.date || 'p'}-${index}`}
              onPress={() => onSelect(index)}
              accessibilityRole="button"
              accessibilityLabel={`${uiCopy.stats.exactPrice} ${formatCop(point.unitPrice)}`}
              style={styles.priceCol}
            >
              <View style={styles.priceTrack}>
                <View style={[styles.priceBar, { height }, on && styles.priceBarOn]} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export type InflationChartPoint = {
  key: string;
  month: string;
  year: string;
  value: number | null;
  valueLabel: string;
  caption: string;
  ongoing: boolean;
  accessibilityLabel: string;
};

export function InflationChart({
  points,
  selectedKey,
  onSelect,
}: {
  points: InflationChartPoint[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const columnWidth = Math.max(108, width / Math.max(points.length, 1));
  const totalWidth = columnWidth * points.length;
  const values = points.flatMap((point) => (point.value == null ? [] : [point.value]));
  const max = Math.max(...values, 1);
  const height = 112;
  const x = (index: number) => columnWidth * index + columnWidth / 2;
  const y = (value: number) => height - 8 - (value / max) * (height - 20);
  const firstKey = points[0]?.key;

  useEffect(() => {
    if (width > 0) scroll.current?.scrollToEnd({ animated: false });
  }, [width, firstKey, points.length]);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%' }}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: '100%' }}>
        <View style={{ width: totalWidth }}>
          <View style={{ height }}>
            <Svg width={totalWidth} height={height} pointerEvents="none">
              <Line x1={0} x2={totalWidth} y1={y(0)} y2={y(0)} stroke={colors.border} strokeWidth={1} />
              <Line x1={0} x2={totalWidth} y1={y(max)} y2={y(max)} stroke={colors.border} strokeWidth={1} />
              {points.slice(1).map((point, i) => {
                const previous = points[i];
                if (point.value == null || previous.value == null) return null;
                return (
                  <Line
                    key={`line-${point.key}`}
                    x1={x(i)}
                    y1={y(previous.value)}
                    x2={x(i + 1)}
                    y2={y(point.value)}
                    stroke={colors.primary}
                    strokeWidth={2.5}
                    strokeDasharray={point.ongoing ? '5 4' : undefined}
                  />
                );
              })}
              {points.map((point, i) =>
                point.value == null ? null : (
                  <Circle
                    key={`point-${point.key}`}
                    cx={x(i)}
                    cy={y(point.value)}
                    r={point.key === selectedKey ? 6 : 4}
                    fill={point.ongoing ? colors.surface : colors.primary}
                    stroke={colors.primaryDark}
                    strokeWidth={2}
                  />
                ),
              )}
            </Svg>
          </View>
          <View style={{ flexDirection: 'row', position: 'absolute', top: 0, left: 0, height }}>
            {points.map((point) => (
              <Pressable
                key={point.key}
                onPress={() => onSelect(point.key)}
                onFocus={() => onSelect(point.key)}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                focusable={false}
                style={{ width: columnWidth, height }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {points.map((point) => {
              const on = point.key === selectedKey;
              return (
                <Pressable
                  key={point.key}
                  onPress={() => onSelect(point.key)}
                  onFocus={() => onSelect(point.key)}
                  accessibilityRole="button"
                  accessibilityLabel={point.accessibilityLabel}
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  style={({ pressed }) => [
                    inflationStyles.point,
                    { width: columnWidth },
                    on && inflationStyles.selected,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text style={inflationStyles.value}>{point.valueLabel}</Text>
                  <Text style={inflationStyles.label}>{point.month}</Text>
                  <Text style={inflationStyles.label}>{point.year}</Text>
                  {point.ongoing ? <Text style={inflationStyles.label}>{uiCopy.inflation.ongoing}</Text> : null}
                  <Text style={inflationStyles.label}>{point.caption}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const inflationStyles = StyleSheet.create({
  point: {
    minHeight: 44,
    alignItems: 'center',
    paddingVertical: space.xs,
    paddingHorizontal: 4,
    gap: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  value: { ...type.label, color: colors.primaryDark, textAlign: 'center' },
  label: { ...type.body, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
