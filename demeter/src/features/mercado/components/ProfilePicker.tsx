import { View, Text, StyleSheet } from 'react-native';
import { colors, type } from '../../../shared/theme';
import { ProfileSelector } from '../../../shared/ui';
import { SHOP_PROFILES, type ShopProfileId } from '../../../domain/shopProfiles';

type Props = {
  value: ShopProfileId;
  onChange: (id: ShopProfileId) => void;
  compact?: boolean;
};

/** Selector de perfil de compra (home + ajustes). */
export function ProfilePicker({ value, onChange, compact }: Props) {
  return (
    <View style={styles.wrap}>
      {!compact ? <Text style={styles.label}>¿Cómo quieres comprar hoy?</Text> : null}
      <ProfileSelector value={value} onChange={onChange} />
      {!compact ? (
        <Text style={styles.blurb}>
          {SHOP_PROFILES.find((p) => p.id === value)?.blurb}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { ...type.label, color: colors.muted },
  blurb: { ...type.label, fontSize: 12 },
});
