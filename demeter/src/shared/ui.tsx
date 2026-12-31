import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { chartPalette, colors, tokens, field, fonts, layout, motion, radius, shadow, softCard, space, tones, type, typography, type Tone } from './theme';
import { uiCopy } from './uiCopy';
import { Illustration, type IllustrationName } from './assets';
import { FeedbackIcon } from './feedback';
import type { FeedbackName } from './feedbackSize';
import { Icon, type IconName } from './icons';
import { ProductIcon } from './ProductIcon';
import { useReducedMotion } from './modalMotion';
import { formatCop, formatCopDecimal, formatPercent } from './format';
import { budgetStatus, budgetUsage } from '../domain/money';
import { SHOP_PROFILES, type ShopProfileId } from '../domain/shopProfiles';

export function SoftCard({
  children,
  style,
  tone = 'default',
  padded = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  padded?: boolean;
}) {
  return (
    <View
      style={[
        styles.soft,
        tone !== 'default' && { backgroundColor: tones[tone].background },
        (tone === 'brand' || tone === 'plan') && { borderColor: tones[tone].background, borderRadius: radius.hero },
        tone === 'expiry' && { borderLeftWidth: 4, borderLeftColor: colors.expiryAccent },
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export const Surface = SoftCard;

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  accessibilityLabel,
  style,
  wrap = false,
  icon,
  loading = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'secondary' | 'plan' | 'compare';
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
  icon?: IconName;
  loading?: boolean;
}) {
  const reduced = useReducedMotion();
  const off = !!disabled || loading;
  const main = variant === 'primary' || variant === 'plan' || variant === 'compare';
  const foreground = off
    ? colors.disabledText
    : variant === 'plan' ? colors.onPlan
    : variant === 'compare' ? colors.onPlan
    : variant === 'danger' ? colors.errorText
    : variant === 'ghost' || variant === 'secondary' ? colors.primaryDark
    : colors.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: off, busy: loading }}
      aria-disabled={off}
      style={({ pressed }) => [
        styles.btn,
        main && styles.btnMain,
        variant === 'primary' && styles.btnPrimary,
        variant === 'plan' && styles.btnPlan,
        variant === 'compare' && styles.btnCompare,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        off && styles.btnOff,
        pressed && !off && {
          opacity: 0.92,
          transform: reduced ? [] : [{ scale: motion.pressScale }],
        },
        style,
        main && styles.btnMain,
      ]}
    >
      {loading ? <ActivityIndicator color={foreground} /> : icon ? <Icon name={icon} size={20} color={foreground} /> : null}
      <Text
        style={[
          styles.btnTxt,
          { color: foreground },
          variant === 'ghost' && styles.btnGhostTxt,
          wrap && { textAlign: 'center' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  onPress,
  accessibilityLabel,
  selected,
  children,
  icon,
  disabled = false,
  style,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  selected?: boolean;
  children?: ReactNode;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected, disabled }}
      style={({ pressed }) => [
        styles.iconBtn,
        selected && styles.iconBtnOn,
        disabled && styles.btnOff,
        pressed && !disabled && (reduced ? { opacity: 0.8 } : { transform: [{ scale: motion.pressScale }] }),
        style,
      ]}
    >
      {children ?? (icon ? <Icon name={icon} size={22} color={disabled ? colors.disabledText : selected ? colors.primary : colors.secondary} /> : null)}
    </Pressable>
  );
}

export function Input({
  inputRef,
  ...props
}: TextInputProps & { inputRef?: { current: TextInput | null } }) {
  return (
    <TextInput
      ref={inputRef as never}
      placeholderTextColor={colors.muted}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  illustration,
  feedback,
}: {
  icon?: string;
  title: string;
  text: string;
  action?: ReactNode;
  illustration?: IllustrationName;
  feedback?: FeedbackName;
}) {
  return (
    <SoftCard style={styles.empty}>
      {illustration ? (
        <Illustration name={illustration} size={112} style={{ marginBottom: space.md }} />
      ) : feedback ? (
        <View style={{ marginBottom: space.sm }}>
          <FeedbackIcon name={feedback} size="empty" />
        </View>
      ) : icon ? (
        <Text style={styles.emptyIcon} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{icon}</Text>
      ) : null}
      <Text style={styles.emptyTitle} accessibilityRole="header">{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      {action}
    </SoftCard>
  );
}

export function BentoGrid({ children }: { children: ReactNode }) {
  return <View style={styles.bento}>{children}</View>;
}

export function SummaryCard({
  label,
  amount,
}: {
  label: string;
  amount: string;
}) {
  return (
    <View style={styles.summary} accessibilityRole="summary">
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {amount}
      </Text>
    </View>
  );
}

export function BudgetCard({
  label,
  amount,
  usedLabel,
  pct,
  over,
  onPress,
  editing,
}: {
  label: string;
  amount: ReactNode;
  usedLabel: string;
  pct: number;
  over: boolean;
  onPress: () => void;
  editing?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={uiCopy.editBudget}
      style={styles.sideCard}
    >
      <Text style={styles.sideLabel}>{label}</Text>
      {typeof amount === 'string' ? (
        <Text style={styles.sideValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
          {amount}
        </Text>
      ) : (
        amount
      )}
      <ProgressBar value={pct} tone={budgetTone(over ? 101 : pct)} accessibilityLabel={label} style={{ marginTop: space.sm }} />
      <Text style={styles.sideMeta} numberOfLines={1}>
        {editing ? ' ' : usedLabel}
      </Text>
    </Pressable>
  );
}

export function ProductCountCard({
  label,
  count,
  hint,
}: {
  label: string;
  count: number;
  hint: string;
}) {
  return (
    <View style={styles.sideCard}>
      <Text style={styles.sideLabel}>{label}</Text>
      <Text style={styles.sideValue}>{count}</Text>
      <Text style={styles.sideMeta}>{hint}</Text>
    </View>
  );
}

export function BudgetIndicator({
  text,
  tone,
}: {
  text: string;
  tone: 'ok' | 'low' | 'over' | 'none';
}) {
  return (
    <View
      style={[
        styles.indicator,
        tone === 'over' && styles.indicatorOver,
        tone === 'low' && styles.indicatorLow,
        tone === 'none' && styles.indicatorNone,
      ]}
      accessibilityRole="text"
    >
      <Text
        style={[
          styles.indicatorTxt,
          tone === 'over' && styles.indicatorOverTxt,
          tone === 'low' && styles.indicatorLowTxt,
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

export function ProductList({ children }: { children: ReactNode }) {
  return <View style={styles.productList}>{children}</View>;
}

export function ProductRow({
  name,
  meta,
  amount,
  missing,
  edge = 'middle',
  onPress,
  trailing,
  category,
  photo,
}: {
  icon: string;
  category?: string | null;
  photo?: string | null;
  name: string;
  meta: string;
  amount: string;
  missing?: boolean;
  edge?: 'only' | 'first' | 'middle' | 'last';
  onPress?: () => void;
  trailing?: ReactNode;
}) {
  const radiusStyle =
    edge === 'only'
      ? styles.rowOnly
      : edge === 'first'
        ? styles.rowFirst
        : edge === 'last'
          ? styles.rowLast
          : null;
  const content = (
    <>
      <View style={styles.rowIcon} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ProductIcon name={name} category={category} photo={photo} size={photo ? 40 : 28} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.rowMeta}>{meta}</Text>
      </View>
      <Text style={[styles.rowAmt, missing && styles.rowAmtMissing]}>{amount}</Text>
    </>
  );
  return (
    <View style={[styles.row, radiusStyle, edge !== 'last' && edge !== 'only' && styles.rowLine]}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={[name, meta, amount].filter(Boolean).join(', ')}
          style={({ pressed }) => [styles.rowPress, pressed && { opacity: 0.8 }]}
        >
          {content}
        </Pressable>
      ) : content}
      {trailing}
    </View>
  );
}

export function ProfileSelector({
  value,
  onChange,
}: {
  value: ShopProfileId;
  onChange: (id: ShopProfileId) => void;
}) {
  return (
    <View style={styles.profiles} accessibilityRole="radiogroup">
      {SHOP_PROFILES.map((p) => {
        const on = value === p.id;
        return (
          <Pressable
            key={p.id}
            onPress={() => onChange(p.id)}
            style={({ pressed }) => [styles.profile, on && styles.profileOn, pressed && { opacity: 0.88 }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
            accessibilityLabel={p.label}
          >
            <Text style={[styles.profileTxt, on && styles.profileTxtOn]} numberOfLines={1}>
              {p.chip}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ExpandableSection({
  title,
  subtitle,
  children,
  defaultOpen = false,
  style,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  defaultOpen?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={[styles.expand, style]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={title}
        style={styles.expandHead}
      >
        <View style={styles.expandCopy}>
          <Text style={styles.expandTitle}>{title}</Text>
          {!!subtitle && (
            <Text style={styles.expandSub} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} />
      </Pressable>
      {open ? <View style={styles.expandBody}>{children}</View> : null}
    </View>
  );
}

export function Money({
  value,
  size = 'amount',
  tone = 'default',
  unit,
  decimal = false,
  style,
}: {
  value: number | null | undefined;
  size?: 'hero' | 'amount' | 'body';
  tone?: Tone;
  unit?: string;
  decimal?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const text = value == null || !Number.isFinite(value)
    ? '—'
    : decimal ? formatCopDecimal(value) : formatCop(value);
  return (
    <Text
      style={[
        size === 'hero' ? typography.heroAmount : size === 'amount' ? typography.amount : styles.moneyBody,
        { color: tone === 'expiry' ? colors.text : tones[tone].foreground },
        style,
      ]}
    >
      {text}{unit ? ` / ${unit}` : ''}
    </Text>
  );
}

export function ProgressBar({
  value,
  tone = 'brand',
  accessibilityLabel = uiCopy.common.progress,
  style,
}: {
  /** Porcentaje de 0 a 100. La barra se limita visualmente; el texto puede mostrar el exceso. */
  value: number;
  tone?: 'brand' | 'plan' | 'compare' | 'danger' | 'hero' | 'budgetAvailable' | 'budgetNear' | 'budgetOver';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const pct = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const fill = {
    brand: colors.primary,
    plan: colors.plan,
    compare: colors.compare,
    danger: colors.danger,
    hero: colors.heroProgress,
    budgetAvailable: tokens.color.budget.available.background,
    budgetNear: tokens.color.budget.near.background,
    budgetOver: tokens.color.budget.over.background,
  }[tone];
  const isBudget = tone.startsWith('budget');
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: pct, text: formatPercent(pct) }}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      style={[styles.barTrack, tone === 'hero' && { backgroundColor: colors.heroTrack }, isBudget && styles.budgetTrack, style]}
    >
      <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: fill }]} />
    </View>
  );
}

function budgetTone(usedPct: number) {
  const status = budgetStatus(usedPct);
  return status === 'over' ? 'budgetOver' : status === 'near' ? 'budgetNear' : 'budgetAvailable';
}

/** Barra y mensaje compartidos para presupuestos de compra y mensuales. */
export function BudgetProgress({
  spent,
  budget,
  accessibilityLabel = uiCopy.budgetLabel,
}: {
  spent: number;
  budget: number;
  accessibilityLabel?: string;
}) {
  const usage = budgetUsage(spent, budget);
  const status = budgetStatus(usage.usedPct);
  const visual = tokens.color.budget[status];
  const amount = usage.over
    ? uiCopy.budgetOver(formatCop(usage.excess))
    : uiCopy.common.available(formatCop(usage.remaining));
  return (
    <View style={{ gap: space.sm }}>
      <ProgressBar value={usage.usedPct} tone={budgetTone(usage.usedPct)} accessibilityLabel={accessibilityLabel} />
      <View style={[styles.budgetBadge, { backgroundColor: visual.background }]} accessibilityLiveRegion="polite">
        <Icon name={status === 'available' ? 'check' : 'alert'} size={16} color={visual.foreground} />
        <Text style={[typography.label, { color: visual.foreground, flexShrink: 1, fontVariant: ['tabular-nums'] }]}>
          {uiCopy.budgetStatus[status]} · {amount}
        </Text>
      </View>
    </View>
  );
}

export function BudgetSummary({
  spent,
  budget,
  label = uiCopy.totalLabel,
  illustration,
  onPress,
  children,
  style,
}: {
  spent: number;
  budget?: number | null;
  label?: string;
  illustration?: IllustrationName;
  onPress?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const hasBudget = budget != null && Number.isFinite(budget) && budget > 0;
  const usage = budgetUsage(spent, hasBudget ? budget! : 0);
  const content = (
    <>
      <View style={styles.budgetMain}>
        <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
          <Text style={[typography.label, { color: colors.onPrimary }]}>{label}</Text>
          <Money value={spent} size="hero" tone="brand" />
          <Text style={[typography.body, { color: colors.onPrimaryMuted }]}>
            {hasBudget ? uiCopy.common.budget(formatCop(budget)) : uiCopy.common.noBudget}
          </Text>
          {hasBudget ? (
            <Text style={[typography.caption, { color: colors.onPrimaryMuted, fontVariant: ['tabular-nums'] }]}>
              {formatPercent(usage.usedPct)}
            </Text>
          ) : null}
        </View>
        {illustration ? <Illustration name={illustration} size={88} /> : null}
      </View>
      {hasBudget ? (
        <BudgetProgress spent={spent} budget={budget!} />
      ) : null}
      {children}
    </>
  );
  return (
    <Surface tone="brand" style={[styles.budget, style]}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityHint={uiCopy.editBudget}
          style={({ pressed }) => [{ gap: space.md }, pressed && { opacity: 0.9 }]}
        >
          {content}
        </Pressable>
      ) : content}
    </Surface>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  onAction,
  style,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.section, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={typography.section} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={[typography.caption, { marginTop: space.xs }]}>{subtitle}</Text> : null}
      </View>
      {action && onAction ? <Button label={action} onPress={onAction} variant="ghost" wrap /> : null}
    </View>
  );
}

/** Compara dos precios ya normalizados a la misma unidad. */
export function PriceChange({
  current,
  previous,
  unit,
  showDifference = true,
  style,
}: {
  current: number | null | undefined;
  previous: number | null | undefined;
  unit?: string;
  showDifference?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const comparable =
    current != null && previous != null &&
    Number.isFinite(current) && Number.isFinite(previous) &&
    current >= 0 && previous > 0;
  if (!comparable) {
    return (
      <View style={[styles.priceChange, style]}>
        <Text style={typography.caption}>{uiCopy.common.priceUnavailable}</Text>
      </View>
    );
  }
  const diff = current! - previous!;
  const pct = (diff / previous!) * 100;
  const color = diff > 0 ? colors.priceUp : diff < 0 ? colors.priceDown : colors.secondary;
  const label = diff > 0 ? uiCopy.common.priceUp : diff < 0 ? uiCopy.common.priceDown : uiCopy.common.priceSame;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  const difference = `${sign}${formatCopDecimal(Math.abs(diff))}${unit ? ` / ${unit}` : ''}`;
  const percentage = `${sign}${formatPercent(Math.abs(pct))}`;
  return (
    <View
      accessible
      accessibilityLabel={diff === 0 ? label : `${label} ${percentage}, ${difference}`}
      style={[styles.priceChange, style]}
    >
      <Text style={[typography.label, { color, fontVariant: ['tabular-nums'] }]}>
        {diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : '= '}{label}{diff !== 0 ? ` ${percentage}` : ''}
      </Text>
      {showDifference && diff !== 0 ? (
        <Text style={[typography.caption, { color, fontVariant: ['tabular-nums'] }]}>{difference}</Text>
      ) : null}
    </View>
  );
}

export type ChartDatum = {
  id: string;
  label: string;
  value: number;
  color?: string;
  detail?: string;
};

/** Gráfico de barras horizontales con valores exactos y selección opcional. */
export function Chart({
  data,
  title,
  formatValue = formatCop,
  onSelect,
  selectedId,
  style,
}: {
  data: readonly ChartDatum[];
  title: string;
  formatValue?: (value: number) => string;
  onSelect?: (datum: ChartDatum) => void;
  selectedId?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const max = Math.max(0, ...data.map((d) => Number.isFinite(d.value) ? Math.abs(d.value) : 0));
  return (
    <View style={[{ gap: space.sm }, style]} accessibilityLabel={title}>
      <Text style={typography.section} accessibilityRole="header">{title}</Text>
      {data.length === 0 ? <Text style={typography.body}>{uiCopy.common.noChartData}</Text> : null}
      {data.map((d, index) => {
        const value = Number.isFinite(d.value) ? Math.abs(d.value) : 0;
        const width = max > 0 ? (value / max) * 100 : 0;
        const selected = selectedId === d.id;
        const content = (
          <>
            <View style={styles.chartLabels}>
              <Text style={[typography.label, { flex: 1, minWidth: 0, color: colors.text }]}>
                {selected ? '✓ ' : ''}{d.label}
              </Text>
              <Text style={[typography.label, { color: colors.text, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' }]}>
                {Number.isFinite(d.value) ? formatValue(d.value) : '—'}
              </Text>
            </View>
            <View style={styles.barTrack} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.barFill, { width: `${width}%`, backgroundColor: d.color || chartPalette[index % chartPalette.length] }]} />
            </View>
            {d.detail ? <Text style={typography.caption}>{d.detail}</Text> : null}
          </>
        );
        return onSelect ? (
          <Pressable
            key={d.id}
            onPress={() => onSelect(d)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            aria-selected={selected}
            accessibilityLabel={[d.label, Number.isFinite(d.value) ? formatValue(d.value) : '—', d.detail].filter(Boolean).join(', ')}
            style={({ pressed }) => [styles.chartRow, selected && styles.chartSelected, pressed && { opacity: 0.8 }]}
          >
            {content}
          </Pressable>
        ) : (
          <View key={d.id} style={styles.chartRow}>{content}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  soft: { ...softCard() },
  padded: { padding: space.lg, gap: space.md },
  btn: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  btnMain: { minHeight: layout.primaryButtonHeight, borderRadius: radius.pill },
  btnPrimary: { backgroundColor: colors.primary, ...shadow.primaryButton },
  btnPlan: { backgroundColor: colors.plan, ...shadow.planButton },
  btnCompare: { backgroundColor: colors.plan, ...shadow.planButton },
  btnSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  btnGhost: { backgroundColor: colors.transparent, paddingHorizontal: space.sm },
  btnDanger: { backgroundColor: colors.errorBg },
  btnOff: { backgroundColor: colors.disabledSurface, borderColor: colors.disabledSurface, ...shadow.none },
  btnTxt: {
    color: colors.onPrimary,
    fontFamily: fonts.bold,
    fontSize: typography.body.fontSize,
    flexShrink: 1,
    textAlign: 'center',
  },
  btnGhostTxt: { fontFamily: fonts.semibold },
  iconBtn: {
    flexShrink: 0,
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconBtnOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  input: {
    ...field(),
    minHeight: layout.minTouchTarget,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    // Safari amplía la página al enfocar campos con texto menor de 16 px.
    fontSize: Platform.OS === 'web' ? 16 : typography.body.fontSize,
    minWidth: 0,
    color: colors.text,
    fontFamily: fonts.medium,
  },
  empty: {
    alignItems: 'center',
    padding: space.xxl,
    marginHorizontal: space.lg,
  },
  emptyIcon: { fontSize: 32, marginBottom: space.sm },
  emptyTitle: { ...typography.section, textAlign: 'center' },
  emptyText: {
    ...typography.body,
    color: colors.muted,
    textAlign: 'center',
    marginTop: space.xs,
    marginBottom: space.lg,
  },
  bento: { paddingHorizontal: layout.pageInset, gap: space.sm, marginBottom: space.sm },
  summary: {
    backgroundColor: colors.primary,
    borderRadius: radius.hero,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    minHeight: 76,
    justifyContent: 'center',
  },
  summaryLabel: {
    color: colors.onPrimaryMuted,
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  summaryAmount: {
    ...typography.heroAmount,
    color: colors.onPrimary,
    letterSpacing: -1,
    marginTop: 2,
  },
  sideCard: {
    flex: 1,
    minWidth: 0,
    ...shadow.card,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    minHeight: 88,
  },
  sideLabel: {
    color: colors.muted,
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  sideValue: {
    fontVariant: ['tabular-nums'],
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 16,
    marginTop: 4,
  },
  sideMeta: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 4,
  },
  barTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  budgetTrack: { height: 12, backgroundColor: tokens.color.budget.track, borderWidth: 1, borderColor: tokens.color.budget.border },
  budgetBadge: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: tokens.color.budget.track },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary },
  indicator: {
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  indicatorOver: { backgroundColor: tokens.color.budget.over.background },
  indicatorLow: { backgroundColor: tokens.color.budget.near.background },
  indicatorNone: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  indicatorTxt: {
    color: colors.primaryDark,
    fontFamily: fonts.semibold,
    fontSize: 13,
    textAlign: 'center',
  },
  indicatorOverTxt: { color: tokens.color.budget.over.foreground },
  indicatorLowTxt: { color: tokens.color.budget.near.foreground },
  productList: {
    ...shadow.card,
    marginHorizontal: space.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
    width: '100%',
    minHeight: 64,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
  },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowOnly: { borderRadius: radius.xl, borderTopWidth: 1, borderBottomWidth: 1 },
  rowFirst: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
  },
  rowLast: {
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    borderBottomWidth: 1,
  },
  rowPress: { flex: 1, minWidth: 0, minHeight: layout.minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 15,
  },
  rowMeta: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 2,
  },
  rowAmt: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body.fontSize,
    fontVariant: ['tabular-nums'],
    maxWidth: '40%',
    textAlign: 'right',
  },
  rowAmtMissing: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 12 },
  profiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  profile: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  profileTxt: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.muted,
  },
  profileTxtOn: { color: colors.primaryDark },
  expand: {
    ...shadow.card,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    marginBottom: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  expandHead: {
    minHeight: 52,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expandCopy: { flex: 1, minWidth: 0 },
  expandTitle: {
    color: colors.text,
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  expandSub: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 2,
  },
  expandBody: { paddingHorizontal: space.md, paddingBottom: space.md },
  moneyBody: { ...typography.body, fontFamily: fonts.bold, fontWeight: '700', fontVariant: ['tabular-nums'] },
  budget: { padding: space.xl, gap: space.lg },
  budgetMain: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, flexWrap: 'wrap' },
  priceChange: { alignItems: 'flex-start', gap: 2 },
  chartRow: { minHeight: layout.minTouchTarget, justifyContent: 'center', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.sm },
  chartSelected: { backgroundColor: colors.primarySoft },
  chartLabels: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.sm, flexWrap: 'wrap' },
});
