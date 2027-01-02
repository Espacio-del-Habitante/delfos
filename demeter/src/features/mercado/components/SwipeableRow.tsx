import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, fonts, radius } from '../../../shared/theme';
import { Icon } from '../../../shared/icons';
import { useReducedMotion } from '../../../shared/modalMotion';
import { mercadoCopy as c } from '../../../shared/copy/mercado';

const ACTION = 88;
const OPEN_AT = ACTION * 0.45;

type Props = {
  children: ReactNode;
  onDelete: () => void;
  onPress?: () => void;
  /** Solo una fila abierta a la vez. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Filas del carrito agrupado: sin radio propio. */
  flush?: boolean;
  corner?: 'only' | 'first' | 'middle' | 'last';
};

/** Deslizar a la izquierda → revela Quitar. Sin deps nuevas (PanResponder). */
export function SwipeableRow({ children, onDelete, onPress, open, onOpenChange, flush, corner }: Props) {
  const x = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const openRef = useRef(open);
  openRef.current = open;
  const startX = useRef(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    Animated.timing(x, {
        toValue: open ? -ACTION : 0,
        duration: reducedRef.current ? 0 : 180,
        useNativeDriver: true,
      }).start();
  }, [open, x]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => {
        setDragging(true);
        x.stopAnimation((v) => {
          startX.current = typeof v === 'number' ? v : openRef.current ? -ACTION : 0;
        });
      },
      onPanResponderMove: (_, g) => {
        const next = Math.min(0, Math.max(-ACTION, startX.current + g.dx));
        x.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const projected = startX.current + g.dx + g.vx * 40;
        const shouldOpen = projected < -OPEN_AT || g.vx < -0.55;
        setDragging(false);
        onOpenChange(shouldOpen);
        Animated.timing(x, {
        toValue: shouldOpen ? -ACTION : 0,
        duration: reducedRef.current ? 0 : 180,
        useNativeDriver: true,
      }).start();
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        Animated.timing(x, {
        toValue: openRef.current ? -ACTION : 0,
        duration: reducedRef.current ? 0 : 180,
        useNativeDriver: true,
      }).start();
      },
    }),
  ).current;

  return (
    <View
      style={[
        styles.wrap,
        flush && styles.flush,
        corner === 'only' && styles.cornerOnly,
        corner === 'first' && styles.cornerFirst,
        corner === 'last' && styles.cornerLast,
        { width: '100%' },
      ]}
    >
      <View style={[styles.actions, !open && !dragging && styles.actionsHidden]} pointerEvents={open ? 'auto' : 'none'}>
        <Pressable
          style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.88 }]}
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={c.removeProduct}
        >
          <Icon name="trash" size={18} color={colors.onPrimary} />
          <Text style={styles.deleteTxt}>{c.remove}</Text>
        </Pressable>
      </View>
      <Animated.View
        style={{ width: '100%', transform: [{ translateX: x }] }}
        {...pan.panHandlers}
      >
        <Pressable
          onPress={() => {
            if (openRef.current) {
              onOpenChange(false);
              return;
            }
            onPress?.();
          }}
        >
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radius.md,
  },
  flush: { borderRadius: 0 },
  cornerOnly: { borderRadius: radius.xl },
  cornerFirst: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  cornerLast: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  actionsHidden: { opacity: 0 },
  actions: {
    ...StyleSheet.absoluteFill,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 0,
  },
  deleteBtn: {
    width: ACTION,
    height: '100%',
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 0,
    gap: 4,
  },
  deleteTxt: {
    color: colors.onPrimary,
    fontFamily: fonts.bold,
    fontSize: 13,
  },
});
