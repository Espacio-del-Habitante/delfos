import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hideAlert, subscribeAlerts, type AlertTone, type AppAlert } from './alerts';
import { colors, fonts, layout, motion, radius, shadow, space, typography } from './theme';
import { useReducedMotion } from './modalMotion';
import { Icon } from './icons';
import { uiCopy } from './uiCopy';

const DURATION_MS = 3200;
const EASE_OUT = Easing.bezier(...motion.easeOut);
const ENTER_MS = motion.transitionMs;
const EXIT_MS = motion.transitionMs;

const TONE: Record<AlertTone, { title: string; mark: string; icon: string }> = {
  info: { title: uiCopy.common.alerts.info, mark: '✅', icon: colors.primarySoft },
  warn: { title: uiCopy.common.alerts.warn, mark: '⚠️', icon: colors.bg },
  error: { title: uiCopy.common.alerts.error, mark: '❌', icon: colors.errorBg },
};

/** Aviso global: encima de cualquier pantalla, se va solo o con la X. */
export function AlertHost() {
  const insets = useSafeAreaInsets();
  const [alert, setAlert] = useState<AppAlert | null>(null);
  const [shown, setShown] = useState<AppAlert | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(-10)).current;
  const reducedNow = useReducedMotion();
  const reduced = useRef(reducedNow);
  reduced.current = reducedNow;

  useEffect(() => subscribeAlerts(setAlert), []);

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
          <Text aria-hidden accessibilityElementsHidden importantForAccessibility="no" style={styles.iconTxt}>{tone.mark}</Text>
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
          <Icon name="close" size={20} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: layout.pageInset,
    right: layout.pageInset,
    zIndex: 400,
    elevation: 40,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 10,
    minHeight: 64,
    ...shadow.floatingNav,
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
    fontSize: 20,
    lineHeight: 26,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.label, color: colors.text, fontFamily: fonts.bold },
  txt: { ...typography.body, fontSize: 13, lineHeight: 18, color: colors.secondary },
  close: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  closePressed: { opacity: 0.7 },
});
