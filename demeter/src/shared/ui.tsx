import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors, field, radius, softCard, space, type } from './theme';
import { uiCopy } from './uiCopy';
import { SHOP_PROFILES, type ShopProfileId } from '../domain/shopProfiles';

export function SoftCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.soft, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  accessibilityLabel,
  style,
  wrap = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.btn,
        variant === 'primary' && styles.btnPrimary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        disabled && styles.btnOff,
        pressed && !disabled && { opacity: 0.92 },
        style,
      ]}
    >
      <Text
        style={[
          styles.btnTxt,
          variant === 'ghost' && styles.btnGhostTxt,
          variant === 'danger' && styles.btnDangerTxt,
          wrap && { textAlign: 'center' },
        ]}
        numberOfLines={wrap ? undefined : 1}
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
}: {
  onPress: () => void;
  accessibilityLabel: string;
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.iconBtn,
        selected && styles.iconBtnOn,
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      {children}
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
}: {
  icon: string;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <SoftCard style={styles.empty}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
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
  const width = `${Math.min(100, Math.max(0, pct))}%` as const;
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
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width }, over && styles.barOver]} />
      </View>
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
  icon,
  name,
  meta,
  amount,
  missing,
  edge = 'middle',
}: {
  icon: string;
  name: string;
  meta: string;
  amount: string;
  missing?: boolean;
  edge?: 'only' | 'first' | 'middle' | 'last';
}) {
  const radiusStyle =
    edge === 'only'
      ? styles.rowOnly
      : edge === 'first'
        ? styles.rowFirst
        : edge === 'last'
          ? styles.rowLast
          : null;
  return (
    <View style={[styles.row, radiusStyle, edge !== 'last' && edge !== 'only' && styles.rowLine]}>
      <View style={styles.rowIcon}>
        <Text style={styles.rowEmoji}>{icon}</Text>
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={2}>
          {meta}
        </Text>
      </View>
      <Text style={[styles.rowAmt, missing && styles.rowAmtMissing]} numberOfLines={1}>
        {amount}
      </Text>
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
            accessibilityState={{ selected: on }}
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
        <Text style={styles.expandChev}>{open ? '⌃' : '⌄'}</Text>
      </Pressable>
      {open ? <View style={styles.expandBody}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  soft: { ...softCard() },
  btn: {
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  btnPrimary: { backgroundColor: colors.primary },
  btnGhost: { backgroundColor: 'transparent', paddingHorizontal: 8 },
  btnDanger: { backgroundColor: colors.errorBg },
  btnOff: { opacity: 0.4 },
  btnTxt: {
    color: colors.onPrimary,
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  btnGhostTxt: { color: colors.primaryDark, fontFamily: 'Inter_600SemiBold' },
  btnDangerTxt: { color: colors.errorText },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    fontFamily: 'Inter_400Regular',
  },
  empty: {
    alignItems: 'center',
    padding: space.xl,
    marginHorizontal: space.lg,
  },
  emptyIcon: { fontSize: 32, marginBottom: 8 },
  emptyTitle: { ...type.title, fontSize: 18, textAlign: 'center' },
  emptyText: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  bento: { paddingHorizontal: space.lg, gap: 8, marginBottom: 8 },
  summary: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingVertical: 12,
    minHeight: 76,
    justifyContent: 'center',
  },
  summaryLabel: {
    color: colors.onPrimaryMuted,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  summaryAmount: {
    color: colors.onPrimary,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 30,
    letterSpacing: -1,
    marginTop: 2,
  },
  sideCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    minHeight: 88,
  },
  sideLabel: {
    color: colors.muted,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  sideValue: {
    color: colors.text,
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    marginTop: 4,
  },
  sideMeta: {
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 4,
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.track,
    marginTop: 10,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: colors.brandSecondary },
  barOver: { backgroundColor: colors.errorText },
  indicator: {
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  indicatorOver: { backgroundColor: colors.errorBg },
  indicatorLow: { backgroundColor: colors.errorBg },
  indicatorNone: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  indicatorTxt: {
    color: colors.primaryDark,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'center',
  },
  indicatorOverTxt: { color: colors.errorText },
  indicatorLowTxt: { color: colors.errorText },
  productList: {
    marginHorizontal: space.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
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
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowEmoji: { fontSize: 18 },
  rowBody: { flex: 1, minWidth: 0 },
  rowName: {
    color: colors.text,
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  rowMeta: {
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 2,
  },
  rowAmt: {
    color: colors.primaryDark,
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    maxWidth: 108,
  },
  rowAmtMissing: { color: colors.muted, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  profiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  profile: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 36,
    justifyContent: 'center',
  },
  profileOn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  profileTxt: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: colors.muted,
  },
  profileTxtOn: { color: colors.primaryDark },
  expand: {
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
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  expandSub: {
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 2,
  },
  expandChev: { color: colors.muted, fontSize: 18 },
  expandBody: { paddingHorizontal: space.md, paddingBottom: space.md },
});
