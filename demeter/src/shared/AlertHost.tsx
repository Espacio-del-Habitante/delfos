import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hideAlert, subscribeAlerts, type AlertTone, type AppAlert } from './alerts';
import { colors, radius, shadow, space } from './theme';
import { uiCopy } from './uiCopy';

const DURATION_MS = 3200;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_MS = 220;
const EXIT_MS = 160;

const TONE: Record<AlertTone, { title: string; mark: string; icon: string }> = {
  info: { title: 'Listo', mark: '✓', icon: colors.primary },
  warn: { title: 'Atención', mark: '!', icon: colors.warn },
  error: { title: 'No se pudo', mark: '×', icon: colors.danger },
};

/** Aviso global: encima de cualquier pantalla, se va solo o con la X. */
export function AlertHost() {
  const insets = useSafeAreaInsets();
  const [alert, setAlert] = useState<AppAlert | null>(null);
  const [shown, setShown] = useState<AppAlert | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(-10)).current;
  const reduced = useRef(false);

  useEffect(() => subscribeAlerts(setAlert), []);

  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) reduced.current = value;
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      reduced.current = value;
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!alert) return;
    const id = alert.id;
    const timer = setTimeout(() => hideAlert(id), DURATION_MS);
    return () => clearTimeout(timer);
  }, [alert]);

  useEffect(() => {
    if (alert) {
      setShown(alert);
      opacity.stopAnimation();
      shift.stopAnimation();
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: ENTER_MS,
          easing: EASE_OUT,
          useNativeDriver: true,
        }),
        Animated.timing(shift, {
          toValue: 0,
          duration: reduced.current ? 0 : ENTER_MS,
          easing: EASE_OUT,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }
    if (!shown) return;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: EXIT_MS,
        easing: EASE_OUT,
        useNativeDriver: true,
      }),
      Animated.timing(shift, {
        toValue: reduced.current ? 0 : -8,
        duration: reduced.current ? 0 : EXIT_MS,
        easing: EASE_OUT,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setShown(null);
    });
    // ponytail: en web el cierre animado a veces no avisa; el tope quita el aviso igual. Subir el margen si el desvanecido se corta.
    const timer = setTimeout(() => setShown(null), EXIT_MS + 80);
    return () => clearTimeout(timer);
  }, [alert, opacity, shift]);

  const view = alert ?? shown;
  if (!view) return null;

  const tone = TONE[view.tone] || TONE.info;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <Animated.View
        pointerEvents="box-none"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.alert, { opacity, transform: [{ translateY: shift }] }]}
      >
        <View style={[styles.icon, { backgroundColor: tone.icon }]}>
          <Text style={styles.iconTxt}>{tone.mark}</Text>
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{tone.title}</Text>
          <Text style={styles.txt}>{view.message}</Text>
        </View>
        <Pressable
          pointerEvents="auto"
          onPress={() => hideAlert(view.id)}
          accessibilityRole="button"
          accessibilityLabel={uiCopy.closeAlert}
          hitSlop={8}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Text style={styles.closeTxt}>×</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    zIndex: 400,
    elevation: 40,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 10,
    minHeight: 64,
    ...shadow.soft,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconTxt: {
    color: colors.onPrimary,
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    lineHeight: 18,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    color: colors.text,
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    lineHeight: 18,
  },
  txt: {
    color: colors.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  closePressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  closeTxt: {
    color: colors.muted,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 26,
    lineHeight: 28,
  },
});
