import { useRef, type ReactNode } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MotionModal } from './modalMotion';
import { Button, IconButton } from './ui';
import { colors, layout, radius, shadow, space, typography } from './theme';
import { uiCopy } from './uiCopy';

type Props = {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm?: () => void;
  cancelLabel?: string;
  destructive?: boolean;
  children?: ReactNode;
};

/** Modal informativo corto (errores / avisos de app), ampliable a confirmaciones. */
export function InfoModal({
  visible,
  title,
  body = '',
  confirmLabel = uiCopy.common.confirm,
  onClose,
  onConfirm,
  cancelLabel,
  destructive = false,
  children,
}: Props) {
  const current = { title, body, confirmLabel, cancelLabel, destructive, children };
  const held = useRef(current);
  if (visible) held.current = current;
  const copy = visible ? current : held.current;

  return (
    <MotionModal visible={visible} kind="dialog" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessible={false}
        aria-hidden
        tabIndex={-1}
      />
      <KeyboardAvoidingView
        style={styles.wrap}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="none" role="dialog" aria-label={copy.title}>
          <Text style={styles.title} accessibilityRole="header">{copy.title}</Text>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={{ gap: space.md }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {copy.body ? <Text style={styles.body}>{copy.body}</Text> : null}
            {copy.children}
          </ScrollView>
          <View style={{ gap: space.sm, marginTop: space.xs }}>
            <Button
              label={copy.confirmLabel}
              variant={copy.destructive ? 'danger' : 'primary'}
              onPress={onConfirm || onClose}
              wrap
              style={copy.destructive ? { minHeight: layout.primaryButtonHeight } : undefined}
            />
            {copy.cancelLabel ? <Button label={copy.cancelLabel} variant="ghost" onPress={onClose} wrap /> : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </MotionModal>
  );
}

export const Dialog = InfoModal;

export function BottomSheet({
  visible,
  title,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const held = useRef({ title, children, footer });
  if (visible) held.current = { title, children, footer };
  const content = visible ? { title, children, footer } : held.current;

  return (
    <MotionModal visible={visible} kind="sheet" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false} aria-hidden tabIndex={-1} />
      <KeyboardAvoidingView
        style={styles.sheetWrap}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet} accessibilityViewIsModal role="dialog" aria-label={content.title}>
          <View style={styles.handle} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <View style={styles.sheetHeader}>
            <Text style={[styles.title, { flex: 1 }]} accessibilityRole="header">{content.title}</Text>
            <IconButton icon="close" accessibilityLabel={uiCopy.common.close} onPress={onClose} />
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {content.children}
          </ScrollView>
          {content.footer ? <View style={styles.footer}>{content.footer}</View> : null}
        </SafeAreaView>
      </KeyboardAvoidingView>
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
    alignItems: 'center',
    paddingHorizontal: layout.pageInset,
    paddingVertical: space.xxl,
  },
  dialog: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.hero,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floatingNav,
    padding: space.xxl,
    gap: space.md,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  title: { ...typography.section },
  body: { ...typography.body, color: colors.secondary },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingTop: space.section },
  sheet: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    paddingTop: space.sm,
    paddingBottom: space.lg,
    ...shadow.floatingNav,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.handle,
    marginBottom: space.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: layout.pageInset,
    paddingBottom: space.sm,
  },
  sheetContent: { paddingHorizontal: layout.pageInset, paddingVertical: space.sm, gap: space.lg },
  footer: {
    paddingHorizontal: layout.pageInset,
    paddingTop: space.md,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
