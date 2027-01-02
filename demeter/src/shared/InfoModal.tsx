import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, View, Text, Pressable, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal, useReducedMotion } from './modalMotion';
import { useKeyboardOpen } from './keyboardInset';
import { Button, IconButton } from './ui';
import { colors, layout, motion, radius, shadow, space, typography } from './theme';
import { uiCopy } from './uiCopy';
import { FeedbackIcon } from './feedback';
import { FLOAT_ILLUSTRATION, floatIllustrationSize, type FeedbackName } from './feedbackSize';

const EASE_OUT = Easing.bezier(...motion.easeOut);

type Props = {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm?: () => void;
  cancelLabel?: string;
  destructive?: boolean;
  icon?: FeedbackName;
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
  icon,
  children,
}: Props) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const current = { title, body, confirmLabel, cancelLabel, destructive, icon, children };
  const held = useRef(current);
  if (visible) held.current = current;
  const copy = visible ? current : held.current;
  const art = floatIllustrationSize(width, height);
  const overhang = Math.round(art * FLOAT_ILLUSTRATION.overhang);
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || !copy.icon) return;
    enter.setValue(reduced ? 1 : 0);
    if (reduced) return;
    Animated.timing(enter, {
      toValue: 1,
      duration: motion.transitionMs,
      easing: EASE_OUT,
      useNativeDriver: true,
    }).start();
  }, [visible, copy.icon, reduced, enter]);

  return (
    <MotionModal visible={visible} kind="dialog" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessible={false}
        aria-hidden
        tabIndex={-1}
      />
      <View
        style={[
          styles.wrap,
          { paddingBottom: keyboardOpen ? space.sm : Math.max(space.xxl, insets.bottom + space.sm) },
          { paddingTop: copy.icon ? overhang + space.md : keyboardOpen ? space.sm : space.xxl },
        ]}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.dialog,
            copy.icon ? { paddingTop: art - overhang + space.sm, paddingHorizontal: width < 360 ? space.lg : space.xl, paddingBottom: space.lg } : null,
            keyboardOpen && { gap: space.sm },
          ]}
          accessibilityViewIsModal
          accessibilityRole="none"
          role="dialog"
          aria-label={copy.title}
        >
          {copy.icon ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.float,
                { width: art, height: art, marginLeft: -art / 2, top: -overhang },
                {
                  opacity: enter,
                  transform: reduced ? undefined : [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
                },
              ]}
            >
              <View style={[styles.floatShadow, { width: art * 0.46, borderRadius: art }]} />
              <FeedbackIcon name={copy.icon} px={art} />
            </Animated.View>
          ) : null}
          <Text style={[styles.title, copy.icon ? styles.centered : null]} accessibilityRole="header">{copy.title}</Text>
          {copy.body || copy.children ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={{ gap: space.md }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {copy.body ? <Text style={[styles.body, copy.icon ? styles.centered : null]}>{copy.body}</Text> : null}
              {copy.children}
            </ScrollView>
          ) : null}
          <View style={{ gap: space.sm, marginTop: space.xs, flexShrink: 0 }}>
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
      </View>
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
  const keyboardOpen = useKeyboardOpen();
  const held = useRef({ title, children, footer });
  if (visible) held.current = { title, children, footer };
  const content = visible ? { title, children, footer } : held.current;

  return (
    <MotionModal visible={visible} kind="sheet" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false} aria-hidden tabIndex={-1} />
      <View
        style={[styles.sheetWrap, keyboardOpen && { paddingTop: 0 }]}
        pointerEvents="box-none"
      >
        <SafeAreaView edges={keyboardOpen ? [] : ['bottom']} style={[styles.sheet, keyboardOpen && { maxHeight: '100%' }]} accessibilityViewIsModal role="dialog" aria-label={content.title}>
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
    alignItems: 'center',
    paddingHorizontal: layout.pageInset,
    overflow: 'visible',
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
    overflow: 'visible',
  },
  float: {
    position: 'absolute',
    left: '50%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 2,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web'
      ? { filter: 'drop-shadow(0px 10px 14px rgba(22, 44, 32, 0.2))' }
      : {
          shadowColor: '#162C20',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.2,
          shadowRadius: 10,
        }),
  },
  floatShadow: {
    position: 'absolute',
    bottom: 4,
    height: 10,
    backgroundColor: 'rgba(22, 44, 32, 0.12)',
  },
  centered: { textAlign: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  title: { ...typography.section, minWidth: 0 },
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
