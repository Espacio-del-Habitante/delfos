import { View, Pressable, Image, Text, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TourTarget } from '@wrack/react-native-tour-guide';
import { colors, radius, shadow } from './theme';
import { uiCopy } from './uiCopy';
import { useKeyboardInset } from './keyboardInset';

export type BottomNavId = 'mercado' | 'recetas' | 'historial' | 'stats' | 'ajustes';

/** Padding bajo la píldora respecto al home indicator (mínimo visual). */
export const NAV_EDGE_PAD = 12;
/** Altura de la píldora con icono y etiqueta. */
export const NAV_PILL_HEIGHT = 64;
/** Gap entre píldora y acciones / composer. */
export const BOTTOM_NAV_GAP = 10;
export const FAB_SIZE = 52;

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

type Tab = { id: BottomNavId; label: string; uri: string };

function svgUri(paths: string, stroke: string) {
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
    )
  );
}

const PATHS = {
  mercado:
    '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  recetas:
    '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  historial:
    '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  stats: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  ajustes:
    '<circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
};

const TABS: Tab[] = [
  { id: 'mercado', label: uiCopy.nav.mercado, uri: PATHS.mercado },
  { id: 'recetas', label: uiCopy.nav.recetas, uri: PATHS.recetas },
  { id: 'historial', label: uiCopy.nav.historial, uri: PATHS.historial },
  { id: 'stats', label: uiCopy.nav.stats, uri: PATHS.stats },
  { id: 'ajustes', label: uiCopy.nav.ajustes, uri: PATHS.ajustes },
];

type Props = {
  active: BottomNavId;
  onChange: (id: BottomNavId) => void;
};

/**
 * Barra inferior redondeada, con icono, etiqueta e indicador suave.
 */
export function BottomNav({ active, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: navDockBottom(insets.bottom) + keyboardInset }]}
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
                  pressed && styles.itemPressed,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.label}
              >
                <Image
                  source={{ uri: svgUri(t.uri, on ? colors.primary : colors.muted) }}
                  style={styles.icon}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
                  {t.label}
                </Text>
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

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 8,
    right: 8,
    alignItems: 'stretch',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        } as object)
      : null),
    ...shadow.soft,
  },
  slot: { flex: 1, minWidth: 0 },
  item: {
    minHeight: 52,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  itemOn: {
    backgroundColor: colors.primarySoft,
  },
  itemPressed: {
    transform: [{ scale: 0.96 }],
  },
  icon: { width: 20, height: 20 },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 8,
    color: colors.muted,
  },
  labelOn: { color: colors.primaryDark },
});
