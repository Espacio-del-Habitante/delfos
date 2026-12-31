import { StyleSheet } from 'react-native';
import { card, chartColors, chartPalette, colors, fonts, layout, radius, space, typography } from '../../../shared/theme';
import { formatCop, formatPercent } from '../../../shared/format';

const categoryColors: Record<string, string> = {
  proteina: chartColors.protein,
  granos: chartColors.grains,
  lacteos: chartColors.dairy,
  verduras: chartColors.vegetables,
  harinas: chartColors.flours,
  aseo: chartColors.cleaning,
  frutas: chartColors.fruit,
  bebidas: colors.plan,
  snacks: chartColors.fruit,
  despensa: colors.warning,
  otros: chartColors.other,
};

export function categoryColor(id: string, index = 0) {
  return categoryColors[id] || chartPalette[index % chartPalette.length];
}

export function signedMoney(value: number) {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatCop(Math.abs(rounded))}`;
}

export function signedPercent(value: number, compact = false) {
  const rounded = Math.round(value * 100) / 100;
  const text = formatPercent(Math.abs(value));
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${compact ? text.replace(' %', '%') : text}`;
}

export const ds = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  card: { ...card(), padding: space.lg, gap: space.md },
  title: { ...typography.section, color: colors.title },
  name: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  body: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.secondary },
  meta: { ...typography.caption, fontVariant: ['tabular-nums'] },
  label: { ...typography.label },
  amount: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  amountLeft: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: space.sm, rowGap: space.xs, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  flex: { flex: 1, minWidth: 0 },
  emoji: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: { fontSize: 21 },
  selected: { backgroundColor: colors.planSoft, borderRadius: radius.sm },
  pressed: { opacity: 0.7 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md, gap: space.sm },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    paddingRight: space.md,
  },
  link: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.primaryDark },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: layout.minTouchTarget,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  chip: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text, textAlign: 'center' },
});
