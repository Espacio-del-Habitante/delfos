import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hideAlert, subscribeAlerts, type AppAlert } from './alerts';
import { colors, radius, space } from './theme';
import { uiCopy } from './uiCopy';

const DURATION_MS = 3200;

/** Aviso global: encima de cualquier pantalla, se va solo o con la X. */
export function AlertHost() {
  const insets = useSafeAreaInsets();
  const [alert, setAlert] = useState<AppAlert | null>(null);

  useEffect(() => subscribeAlerts(setAlert), []);

  useEffect(() => {
    if (!alert) return;
    const id = alert.id;
    const timer = setTimeout(() => hideAlert(id), DURATION_MS);
    return () => clearTimeout(timer);
  }, [alert]);

  if (!alert) return null;

  const warn = alert.tone === 'warn' || alert.tone === 'error';

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.alert, warn && styles.alertWarn]}
      >
        <Text style={styles.txt}>{alert.message}</Text>
        <Pressable
          onPress={() => hideAlert(alert.id)}
          accessibilityRole="button"
          accessibilityLabel={uiCopy.closeAlert}
          hitSlop={8}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Text style={styles.closeTxt}>×</Text>
        </Pressable>
      </View>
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
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: radius.md,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 8,
    minHeight: 48,
  },
  alertWarn: { backgroundColor: colors.danger },
  txt: {
    flex: 1,
    minWidth: 0,
    color: colors.onPrimary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  closePressed: { opacity: 0.7 },
  closeTxt: {
    color: colors.onPrimary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 26,
    lineHeight: 28,
  },
});
