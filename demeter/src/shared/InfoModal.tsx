import { useRef } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { MotionModal } from './modalMotion';
import { colors, radius, space, type, card } from './theme';

type Props = {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  onClose: () => void;
};

/** Modal informativo corto (errores / avisos de app). */
export function InfoModal({
  visible,
  title,
  body,
  confirmLabel = 'Dale',
  onClose,
}: Props) {
  const held = useRef({ title, body, confirmLabel });
  if (visible) held.current = { title, body, confirmLabel };
  const copy = visible ? { title, body, confirmLabel } : held.current;

  return (
    <MotionModal visible={visible} kind="dialog" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.wrap} pointerEvents="box-none">
        <View style={styles.sheet}>
          <Text style={styles.title}>{copy.title}</Text>
          <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.body}>{copy.body}</Text>
          </ScrollView>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
            accessibilityRole="button"
            accessibilityLabel={copy.confirmLabel}
          >
            <Text style={styles.btnTxt}>{copy.confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </MotionModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  wrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  sheet: {
    ...card(),
    padding: space.lg,
    gap: 12,
  },
  title: { ...type.title, fontSize: 18 },
  body: { ...type.label, color: colors.text, lineHeight: 20, fontSize: 14 },
  btn: {
    marginTop: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnPressed: { transform: [{ scale: 0.97 }] },
  btnTxt: { color: colors.surface, fontFamily: 'Inter_700Bold', fontSize: 14 },
});
