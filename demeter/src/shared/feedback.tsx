import { Image, StyleSheet, View } from 'react-native';
import { FEEDBACK_PX, type FeedbackName, type FeedbackSize } from './feedbackSize';

export type { FeedbackName, FeedbackSize } from './feedbackSize';
export { FEEDBACK_PX, TONE_ICON } from './feedbackSize';

/** Iconos auxiliares 3D. PNG local, 320 px, fondo transparente. */
const feedbackIcons: Record<FeedbackName, number> = {
  success: require('../../assets/3d/feedback/success.png'),
  error: require('../../assets/3d/feedback/error.png'),
  warning: require('../../assets/3d/feedback/warning.png'),
  info: require('../../assets/3d/feedback/info.png'),
  'cart-added': require('../../assets/3d/feedback/cart-added.png'),
  'purchase-saved': require('../../assets/3d/feedback/purchase-saved.png'),
  'receipt-diff': require('../../assets/3d/feedback/receipt-diff.png'),
  expiry: require('../../assets/3d/feedback/expiry.png'),
  budget: require('../../assets/3d/feedback/budget.png'),
  'budget-exceeded': require('../../assets/3d/feedback/budget-exceeded.png'),
  offline: require('../../assets/3d/feedback/offline.png'),
  backup: require('../../assets/3d/feedback/backup.png'),
  delete: require('../../assets/3d/feedback/delete.png'),
  'empty-search': require('../../assets/3d/feedback/empty-search.png'),
  'ai-assistant': require('../../assets/3d/feedback/ai-assistant.png'),
  processing: require('../../assets/3d/feedback/processing.png'),
  logout: require('../../assets/3d/account/logout.png'),
};

/** Decorativo: el mensaje de al lado comunica el estado. */
export function FeedbackIcon({ name, size, px: pxOverride }: { name: FeedbackName; size?: FeedbackSize; px?: number }) {
  const px = pxOverride ?? FEEDBACK_PX[size || 'dialog'];
  return (
    <View style={[styles.box, { width: px, height: px }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Image
        source={feedbackIcons[name]}
        resizeMode="contain"
        fadeDuration={0}
        accessibilityIgnoresInvertColors
        style={{ width: px, height: px }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexShrink: 0, backgroundColor: 'transparent' },
});
