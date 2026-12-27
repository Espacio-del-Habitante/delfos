import { View, Text, StyleSheet } from 'react-native';
import { BottomSheet } from '../../../shared/InfoModal';
import { chartPalette, colors, fonts, radius, space, typography } from '../../../shared/theme';
import { formatCop, formatPercent } from '../../../shared/format';
import { categoryMeta } from '../../../domain/categories';
import { mercadoFormsCopy as f } from '../../../shared/copy/mercadoForms';
import type { ShareBlurb } from '../../../domain/stats';

type Bar = {
  id: string;
  label: string;
  emoji: string;
  amount: number;
  pct: number;
};

type Catalog = Array<{ id: string; label: string; emoji: string }>;

type Props = {
  visible: boolean;
  onClose: () => void;
  bars: Bar[];
  blurb: ShareBlurb | null;
  catalog: Catalog;
};

function blurbLine(blurb: ShareBlurb, catalog: Catalog) {
  const top = categoryMeta(blurb.topId, catalog);
  if (!blurb.secondId) {
    return f.statsTop(top.label.toLowerCase(), formatCop(blurb.topAmount));
  }
  const second = categoryMeta(blurb.secondId, catalog);
  return f.statsTopTwo(top.label.toLowerCase(), formatCop(blurb.topAmount), second.label.toLowerCase(), formatCop(blurb.secondAmount));
}

/** Stats del carrito abierto — modal, no ocupa la lista. */
export function TripStatsSheet({ visible, onClose, bars, blurb, catalog }: Props) {
  const total = bars.reduce((sum, b) => sum + b.amount, 0);
  return (
    <BottomSheet visible={visible} title={f.statsTitle} onClose={onClose}>
      {blurb ? <Text style={[typography.body, { color: colors.secondary }]}>{blurbLine(blurb, catalog)}</Text> : null}
      {!bars.length ? <Text style={[typography.body, { color: colors.secondary }]}>{f.statsEmpty}</Text> : null}
      {bars.map((b, index) => {
        const pct = total > 0 ? (b.amount / total) * 100 : 0;
        return (
          <View key={b.id} style={styles.row}>
            <View style={styles.head}>
              <Text style={styles.label}>{b.emoji}  {b.label}</Text>
              <Text style={styles.amt}>
                {formatCop(b.amount)} · {formatPercent(pct)}
              </Text>
            </View>
            <View style={styles.track} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.fill, { width: `${Math.min(100, Math.max(pct, 0))}%`, backgroundColor: chartPalette[index % chartPalette.length] }]} />
            </View>
          </View>
        );
      })}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  label: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, flexShrink: 1 },
  amt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
