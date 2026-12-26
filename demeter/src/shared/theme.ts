import { type TextStyle, type ViewStyle } from 'react-native';

/** Tokens Bento Verde. Los componentes leen estos nombres, no hex sueltos. */
export const colors = {
  primary: '#1C754C',
  primaryDark: '#145A3C',
  brandSecondary: '#4D9C32',
  bg: '#F2F5F3',
  surface: '#FCFDFC',
  surfaceSoft: '#FCFDFC',
  text: '#17251E',
  muted: '#67776E',
  border: '#E4ECE7',
  errorBg: '#FAE7E1',
  errorText: '#9B362E',
  onPrimary: '#FCFDFC',
  onPrimaryMuted: 'rgba(252, 253, 252, 0.94)',
  primarySoft: 'rgba(28, 117, 76, 0.12)',
  primaryLine: 'rgba(28, 117, 76, 0.22)',
  overlay: 'rgba(23, 37, 30, 0.35)',
  shadow: '#17251E',
  danger: '#9B362E',
  soft: '#4D9C32',
  accent: '#4D9C32',
  softDark: '#E4ECE7',
  softLight: '#FCFDFC',
  heroFrom: '#1C754C',
  heroTo: '#145A3C',
  micListen: '#9B362E',
  warning: '#9B362E',
  warn: '#C9842A',
  track: '#E4ECE7',
  toast: 'rgba(20, 90, 60, 0.94)',
  toastWarn: 'rgba(120, 53, 15, 0.94)',
  toastError: 'rgba(155, 54, 46, 0.94)',
  handle: 'rgba(23, 37, 30, 0.16)',
  placeholder: 'rgba(103, 119, 110, 0.7)',
  splashFrom: '#145A3C',
  splashTo: '#4D9C32',
  chart2: '#3D8F68',
  chart3: '#7BB35A',
  chart4: '#2F6B52',
  chart5: '#A3C98A',
  chart6: '#1F5A40',
  chart7: '#6AA84F',
  chart8: '#8FBF9A',
};

export const space = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
};

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
};

export const shadow = {
  color: colors.shadow,
  soft: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  card: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
};

export function softCard(): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.soft,
  };
}

export function card(): ViewStyle {
  return softCard();
}

export function field(): ViewStyle {
  return {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  };
}

export function chip(): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  };
}

export function chipOn(): ViewStyle {
  return {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  };
}

export const type = {
  brand: {
    fontFamily: 'Inter_800ExtraBold',
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  } as TextStyle,
  title: {
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.3,
  } as TextStyle,
  body: {
    fontFamily: 'Inter_400Regular',
    fontWeight: '400',
    color: colors.text,
  } as TextStyle,
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    color: colors.muted,
    fontSize: 12,
  } as TextStyle,
};

/** Colores de gráficos. Viven con los tokens para que las pantallas no lleven hex. */
export const chartPalette = [
  colors.primary,
  colors.brandSecondary,
  colors.primaryDark,
  colors.chart2,
  colors.chart3,
  colors.chart4,
  colors.chart5,
  colors.chart6,
  colors.chart7,
  colors.chart8,
];
