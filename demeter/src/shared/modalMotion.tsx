import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet } from 'react-native';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);

type Kind = 'sheet' | 'dialog' | 'page';

function prefersReducedMotion() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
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
  const reduced = useRef(prefersReducedMotion());

  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) reduced.current = value || prefersReducedMotion();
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
        duration: gentle ? 160 : kind === 'dialog' ? 220 : 280,
        easing: kind === 'dialog' ? EASE_OUT : EASE_SHEET,
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!mountedRef.current) return;
    progress.stopAnimation();
    const closeMs = gentle ? 120 : 180;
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
              scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }),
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
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.fill, motionStyle]}>
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
