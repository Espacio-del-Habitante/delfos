import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../../shared/theme';
import { formatCop, formatCopCompact, formatDate, formatMonth, formatPercent, formatUnit } from '../../../shared/format';
import { monthKeyBogota } from '../../../domain/dates';
import { niceMoneyScale, type MonthSpendPoint } from '../../../domain/stats';
import { uiCopy } from '../../../shared/uiCopy';
import { dataCopy } from '../../../shared/copy/data';
import { Icon } from '../../../shared/icons';
import { categoryColor, ds } from './statsStyles';

const c = dataCopy.stats;

type Bar = {
  id: string;
  label: string;
  emoji: string;
  amount: number;
  pct: number;
};

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        style={({ pressed }) => [ds.disclosure, pressed && ds.pressed]}
      >
        <Text style={[ds.label, ds.flex]}>{title}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} />
      </Pressable>
      {open ? <View style={{ gap: space.sm, paddingTop: space.xs }}>{children}</View> : null}
    </View>
  );
}

export function CategorySpend({
  bars,
  selectedId,
  onSelect,
  showDistribution = true,
  children,
}: {
  bars: Bar[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  showDistribution?: boolean;
  children?: ReactNode;
}) {
  if (!bars.length) {
    return (
      <View style={ds.card}>
        <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.categories}</Text>
        <Text style={ds.body}>{uiCopy.stats.categoriesEmpty}</Text>
        {children}
      </View>
    );
  }
  const total = bars.reduce((sum, bar) => sum + bar.amount, 0) || 1;
  return (
    <View style={ds.card}>
      <View style={ds.between}>
        <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.categories}</Text>
        <Text style={ds.meta}>{c.categoryCount(bars.length)}</Text>
      </View>
      {showDistribution ? (
        <View style={styles.stack} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {bars.map((bar, index) => (
            <View
              key={bar.id}
              style={{
                flex: Math.max(bar.amount, 1),
                backgroundColor: categoryColor(bar.id, index),
                opacity: selectedId && selectedId !== bar.id ? 0.55 : 1,
              }}
            />
          ))}
        </View>
      ) : null}
      <View>
        {bars.map((bar, index) => {
          const selected = selectedId === bar.id;
          const pct = (bar.amount / total) * 100;
          const color = categoryColor(bar.id, index);
          return (
            <Pressable
              key={bar.id}
              onPress={() => onSelect(bar.id)}
              accessibilityRole="button"
              accessibilityLabel={uiCopy.stats.selectCategory(bar.label, formatCop(bar.amount), formatPercent(pct))}
              style={({ pressed }) => [styles.catRow, selected && ds.selected, pressed && ds.pressed]}
            >
              <View style={ds.emoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={ds.emojiText}>{bar.emoji}</Text>
              </View>
              <View style={[ds.flex, { gap: 6 }]}>
                <View style={[ds.between, { columnGap: space.sm, rowGap: 2 }]}>
                  <Text style={[ds.name, { flexGrow: 1, flexShrink: 1, flexBasis: 80 }]}>{bar.label}</Text>
                  <Text style={ds.amount}>{formatCop(bar.amount)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <View style={[ds.track, ds.flex]}>
                    <View style={[ds.fill, { width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: color }]} />
                  </View>
                  <Text style={[ds.meta, { minWidth: 58, textAlign: 'right' }]}>{formatPercent(pct)}</Text>
                </View>
              </View>
              <Icon name="chevron-right" size={16} />
            </Pressable>
          );
        })}
      </View>
      {children}
      <Disclosure title={c.categoriesHelp}>
        <Text style={ds.body}>{c.categoriesHelpBody}</Text>
      </Disclosure>
    </View>
  );
}

function shortMonth(key: string) {
  return formatMonth(key, 'short').split(' de ')[0].replace('.', '');
}

type MonthBar = {
  key: string;
  value: number;
  incomplete?: boolean;
};

function MonthLegend({ points }: { points: Array<{ incomplete: boolean }> }) {
  return (
    <View style={styles.legend}>
      {points.some((point) => !point.incomplete) ? (
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: colors.info }]} />
          <Text style={ds.meta}>{c.completeMonth}</Text>
        </View>
      ) : null}
      {points.some((point) => point.incomplete) ? (
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.barOpen]} />
          <Text style={ds.meta}>{c.legendOngoing}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function MonthBars({
  points,
  selectedKey,
  onSelect,
  accessibilityLabel,
}: {
  points: MonthBar[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  accessibilityLabel: (point: MonthBar) => string;
}) {
  const [width, setWidth] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const rawMax = Math.max(0, ...points.map((point) => point.value));
  const scale = rawMax > 0 && rawMax < 1000
    ? { top: rawMax, ticks: [0, rawMax] }
    : niceMoneyScale(rawMax);
  const max = scale.top;
  const compact = points.length === 1;
  const plotHeight = compact ? 64 : 144;
  const axisTop = 8;
  const axisLabels = scale.ticks.map(formatCopCompact);
  const axisWidth = Math.max(36, ...axisLabels.map((label) => Math.ceil(label.length * 6.5) + 4));
  const chartWidth = Math.max(0, width - axisWidth - space.xs);
  const column = chartWidth > 0 ? Math.max(52, chartWidth / Math.max(1, points.length)) : 52;
  const totalWidth = column * points.length;
  const multipleYears = new Set(points.map((point) => point.key.slice(0, 4))).size > 1;
  const selectedIndex = points.findIndex((point) => point.key === selectedKey);

  useEffect(() => {
    if (chartWidth <= 0) return;
    if (totalWidth <= chartWidth + 1) {
      scroll.current?.scrollTo({ x: 0, animated: false });
      return;
    }
    const index = selectedIndex >= 0 ? selectedIndex : points.length - 1;
    const x = Math.max(0, Math.min(totalWidth - chartWidth, index * column + column / 2 - chartWidth / 2));
    scroll.current?.scrollTo({ x, animated: false });
  }, [chartWidth, totalWidth, selectedIndex, column]);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%', gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: axisWidth, height: plotHeight + axisTop }}>
          {scale.ticks.map((tick, index) => (
            <Text
              key={index}
              style={[styles.axisLabel, { top: axisTop + plotHeight - (tick / max) * plotHeight - 8 }]}
            >
              {axisLabels[index]}
            </Text>
          ))}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={totalWidth > chartWidth + 1}>
            <View style={{ flexDirection: 'row', width: totalWidth }}>
              <View pointerEvents="none" style={[styles.grid, { height: plotHeight + axisTop }]}>
                {scale.ticks.map((tick, index) => (
                  <View
                    key={index}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: axisTop + plotHeight - (tick / max) * plotHeight,
                      height: 1,
                      backgroundColor: index === 0 ? colors.borderStrong : colors.border,
                    }}
                  />
                ))}
              </View>
              {points.map((point) => {
                const on = point.key === selectedKey;
                const height = point.value > 0 ? Math.max(4, (point.value / max) * plotHeight) : 0;
                return (
                  <Pressable
                    key={point.key}
                    onPress={() => onSelect(point.key)}
                    accessibilityRole="button"
                    accessibilityLabel={accessibilityLabel(point)}
                    accessibilityState={{ selected: on }}
                    aria-selected={on}
                    style={({ pressed }) => [styles.barCol, { width: column }, pressed && ds.pressed]}
                  >
                    <View style={[styles.barTrack, { height: plotHeight + axisTop }]}>
                      <View
                        style={[
                          styles.bar,
                          { height, width: Math.min(40, column * 0.58) },
                          on && styles.barOn,
                          point.incomplete && styles.barOpen,
                        ]}
                      />
                    </View>
                    <View style={[styles.barCaption, on && styles.barCaptionOn]}>
                      <Text style={[styles.barLabel, on && { color: colors.onPlan }]}>{shortMonth(point.key)}</Text>
                      {multipleYears ? (
                        <Text style={[styles.barYear, on && { color: colors.onPlan }]}>{point.key.slice(0, 4)}</Text>
                      ) : null}
                      {point.incomplete ? (
                        <Text style={[styles.barYear, on && { color: colors.onPlan }]}>{uiCopy.stats.trendOpen}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
      {totalWidth > chartWidth + 1 && chartWidth > 0 ? <Text style={ds.meta}>{c.moreMonths}</Text> : null}
      <MonthLegend points={points.map((point) => ({ incomplete: Boolean(point.incomplete) }))} />
    </View>
  );
}

export function TrendMonthly({
  series,
  selectedKey,
  onSelect,
  children,
}: {
  series: MonthSpendPoint[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  children?: ReactNode;
}) {
  if (!series.length) {
    return (
      <View style={ds.card}>
        <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.trend}</Text>
        <Text style={ds.body}>{uiCopy.stats.trendEmpty}</Text>
      </View>
    );
  }
  const selected = series.find((point) => point.key === selectedKey) || series[series.length - 1];
  return (
    <View style={ds.card}>
      <Text accessibilityRole="header" style={ds.title}>{uiCopy.stats.trend}</Text>
      <MonthBars
        points={series}
        selectedKey={selected.key}
        onSelect={onSelect}
        accessibilityLabel={(point) =>
          `Ver gasto de ${series.find((item) => item.key === point.key)?.label || shortMonth(point.key)} (${point.incomplete ? 'mes en curso, provisional' : 'mes completo'}), ${formatCop(point.value)}`
        }
      />
      <View style={ds.divider} accessibilityLiveRegion="polite">
        <View style={ds.between}>
          <View style={ds.flex}>
            <Text style={ds.name}>{formatMonth(selected.key).replace(/^./, (letter) => letter.toUpperCase())}</Text>
            <Text style={ds.meta}>
              {uiCopy.stats.trendPurchases(selected.purchases)}
              {` · ${selected.incomplete ? c.ongoing : c.completeMonth}`}
            </Text>
          </View>
          <Text style={[ds.amount, { fontSize: 20, lineHeight: 26 }]}>{formatCop(selected.value)}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

export function PriceHistoryChart({
  history,
  selected,
  onSelect,
  unit,
}: {
  history: Array<{ unitPrice: number; date?: string }>;
  selected: number | null;
  onSelect: (index: number) => void;
  unit?: string;
}) {
  const [width, setWidth] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const column = width > 0 ? Math.max(48, width / Math.max(1, history.length)) : 48;
  const totalWidth = column * history.length;
  const values = history.map((point) => point.unitPrice);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 0;
  const padding = max === min ? Math.max(max * 0.1, 1) : (max - min) * 0.25;
  const low = Math.max(0, min - padding);
  const high = max + padding;
  const recordedMonths = new Set(history.map((point) => monthKeyBogota(point.date)).filter(Boolean));
  const height = history.length <= 1 || recordedMonths.size === 1 ? 80 : 144;
  const active = selected ?? history.length - 1;
  const x = (index: number) => column * index + column / 2;
  const y = (value: number) => height - 12 - ((value - low) / (high - low || 1)) * (height - 28);
  const fits = totalWidth <= width + 1;

  const drag = useRef({ column, count: history.length, onSelect, fits });
  drag.current = { column, count: history.length, onSelect, fits };
  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        drag.current.fits && Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderMove: (event) => {
        const { column: w, count, onSelect: select } = drag.current;
        const index = Math.max(0, Math.min(count - 1, Math.floor(event.nativeEvent.locationX / w)));
        select(index);
      },
    }),
  ).current;

  useEffect(() => {
    if (width > 0 && !fits) scroll.current?.scrollToEnd({ animated: false });
  }, [width, fits, history.length]);

  if (!history.length) return null;
  const line = history.map((point, index) => `${x(index)},${y(point.unitPrice)}`).join(' ');
  const multipleYears = new Set(history.map((point) => monthKeyBogota(point.date)?.slice(0, 4))).size > 1;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%', gap: space.xs }}>
      {unit ? <Text style={ds.meta}>{c.priceAxis(formatUnit(unit))}</Text> : null}
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={!fits} scrollEnabled={!fits}>
        <View style={{ width: totalWidth }} {...responder.panHandlers}>
          <View pointerEvents="none" style={{ height }}>
            <Svg width={totalWidth} height={height}>
              {[12, height / 2, height - 12].map((lineY) => (
                <Line key={lineY} x1={0} x2={totalWidth} y1={lineY} y2={lineY} stroke={colors.border} strokeWidth={1} />
              ))}
              {history.length > 1 ? (
                <>
                  <Polygon
                    points={`${x(0)},${height - 12} ${line} ${x(history.length - 1)},${height - 12}`}
                    fill={colors.planSoft}
                  />
                  <Polyline points={line} fill="none" stroke={colors.plan} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
                </>
              ) : null}
              {history[active] ? (
                <Line
                  x1={x(active)}
                  x2={x(active)}
                  y1={y(history[active].unitPrice)}
                  y2={height - 12}
                  stroke={colors.plan}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              ) : null}
              {history.map((point, index) => (
                <Circle
                  key={index}
                  cx={x(index)}
                  cy={y(point.unitPrice)}
                  r={index === active ? 7 : 4.5}
                  fill={index === active ? colors.compare : colors.surface}
                  stroke={colors.plan}
                  strokeWidth={2.5}
                />
              ))}
            </Svg>
          </View>
          <View style={{ flexDirection: 'row', position: 'absolute', top: 0, left: 0, height }}>
            {history.map((point, index) => (
              <Pressable
                key={`chart-${index}`}
                onPress={() => onSelect(index)}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                aria-hidden
                focusable={false}
                tabIndex={-1}
                style={{ width: column, height }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {history.map((point, index) => {
              const on = index === active;
              const date = point.date ? formatDate(point.date, { day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', '\n') : '—';
              return (
                <Pressable
                  key={`label-${index}`}
                  onPress={() => onSelect(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${uiCopy.stats.exactPrice} ${formatCop(point.unitPrice)}${unit ? ` por ${formatUnit(unit)}` : ''}${point.date ? `, ${formatDate(point.date)}` : ''}`}
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  style={[styles.priceLabel, { width: column }, on && styles.barCaptionOn]}
                >
                  <Text style={[styles.barLabel, on && { color: colors.onPlan }]}>{date}</Text>
                  {multipleYears && point.date ? (
                    <Text style={[styles.barYear, on && { color: colors.onPlan }]}>{monthKeyBogota(point.date)?.slice(0, 4)}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <Text style={ds.meta}>
        {c.priceRange(formatCop(min), formatCop(max))}
      </Text>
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
  // Ajusta un número entero de columnas al ancho visible para no cortar etiquetas.
  const longest = Math.max(0, ...points.flatMap((point) => [point.valueLabel.length * 8.5, point.month.length * 6.8]));
  const minColumn = Math.max(104, Math.ceil(longest) + 14);
  const visibleColumns = width > 0 ? Math.max(1, Math.floor(width / minColumn)) : 1;
  const columnWidth = width > 0
    ? width / Math.min(Math.max(points.length, 1), visibleColumns)
    : minColumn;
  const totalWidth = columnWidth * points.length;
  const values = points.flatMap((point) => (point.value == null ? [] : [point.value]));
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const height = points.length === 1 ? 56 : 120;
  const x = (index: number) => columnWidth * index + columnWidth / 2;
  const y = (value: number) => height - 12 - ((value - min) / span) * (height - 28);
  const firstKey = points[0]?.key;

  useEffect(() => {
    if (width > 0) scroll.current?.scrollToEnd({ animated: false });
  }, [width, firstKey, points.length]);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%' }}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={totalWidth > width + 1} contentContainerStyle={{ minWidth: '100%' }}>
        <View style={{ width: totalWidth }}>
          <View style={{ height }}>
            <Svg width={totalWidth} height={height} pointerEvents="none">
              <Line x1={0} x2={totalWidth} y1={y(0)} y2={y(0)} stroke={colors.borderStrong} strokeWidth={1} strokeDasharray="3 3" />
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
                    stroke={colors.plan}
                    strokeWidth={3}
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
                    r={point.key === selectedKey ? 7 : 4.5}
                    fill={point.ongoing ? colors.surface : point.key === selectedKey ? colors.compare : colors.plan}
                    stroke={colors.plan}
                    strokeWidth={point.key === selectedKey ? 3 : 2}
                    strokeDasharray={point.ongoing ? '3 2' : undefined}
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
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                aria-hidden
                focusable={false}
                tabIndex={-1}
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
                    styles.inflationPoint,
                    { width: columnWidth },
                    point.ongoing && styles.inflationOngoing,
                    on && styles.inflationSelected,
                    pressed && ds.pressed,
                  ]}
                >
                  <Text style={styles.inflationValue}>{point.valueLabel}</Text>
                  <Text style={styles.centerMeta}>{point.month}</Text>
                  <Text style={styles.centerMeta}>{point.year}</Text>
                  {point.ongoing ? <Text style={styles.centerMeta}>{uiCopy.inflation.ongoing}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <View style={[styles.legend, { marginTop: space.sm }]}>
        {points.some((point) => !point.ongoing) ? (
          <View style={styles.legendItem}>
            <Svg width={24} height={12}>
              <Line x1={0} x2={24} y1={6} y2={6} stroke={colors.plan} strokeWidth={2} />
              <Circle cx={12} cy={6} r={4} fill={colors.plan} />
            </Svg>
            <Text style={ds.meta}>{c.completeMonth}</Text>
          </View>
        ) : null}
        {points.some((point) => point.ongoing) ? (
          <View style={styles.legendItem}>
            <Svg width={24} height={12}>
              <Line x1={0} x2={24} y1={6} y2={6} stroke={colors.plan} strokeWidth={2} strokeDasharray="3 3" />
              <Circle cx={12} cy={6} r={4} fill={colors.surface} stroke={colors.plan} strokeWidth={2} />
            </Svg>
            <Text style={ds.meta}>{c.legendOngoing}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flexDirection: 'row', height: 16, borderRadius: radius.pill, overflow: 'hidden', gap: 2 },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 64,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
  },
  grid: { position: 'absolute', top: 0, left: 0, right: 0 },
  axisLabel: { position: 'absolute', right: 0, left: 0, fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, color: colors.secondary, textAlign: 'right', fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  legendSwatch: { width: 14, height: 14, borderRadius: 3 },
  barCol: { alignItems: 'center', gap: space.xs, minHeight: 44 },
  barTrack: { height: 136, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: {
    backgroundColor: colors.info,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  barOn: { backgroundColor: colors.plan },
  barOpen: { backgroundColor: colors.planSoft, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.plan },
  barCaption: { minHeight: 44, width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: space.xs, borderRadius: radius.sm },
  barCaptionOn: { backgroundColor: colors.plan },
  barLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.text, textAlign: 'center' },
  barYear: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15, color: colors.secondary, textAlign: 'center' },
  priceLabel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: space.xs, paddingHorizontal: 2, borderRadius: radius.sm },
  inflationPoint: {
    minHeight: 44,
    alignItems: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    gap: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  inflationOngoing: { borderStyle: 'dashed', borderColor: colors.plan },
  inflationSelected: { backgroundColor: colors.planSoft, borderColor: colors.plan },
  inflationValue: { width: '100%', fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  centerMeta: { width: '100%', fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.secondary, textAlign: 'center' },
});
