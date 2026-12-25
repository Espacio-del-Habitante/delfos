import { useEffect, useRef } from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadow, space } from './theme';

type Props = {
  message: string | null;
  /** 'info' superficie · 'warn' y 'error' aviso suave */
  tone?: 'info' | 'warn' | 'error';
  topOffset?: number;
  onHide?: () => void;
  durationMs?: number;
  /** En el flujo de la pantalla, sin tapar el total ni las acciones. */
  inline?: boolean;
};

/** Snack de MercApp: aviso corto, legible y sin tapar las acciones. */
export function AppToast({
  message,
  tone = 'info',
  topOffset,
  onHide,
  durationMs = 2800,
  inline = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const hideRef = useRef(onHide);
  hideRef.current = onHide;

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => hideRef.current?.(), durationMs);
    return () => clearTimeout(t);
  }, [message, durationMs]);

  if (!message) return null;

  const warn = tone === 'warn' || tone === 'error';

  return (
    <View
      pointerEvents="box-none"
      style={inline ? styles.inline : [styles.wrap, { top: topOffset ?? insets.top + 58 }]}
    >
      <Pressable
        onPress={onHide}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        style={[styles.toast, warn && styles.toastWarn]}
      >
        <View style={[styles.dot, warn && styles.dotWarn]} />
        <Text style={[styles.txt, warn && styles.txtWarn]}>{message}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    zIndex: 200,
    elevation: 20,
  },
  inline: {
    marginHorizontal: space.lg,
    marginBottom: space.sm,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...shadow.soft,
  },
  toastWarn: {
    backgroundColor: colors.errorBg,
    borderColor: colors.errorBg,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  dotWarn: { backgroundColor: colors.errorText },
  txt: {
    flex: 1,
    color: colors.text,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
  },
  txtWarn: { color: colors.errorText },
});
