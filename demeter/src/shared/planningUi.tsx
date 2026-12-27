import { useEffect, useId, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  type TextInputProps,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal } from './modalMotion';
import { Button, IconButton, Input, ProgressBar } from './ui';
import { colors, fonts, layout, radius, shadow, space, type, typography } from './theme';
import { Icon } from './icons';
import { Illustration, type IllustrationName } from './assets';
import { uiCopy } from './uiCopy';

export function FeaturePage({
  visible,
  title,
  onClose,
  onBack,
  wide = false,
  scrollKey,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onBack?: () => void;
  wide?: boolean;
  scrollKey?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey !== undefined) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <MotionModal visible={visible} kind="page" onRequestClose={onBack || onClose}>
      <KeyboardAvoidingView
        style={s.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        accessibilityViewIsModal
      >
        <View style={[s.inner, wide && { maxWidth: layout.wideMaxWidth }, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
          <View style={s.header}>
            <Text style={s.title} accessibilityRole="header">{title}</Text>
            <IconButton onPress={onClose} accessibilityLabel={uiCopy.planning.close} icon="close" />
          </View>
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            contentContainerStyle={s.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={s.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </MotionModal>
  );
}

export function StepProgress({ step, total, tone = 'plan' }: { step: number; total: number; tone?: 'plan' | 'brand' }) {
  const label = uiCopy.planning.step(step + 1, total);
  return (
    <View style={{ gap: space.sm }}>
      <Text style={[planningStyles.label, { color: tone === 'plan' ? colors.plan : colors.primary }]}>{label}</Text>
      <ProgressBar value={total > 0 ? ((step + 1) / total) * 100 : 0} tone={tone} accessibilityLabel={label} />
    </View>
  );
}

/** Contenido de un paso; se puede colocar dentro de FeaturePage para conservar su modal y safe areas. */
export function Stepper({
  step,
  total,
  title,
  description,
  illustration,
  children,
  onBack,
  onNext,
  nextLabel = uiCopy.common.next,
  nextDisabled = false,
  loading = false,
  footer,
}: {
  /** Índice desde cero, igual que StepProgress. */
  step: number;
  total: number;
  title: string;
  description?: string;
  illustration?: IllustrationName;
  children: ReactNode;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  loading?: boolean;
  footer?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const small = width < 360;
  return (
    <View style={s.stepper}>
      <View style={planningStyles.between}>
        {onBack ? <Button label={uiCopy.common.back} variant="ghost" icon="chevron-left" onPress={onBack} /> : <View />}
        <Text style={[typography.label, { color: colors.plan }]}>{uiCopy.planning.step(step + 1, total)}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space.xs }} accessible accessibilityRole="progressbar"
        accessibilityLabel={uiCopy.planning.step(step + 1, total)}
        accessibilityValue={{ min: 1, max: total, now: step + 1 }}>
        {Array.from({ length: Math.max(0, total) }, (_, i) => (
          <View key={i} style={[s.segment, { backgroundColor: i <= step ? colors.plan : colors.track }]} />
        ))}
      </View>
      {small && illustration ? (
        <View style={{ gap: space.sm }}>
          <Text style={[typography.title, { fontSize: 24, lineHeight: 30 }]} accessibilityRole="header">{title}</Text>
          <View style={s.stepHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {description ? <Text style={[typography.body, { color: colors.secondary }]}>{description}</Text> : null}
            </View>
            <Illustration name={illustration} size={64} />
          </View>
        </View>
      ) : (
        <View style={s.stepHeader}>
          <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
            <Text style={typography.title} accessibilityRole="header">{title}</Text>
            {description ? <Text style={[typography.body, { color: colors.secondary }]}>{description}</Text> : null}
          </View>
          {illustration ? <Illustration name={illustration} size={72} /> : null}
        </View>
      )}
      <View style={s.stepOptions}>{children}</View>
      {footer ?? (onNext ? (
        <View style={{ marginTop: space.sm }}>
          <Button label={nextLabel} variant="plan" icon="arrow-right" onPress={onNext} disabled={nextDisabled} loading={loading} wrap />
        </View>
      ) : null)}
    </View>
  );
}

export function Choice({
  label,
  selected,
  onPress,
  icon,
  description,
  multiple = false,
  compact = false,
  disabled = false,
  accessibilityLabel,
  variant = 'default',
  tone,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: string;
  description?: string;
  multiple?: boolean;
  compact?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** row: fila abierta para steppers y onboarding. */
  variant?: 'default' | 'row';
  tone?: 'brand' | 'plan' | 'expiry';
}) {
  const row = variant === 'row';
  const accent = tone ?? (row ? 'plan' : 'brand');
  const accentColor = accent === 'plan' ? colors.plan : accent === 'expiry' ? colors.expiry : colors.primary;
  const accentText = accent === 'plan' ? colors.planDark : accent === 'expiry' ? colors.expiry : colors.primaryDark;
  const accentBg = accent === 'plan' ? colors.planSoft : accent === 'expiry' ? colors.surface : colors.primarySoft;
  return (
    <Pressable
      onPress={onPress}
      onKeyDown={(e: any) => {
        if (Platform.OS === 'web' && (e.key === ' ' || e.nativeEvent?.key === ' ')) {
          e.preventDefault();
          if (!disabled && !e.repeat && !e.nativeEvent?.repeat) onPress();
        }
      }}
      disabled={disabled}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ checked: selected, selected, disabled }}
      aria-checked={selected}
      style={({ pressed }) => [
        row ? s.choiceRow : compact ? s.chip : s.choice,
        selected && (row
          ? { backgroundColor: colors.transparent }
          : { backgroundColor: accentBg, borderColor: accentColor }),
        disabled && { backgroundColor: colors.disabledSurface },
        pressed && { opacity: 0.8 },
      ]}
    >
      {icon ? <Text style={{ fontSize: 22 }} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{icon}</Text> : null}
      <View style={compact && !row ? undefined : { flex: 1, minWidth: 0 }}>
        <Text style={[s.choiceText, row && s.choiceRowText, selected && { color: accentText }, disabled && { color: colors.disabledText }]}>{label}</Text>
        {description ? <Text style={[planningStyles.muted, disabled && { color: colors.disabledText }]}>{description}</Text> : null}
      </View>
      {row ? (
        <View
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            s.radio,
            multiple && { borderRadius: space.xs },
            selected && { backgroundColor: accentColor, borderColor: accentColor },
          ]}
        >
          {selected ? <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={3} /> : null}
        </View>
      ) : !compact && selected ? <Icon name="check" size={20} color={accentText} /> : null}
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  numeric = false,
  accessibilityLabel,
  multiline = false,
  error,
  hint,
  keyboardType,
  inputRef,
  suffix,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  numeric?: boolean;
  accessibilityLabel?: string;
  multiline?: boolean;
  error?: string | null;
  hint?: string;
  keyboardType?: TextInputProps['keyboardType'];
  inputRef?: ComponentProps<typeof Input>['inputRef'];
  suffix?: string;
}) {
  const id = useId();
  const input = (
      <Input
        inputRef={inputRef}
        accessibilityLabelledBy={accessibilityLabel && accessibilityLabel !== label ? undefined : id}
        accessibilityHint={error || hint}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel || label}
        keyboardType={keyboardType ?? (numeric ? 'decimal-pad' : 'default')}
        multiline={multiline}
        style={[multiline && { minHeight: 96, textAlignVertical: 'top' }, error ? { borderColor: colors.errorText, borderWidth: 2 } : undefined]}
      />
  );
  return (
    <View style={{ gap: space.xs, minWidth: 0 }}>
      <Text style={planningStyles.label} nativeID={id}>{label}</Text>
      {suffix ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1, minWidth: 0 }}>{input}</View>
          <Text style={[planningStyles.label, { flexShrink: 1, maxWidth: '40%' }]}>{suffix}</Text>
        </View>
      ) : input}
      {hint ? <Text style={planningStyles.muted}>{hint}</Text> : null}
      {error ? <Text style={planningStyles.error} accessibilityLiveRegion="polite">⚠️ {error}</Text> : null}
    </View>
  );
}

export const FormField = Field;

export function Notice({
  text,
  tone = 'info',
  action,
  onAction,
}: {
  text: string;
  tone?: 'info' | 'warn' | 'error';
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={[s.notice, tone !== 'info' && { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.expiryAccent }]}
    >
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <Text aria-hidden accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 18, lineHeight: 22 }}>{tone === 'info' ? 'ℹ️' : tone === 'warn' ? '⚠️' : '❌'}</Text>
        <Text style={[planningStyles.body, { flex: 1 }, tone !== 'info' && { color: colors.errorText }]}>{text}</Text>
      </View>
      {action && onAction ? <Button label={action} variant="ghost" onPress={onAction} /> : null}
    </View>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <View style={{ padding: space.lg, alignItems: 'center', gap: space.sm }} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.primary} />
      <Text style={planningStyles.body}>{text}</Text>
    </View>
  );
}

export function confirmPlanning(message: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window === 'undefined' ? false : window.confirm(message));
  }
  return new Promise((resolve) => {
    Alert.alert(
      uiCopy.planning.confirm,
      message,
      [
        { text: uiCopy.planning.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: uiCopy.planning.confirm, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Re-render cuando cambia el store, sin acoplar shared a un servicio concreto. */
export function useStoreTick(subscribe: (fn: () => void) => () => void) {
  const [tick, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((n) => n + 1)), [subscribe]);
  return tick;
}

export const planningStyles = StyleSheet.create({
  body: { ...typography.body, fontSize: 14, lineHeight: 20 },
  muted: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  heading: { ...type.title, fontSize: 17 },
  question: { ...type.title, fontSize: 24, lineHeight: 30 },
  amount: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  error: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.errorText },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  stack: { gap: 10 },
  card: {
    ...shadow.card,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: 10,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10, gap: 6 },
});

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: layout.contentMaxWidth, paddingHorizontal: layout.pageInset },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  title: { ...typography.section, flex: 1, minWidth: 0 },
  content: { gap: 14, paddingBottom: 24, paddingTop: 4 },
  footer: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  choice: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: '100%',
  },
  choiceRow: {
    minHeight: 60,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xs,
    paddingVertical: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.transparent,
  },
  choiceText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  choiceRowText: { fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
  radio: { width: 24, height: 24, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.controlBorder, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stepper: { gap: space.xl },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepOptions: { gap: 0 },
  segment: { flex: 1, height: 5, borderRadius: radius.pill },
  notice: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 12, gap: 6 },
});
