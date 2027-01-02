import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNativeKeyboardInset, useKeyboardViewport } from './keyboardInset';
import { motion } from './theme';

const EASE_OUT = Easing.bezier(...motion.easeOut);
const EASE_SHEET = Easing.bezier(...motion.easeSheet);

type Kind = 'sheet' | 'dialog' | 'page';

function prefersReducedMotion() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

let reducedMotion = prefersReducedMotion();
const motionListeners = new Set<(value: boolean) => void>();
let motionSubscription: { remove: () => void } | null = null;

function setReducedMotion(value: boolean) {
  reducedMotion = value || prefersReducedMotion();
  motionListeners.forEach((listener) => listener(reducedMotion));
}

/** Una sola suscripción compartida para todos los controles. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(reducedMotion);
  useEffect(() => {
    motionListeners.add(setReduced);
    setReduced(reducedMotion || prefersReducedMotion());
    if (!motionSubscription) {
      motionSubscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
      void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
        .then((value) => setReducedMotion(Boolean(value)))
        .catch(() => {});
    }
    const media = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    const onMedia = () => {
      void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
        .then((value) => setReducedMotion(Boolean(value)))
        .catch(() => setReducedMotion(prefersReducedMotion()));
    };
    media?.addEventListener?.('change', onMedia);
    return () => {
      motionListeners.delete(setReduced);
      media?.removeEventListener?.('change', onMedia);
      if (!motionListeners.size) {
        motionSubscription?.remove();
        motionSubscription = null;
      }
    };
  }, []);
  return reduced;
}

/** Modal con entrada y salida en transform/opacity. Se queda montado hasta terminar de cerrar. */
export function MotionModal({
  visible,
  onRequestClose,
  children,
  kind = 'sheet',
  transparent = true,
}: {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
  kind?: Kind;
  transparent?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const mountedRef = useRef(false);
  const progress = useRef(new Animated.Value(0)).current;
  const reducedMotionNow = useReducedMotion();
  const reduced = useRef(reducedMotionNow);
  reduced.current = reducedMotionNow;

  useEffect(() => {
    const gentle = reduced.current;
    if (visible) {
      if (!mountedRef.current) {
        mountedRef.current = true;
        setMounted(true);
        progress.setValue(0);
      }
      progress.stopAnimation();
      Animated.timing(progress, {
        toValue: 1,
        duration: gentle || kind === 'dialog' ? motion.transitionMs : motion.sheetMs,
        easing: kind === 'dialog' ? EASE_OUT : EASE_SHEET,
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!mountedRef.current) return;
    progress.stopAnimation();
    const closeMs = gentle ? motion.pressMs : motion.transitionMs;
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      mountedRef.current = false;
      setMounted(false);
    };
    Animated.timing(progress, {
      toValue: 0,
      duration: closeMs,
      easing: EASE_OUT,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finish();
    });
    // ponytail: el callback de Animated a veces no llega en web con el reloj de prueba; el tope desmonta igual. Subir el margen si el cierre se ve cortado.
    const timer = setTimeout(finish, closeMs + 80);
    return () => clearTimeout(timer);
  }, [visible, kind, progress]);

  if (!mounted) return null;

  const travel = kind === 'page' ? 56 : 36;
  const motionStyle = reduced.current
    ? { opacity: progress }
    : kind === 'dialog'
      ? {
          opacity: progress,
          transform: [
            {
              scale: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.enterScale, 1] }),
            },
          ],
        }
      : {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] }),
            },
          ],
        };

  return (
    <Modal
      visible={mounted}
      transparent={transparent}
      animationType="none"
      onRequestClose={onRequestClose}
    >
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.fill, styles.visible, motionStyle]}>
        <ModalArea kind={kind}>{children}</ModalArea>
      </Animated.View>
    </Modal>
  );
}

function ModalArea({ kind, children }: { kind: Kind; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardViewport();
  const native = useNativeKeyboardInset();
  const area: ViewStyle = {
    paddingTop: kind === 'page' ? keyboard?.top ?? 0 : Math.max(insets.top, keyboard?.top ?? 0),
    paddingBottom: keyboard?.bottom ?? native,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  };
  return <View style={[styles.fill, styles.visible, area]}>{children}</View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  visible: { overflow: 'visible' },
});
