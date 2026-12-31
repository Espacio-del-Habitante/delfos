import { type TextStyle, type ViewStyle } from 'react-native';

/** Única fuente de tokens visuales de MercApp — Soft Bento. */
export const tokens = {
  color: {
    background: '#F4F5F4',
    surface: '#FFFFFF',
    text: { primary: '#333C37', title: '#55615B', secondary: '#454F49', muted: '#53615A', onBrand: '#FFFFFF', onViolet: '#FFFFFF', onYellow: '#3D3420' },
    border: '#ECEFEC',
    borderStrong: '#D8DFDA',
    controlBorder: '#A7B2AB',
    focus: '#78B895',
    brand: { primary: '#087646', deep: '#00663C', light: '#E3F4E9', on: '#FFFFFF', progress: '#9CD9A2', heroSecondary: '#DAF5DF' },
    plan: { primary: '#6135C5', deep: '#5730B6', light: '#F1EBFA', on: '#FFFFFF' },
    compare: { primary: '#FFDE21', on: '#3D3420', light: '#FFF9D9' },
    expiration: { surface: '#FFFFFF', text: '#B42335', accent: '#D24E58', light: '#FCE1DF' },
    budget: {
      available: { background: '#087646', foreground: '#FFFFFF' },
      near: { background: '#FFDE21', foreground: '#3D3420' },
      over: { background: '#B42335', foreground: '#FFFFFF' },
      track: '#FFFFFF',
      border: '#39463F',
    },
    status: { success: '#087646', priceDown: '#087646', priceUp: '#B42335', neutral: '#53615A', info: '#245EB2', infoLight: '#EAF1FB', danger: '#A62335', disabledSurface: '#DCE3DE', disabledText: '#59665F' },
    chart: { protein: '#D55559', grains: '#B58A24', dairy: '#7054C7', vegetables: '#087646', flours: '#B46B3D', cleaning: '#3579D8', fruit: '#C34885', other: '#66737E', track: '#E5E9E7' },
    transparent: 'transparent',
    overlay: 'rgba(17, 23, 20, 0.45)',
    heroTrack: 'rgba(255, 255, 255, 0.22)',
    handle: 'rgba(17, 23, 20, 0.24)',
  },
  fonts: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
    extrabold: 'Inter_800ExtraBold',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 },
  radius: { small: 12, medium: 16, card: 24, hero: 28, pill: 999 },
  elevation: {
    card: { offsetX: 0, offsetY: 5, blur: 12, opacity: 0.06, color: '#162137' },
    primaryButton: { offsetX: 0, offsetY: 5, blur: 12, opacity: 0.17, color: '#005F36' },
    planButton: { offsetX: 0, offsetY: 5, blur: 12, opacity: 0.17, color: '#5730B6' },
    floatingNav: { offsetX: 0, offsetY: 7, blur: 18, opacity: 0.12, color: '#162C20' },
  },
  layout: {
    pageInset: 16,
    smallPageInset: 12,
    smallScreen: 340,
    navInsetHorizontal: 17,
    navGapAboveSafeArea: 12,
    navPadding: 7,
    navIconSize: 23,
    navTargetSize: 49,
    navMaxWidth: 480,
    navGap: 10,
    fabSize: 52,
    minTouchTarget: 44,
    primaryButtonHeight: 53,
    contentMaxWidth: 760,
    wideMaxWidth: 960,
  },
  motion: {
    pressMs: 100,
    transitionMs: 180,
    sheetMs: 280,
    reducedMotionRespect: true,
    pressScale: 0.97,
    enterScale: 0.96,
    easeOut: [0.23, 1, 0.32, 1],
    easeSheet: [0.32, 0.72, 0, 1],
    easeInOut: [0.77, 0, 0.175, 1],
  },
  accessibility: { minNormalTextContrast: 4.5, minLargeTextContrast: 3, minEssentialNonTextContrast: 3, noColorOnly: true },
  locale: { language: 'es-CO', currency: 'COP', timeZone: 'America/Bogota' },
} as const;

const c = tokens.color;
export const fonts = tokens.fonts;
export const layout = tokens.layout;
export const motion = tokens.motion;

/** Nombres anteriores conservados como alias de los tokens semánticos. */
export const colors = {
  primary: c.brand.primary,
  primaryDark: c.brand.deep,
  brandSecondary: c.brand.primary,
  bg: c.background,
  surface: c.surface,
  surfaceSoft: c.surface,
  text: c.text.primary,
  title: c.text.title,
  secondary: c.text.secondary,
  muted: c.text.secondary,
  subtle: c.text.muted,
  border: c.border,
  borderStrong: c.borderStrong,
  controlBorder: c.controlBorder,
  errorBg: c.expiration.light,
  errorText: c.status.danger,
  onPrimary: c.brand.on,
  onPrimaryMuted: c.brand.heroSecondary,
  primarySoft: c.brand.light,
  primaryLine: c.brand.progress,
  overlay: c.overlay,
  shadow: tokens.elevation.card.color,
  danger: c.status.danger,
  soft: c.brand.primary,
  accent: c.brand.primary,
  softDark: c.border,
  softLight: c.surface,
  heroFrom: c.brand.primary,
  heroTo: c.brand.deep,
  heroProgress: c.brand.progress,
  heroTrack: c.heroTrack,
  micListen: c.status.danger,
  warning: c.expiration.text,
  warn: c.expiration.text,
  track: c.chart.track,
  toast: c.brand.deep,
  toastWarn: c.expiration.text,
  toastError: c.status.danger,
  handle: c.handle,
  placeholder: c.text.muted,
  splashFrom: c.background,
  splashTo: c.background,
  transparent: c.transparent,
  plan: c.plan.primary,
  planDark: c.plan.deep,
  planSoft: c.plan.light,
  onPlan: c.plan.on,
  compare: c.compare.primary,
  compareSoft: c.compare.light,
  onCompare: c.compare.on,
  expiry: c.expiration.text,
  expiryAccent: c.expiration.accent,
  expirySoft: c.expiration.light,
  success: c.status.success,
  priceDown: c.status.priceDown,
  priceUp: c.status.priceUp,
  info: c.status.info,
  infoSoft: c.status.infoLight,
  disabledSurface: c.status.disabledSurface,
  disabledText: c.status.disabledText,
  chart2: c.chart.protein,
  chart3: c.chart.grains,
  chart4: c.chart.dairy,
  chart5: c.chart.flours,
  chart6: c.chart.cleaning,
  chart7: c.chart.fruit,
  chart8: c.chart.other,
};

export const space = tokens.spacing;

export const radius = {
  sm: tokens.radius.small,
  md: tokens.radius.medium,
  lg: tokens.radius.card,
  xl: tokens.radius.card,
  hero: tokens.radius.hero,
  pill: tokens.radius.pill,
};

function elevation(e: { offsetX: number; offsetY: number; blur: number; opacity: number; color: string }, level: number): ViewStyle {
  return {
    shadowColor: e.color,
    shadowOffset: { width: e.offsetX, height: e.offsetY },
    shadowOpacity: e.opacity,
    shadowRadius: e.blur,
    elevation: level,
  };
}

export const shadow = {
  color: colors.shadow,
  soft: elevation(tokens.elevation.card, 2),
  card: elevation(tokens.elevation.card, 2),
  primaryButton: elevation(tokens.elevation.primaryButton, 3),
  planButton: elevation(tokens.elevation.planButton, 3),
  floatingNav: elevation(tokens.elevation.floatingNav, 6),
  none: { shadowOpacity: 0, elevation: 0 } as ViewStyle,
};

export function softCard(): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  };
}

export function card(): ViewStyle {
  return softCard();
}

export function field(): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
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

const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

/** Escala completa del kit. Los pesos 750 se aproximan con Inter Bold 700. */
export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.title, letterSpacing: -0.5 },
  section: { fontSize: 20, lineHeight: 26, fontWeight: '700', fontFamily: fonts.bold, color: colors.title, letterSpacing: -0.2 },
  heroAmount: { fontSize: 36, lineHeight: 42, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.text, fontVariant: tabular, letterSpacing: -0.8 },
  amount: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: fonts.bold, color: colors.text, fontVariant: tabular },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500', fontFamily: fonts.medium, color: colors.text },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', fontFamily: fonts.semibold, color: colors.secondary },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '500', fontFamily: fonts.medium, color: colors.secondary },
} satisfies Record<string, TextStyle>;

/** Estilos heredados: las pantallas ajustan su tamaño, por eso no fijan lineHeight salvo en label. */
export const type = {
  brand: {
    fontFamily: fonts.extrabold,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  } as TextStyle,
  title: {
    fontFamily: fonts.extrabold,
    fontWeight: '800',
    color: colors.title,
    letterSpacing: -0.3,
  } as TextStyle,
  body: {
    fontFamily: fonts.medium,
    fontWeight: '500',
    color: colors.text,
  } as TextStyle,
  label: {
    fontFamily: fonts.semibold,
    fontWeight: '600',
    color: colors.muted,
    fontSize: 12,
  } as TextStyle,
};

/** Colores de gráficos. Viven con los tokens para que las pantallas no lleven hex. */
export const chartPalette: string[] = [
  c.chart.protein,
  c.chart.grains,
  c.chart.dairy,
  c.chart.vegetables,
  c.chart.flours,
  c.chart.cleaning,
  c.chart.fruit,
  c.chart.other,
];
export const chartColors = c.chart;

export type Tone = 'default' | 'brand' | 'plan' | 'compare' | 'expiry' | 'soft' | 'planSoft';

export const tones: Record<Tone, { background: string; foreground: string; secondary: string }> = {
  default: { background: colors.surface, foreground: colors.text, secondary: colors.secondary },
  brand: { background: colors.primary, foreground: colors.onPrimary, secondary: colors.onPrimaryMuted },
  plan: { background: colors.plan, foreground: colors.onPlan, secondary: colors.onPlan },
  compare: { background: colors.compare, foreground: colors.onCompare, secondary: colors.onCompare },
  expiry: { background: c.expiration.surface, foreground: colors.expiry, secondary: colors.secondary },
  soft: { background: colors.primarySoft, foreground: colors.primaryDark, secondary: colors.secondary },
  planSoft: { background: colors.planSoft, foreground: colors.planDark, secondary: colors.secondary },
};
