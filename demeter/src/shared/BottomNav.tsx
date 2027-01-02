import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { colors, layout, motion, radius, shadow } from './theme';
import { uiCopy } from './uiCopy';
import { useKeyboardOpen } from './keyboardInset';
import { Icon } from './icons';
import { useReducedMotion } from './modalMotion';

export type BottomNavId = 'mercado' | 'recetas' | 'historial' | 'stats' | 'ajustes';

/** Padding bajo la píldora respecto al home indicator (mínimo visual). */
export const NAV_EDGE_PAD = layout.navGapAboveSafeArea;
/** Altura de la píldora: controles + padding + borde. */
export const NAV_PILL_HEIGHT = layout.navTargetSize + layout.navPadding * 2 + 2;
/** Gap entre píldora y acciones / composer. */
export const BOTTOM_NAV_GAP = layout.navGap;
export const FAB_SIZE = layout.fabSize;
/** @deprecated usar navDockBottom / floatingDockBottom con safe-area */
export const BOTTOM_NAV_CLEARANCE = NAV_EDGE_PAD + NAV_PILL_HEIGHT;

/** bottom style de la píldora: encima del safe area. */
export function navDockBottom(safeBottom: number) {
  return NAV_EDGE_PAD + Math.max(safeBottom, 0);
}

/** Distancia desde el borde inferior hasta el tope de la píldora. */
export function navPillTop(safeBottom: number) {
  return navDockBottom(safeBottom) + NAV_PILL_HEIGHT;
}

/** bottom style para FABs / composer: gap por encima de la píldora. */
export function floatingDockBottom(safeBottom: number) {
  return navPillTop(safeBottom) + BOTTOM_NAV_GAP;
}

/** Padding de listas para no quedar bajo nav + fab. */
export function contentBottomPad(safeBottom: number, extra = FAB_SIZE + 16) {
  return floatingDockBottom(safeBottom) + extra;
}


const TABS: { id: BottomNavId; label: string }[] = [
  { id: 'mercado', label: uiCopy.nav.mercado },
  { id: 'recetas', label: uiCopy.nav.recetas },
  { id: 'historial', label: uiCopy.nav.historial },
  { id: 'stats', label: uiCopy.nav.stats },
  { id: 'ajustes', label: uiCopy.nav.ajustes },
];

type Props = {
  active: BottomNavId;
  onChange: (id: BottomNavId) => void;
};

/** Cápsula flotante de navegación; los nombres de las pestañas son accesibles. */
export function BottomNav({ active, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  const reduced = useReducedMotion();
  const inset = layout.navInsetHorizontal;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          bottom: navDockBottom(insets.bottom),
          display: typing ? 'none' : 'flex',
          left: inset + Math.max(insets.left, 0),
          right: inset + Math.max(insets.right, 0),
        },
      ]}
    >
      <View style={styles.pill} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = active === t.id;
          return (
            <TourTarget key={t.id} id={`tour-nav-${t.id}`} style={styles.slot}>
              <Pressable
                onPress={() => onChange(t.id)}
                style={({ pressed }) => [
                  styles.item,
                  on && styles.itemOn,
                  pressed && (reduced ? styles.itemReduced : styles.itemPressed),
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                accessibilityLabel={t.label}
              >
                <Icon name={t.id} size={layout.navIconSize} color={on ? colors.onPrimary : colors.secondary} />
              </Pressable>
            </TourTarget>
          );
        })}
      </View>
    </View>
  );
}

/** Nombre del design system. La barra inferior sigue siendo BottomNav en el shell. */
export const BottomNavigation = BottomNav;
export const FloatingTabBar = BottomNav;

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    width: '100%',
    maxWidth: layout.navMaxWidth,
    flexDirection: 'row',
    padding: layout.navPadding,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floatingNav,
  },
  slot: { flex: 1, minWidth: 0, alignItems: 'center' },
  item: {
    width: '100%',
    maxWidth: layout.navTargetSize,
    minWidth: layout.minTouchTarget,
    height: layout.navTargetSize,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemOn: {
    backgroundColor: colors.primary,
  },
  itemPressed: {
    transform: [{ scale: motion.pressScale }],
  },
  itemReduced: { opacity: 0.8 },
});
