import { View, Text, StyleSheet } from 'react-native';
import { colors, space, typography } from './theme';
import { ProfileSelector } from './ui';
import { uiCopy } from './uiCopy';
import { SHOP_PROFILES, type ShopProfileId } from '../domain/shopProfiles';

type Props = {
  value: ShopProfileId;
  onChange: (id: ShopProfileId) => void;
  compact?: boolean;
};

/** Selector de perfil de compra (home + ajustes). */
export function ProfilePicker({ value, onChange, compact }: Props) {
  return (
    <View style={styles.wrap}>
      {!compact ? <Text style={styles.label}>{uiCopy.common.profileQuestion}</Text> : null}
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
  wrap: { gap: space.sm },
  label: { ...typography.label, color: colors.text },
  blurb: { ...typography.caption },
});
