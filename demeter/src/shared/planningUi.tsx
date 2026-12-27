import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal } from './modalMotion';
import { Button, IconButton, Input } from './ui';
import { colors, radius, space, type } from './theme';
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
        <View style={[s.inner, wide && { maxWidth: 960 }, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
          <View style={s.header}>
            <Text style={s.title} accessibilityRole="header">{title}</Text>
            <IconButton onPress={onClose} accessibilityLabel={uiCopy.planning.close}>
              <Text style={s.close}>×</Text>
            </IconButton>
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

export function StepProgress({ step, total }: { step: number; total: number }) {
  const label = uiCopy.planning.step(step + 1, total);
  return (
    <View
      style={{ gap: 6 }}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: total, now: step + 1 }}
    >
      <Text style={planningStyles.muted}>{label}</Text>
      <View style={s.track}>
        <View style={[s.fill, { width: `${((step + 1) / total) * 100}%` }]} />
      </View>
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
}) {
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
        compact ? s.chip : s.choice,
        selected && s.selected,
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {icon ? <Text style={{ fontSize: 22 }}>{icon}</Text> : null}
      <View style={compact ? undefined : { flex: 1, minWidth: 0 }}>
        <Text style={[s.choiceText, selected && { color: colors.primaryDark }]}>{label}</Text>
        {description ? <Text style={planningStyles.muted}>{description}</Text> : null}
      </View>
      {!compact && selected ? <Text style={s.check}>✓</Text> : null}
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
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  numeric?: boolean;
  accessibilityLabel?: string;
  multiline?: boolean;
  error?: string | null;
}) {
  return (
    <View style={{ gap: 4, minWidth: 0 }}>
      <Text style={planningStyles.label}>{label}</Text>
      <Input
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel || label}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        multiline={multiline}
        style={error ? { borderColor: colors.errorText } : undefined}
      />
      {error ? <Text style={planningStyles.error}>{error}</Text> : null}
    </View>
  );
}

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
      style={[s.notice, tone !== 'info' && { backgroundColor: colors.errorBg }]}
    >
      <Text style={[planningStyles.body, tone !== 'info' && { color: colors.errorText }]}>{text}</Text>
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
  body: { ...type.body, fontSize: 14, lineHeight: 20 },
  muted: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.text },
  heading: { ...type.title, fontSize: 17 },
  question: { ...type.title, fontSize: 22, lineHeight: 28 },
  amount: { fontFamily: 'Inter_700Bold', fontSize: 15, color: colors.primaryDark },
  error: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, color: colors.errorText },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  stack: { gap: 10 },
  card: {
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
  inner: { flex: 1, width: '100%', maxWidth: 760, paddingHorizontal: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  title: { ...type.title, fontSize: 21, flex: 1, minWidth: 0 },
  close: { fontSize: 26, color: colors.text, lineHeight: 30 },
  content: { gap: 14, paddingBottom: 24, paddingTop: 4 },
  footer: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.primary },
  choice: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.lg,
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
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.text },
  check: { color: colors.primaryDark, fontFamily: 'Inter_700Bold', fontSize: 16 },
  notice: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 12, gap: 6 },
});
