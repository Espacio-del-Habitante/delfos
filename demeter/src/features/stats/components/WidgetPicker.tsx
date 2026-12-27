import { View, Text, Pressable, StyleSheet } from 'react-native';
import { colors, radius, space } from '../../../shared/theme';
import { STATS_WIDGETS, type StatsWidgetId } from '../../../domain/stats';
import { dataCopy } from '../../../shared/copy/data';
import { Icon } from '../../../shared/icons';
import { ds } from './statsStyles';

type Props = {
  selected: StatsWidgetId[];
  onChange: (next: StatsWidgetId[]) => void;
};

export function WidgetPicker({ selected, onChange }: Props) {
  function toggle(id: StatsWidgetId) {
    if (selected.includes(id)) {
      if (selected.length <= 1) return;
      onChange(selected.filter((x) => x !== id));
    } else {
      onChange([...selected, id]);
    }
  }

  return (
    <View style={ds.card}>
      <Text accessibilityRole="header" style={ds.title}>{dataCopy.stats.customizeTitle}</Text>
      <Text style={ds.body}>{dataCopy.stats.customizeHint}</Text>
      <View>
        {STATS_WIDGETS.map((w) => {
          const on = selected.includes(w.id);
          return (
            <Pressable
              key={w.id}
              onPress={() => toggle(w.id)}
              style={({ pressed }) => [ds.row, pressed && ds.pressed]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${w.label}. ${w.blurb}`}
            >
              <View style={ds.flex}>
                <Text style={ds.name}>{w.label}</Text>
                <Text style={ds.meta}>{w.blurb}</Text>
              </View>
              <View style={[styles.check, on && styles.checkOn]}>
                {on ? <Icon name="check" size={16} color={colors.onPlan} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {selected.includes('donut') && selected.includes('bars') ? (
        <Text style={ds.meta}>{dataCopy.stats.customizeDuplicate}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  check: {
    width: 24,
    height: 24,
    minWidth: 24,
    borderRadius: radius.sm / 2,
    borderWidth: 2,
    borderColor: colors.controlBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: space.xs,
  },
  checkOn: { backgroundColor: colors.plan, borderColor: colors.plan },
});
