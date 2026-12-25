import { useEffect, useRef } from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from './theme';

type Props = {
  message: string | null;
  /** 'info' verde sólido · 'warn' y 'error' rojo sólido */
  tone?: 'info' | 'warn' | 'error';
  topOffset?: number;
  onHide?: () => void;
  durationMs?: number;
  /** En el flujo de la pantalla, sin tapar el total ni las acciones. */
  inline?: boolean;
};

/** Snack de MercApp: aviso corto, de color sólido y sin tapar las acciones. */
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
        style={({ pressed }) => [styles.toast, warn && styles.toastWarn, pressed && styles.pressed]}
      >
        <Text style={styles.txt}>{message}</Text>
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
    backgroundColor: colors.primaryDark,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  toastWarn: {
    backgroundColor: colors.danger,
  },
  pressed: { opacity: 0.92 },
  txt: {
    color: colors.onPrimary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
  },
});
