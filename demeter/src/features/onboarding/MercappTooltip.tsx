import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import type { TooltipProps } from '@wrack/react-native-tour-guide';
import { colors, fonts, layout, radius, shadow, space, typography } from '../../shared/theme';
import { BrandLogo, Illustration, type IllustrationName } from '../../shared/assets';
import { useReducedMotion } from '../../shared/modalMotion';
import { onboardingCopy } from '../../shared/copy/onboarding';

const CARD_W = 312;
const CARD_W_NARROW = 268;
const ARROW = 14;
const GAP = 8;

/** Extrae emoji inicial del título si viene embebido. */
function splitEmoji(title?: string) {
  const t = String(title || '').trim();
  const m = t.match(
    /^(\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)\s*(.*)$/u,
  );
  if (m) return { emoji: m[1], rest: m[2] || t };
  return { emoji: '', rest: t };
}

const TOUR_ILLUSTRATIONS: Record<string, IllustrationName> = {
  'El carrito': 'proponer-mercado',
  Recetas: 'recetas',
  Historial: 'historial',
  Estadísticas: 'inflacion-personal',
  Personalizar: 'preferencias',
  Ajustes: 'presupuesto',
  Listo: 'propuesta-lista',
};

/**
 * Tooltip MercApp: card anclada al target, centrada bajo/sobre el foco,
 * con “poquito” (flecha) apuntando al elemento.
 */
export function MercappTooltip({
  title,
  description,
  position,
  tooltipPosition: tipPos = 'auto',
  currentStep,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
  targetHeight = 0,
  targetWidth = 0,
  screenWidth = 0,
  screenHeight = 0,
  insets = { top: 0, bottom: 0, left: 0, right: 0 },
  hideNextButton,
  hidePrevButton,
  hideSkipButton,
  nextDisabled,
  isLastStep,
  config,
}: TooltipProps) {
  const win = useWindowDimensions();
  const reduced = useReducedMotion();
  const W = screenWidth || win.width;
  const H = screenHeight || win.height;
  const { emoji, rest } = splitEmoji(title);
  const [cardH, setCardH] = useState(236);

  const targetTop = position.y;
  const targetBottom = position.y + targetHeight;
  const targetMidX = position.x + targetWidth / 2;
  const targetMidY = targetTop + targetHeight / 2;
  const safeTop = insets.top + 12;
  const safeBottom = H - insets.bottom - 12;

  let placeBelow: boolean;
  if (tipPos === 'bottom') placeBelow = true;
  else if (tipPos === 'top') placeBelow = false;
  else if (targetMidY > H * 0.58) placeBelow = false;
  else if (targetMidY < H * 0.32) placeBelow = true;
  else placeBelow = safeBottom - targetBottom >= targetTop - safeTop;

  // Ancla horizontal al target. Logo a la izquierda → card más angosta
  // y sesgada para sentarse bajo el branding, no al centro de la pantalla.
  const nearLeft = targetMidX < W * 0.4;
  const nearRight = targetMidX > W * 0.6;
  const width = Math.min(nearLeft || nearRight ? CARD_W_NARROW + 28 : CARD_W, W - 24);
  const anchor = nearLeft ? 0.28 : nearRight ? 0.72 : 0.5;
  let cardLeft = targetMidX - width * anchor;
  cardLeft = Math.max(12, Math.min(cardLeft, W - width - 12));

  let cardTop: number;
  if (placeBelow) {
    cardTop = targetBottom + GAP + ARROW;
    if (cardTop + cardH > safeBottom) {
      cardTop = Math.max(safeTop + ARROW, safeBottom - cardH);
    }
  } else {
    cardTop = targetTop - GAP - ARROW - cardH;
    if (cardTop < safeTop) {
      cardTop = safeTop;
    }
  }

  // Poquito alineado al centro del target.
  let arrowLeft = targetMidX - cardLeft - ARROW;
  arrowLeft = Math.max(18, Math.min(arrowLeft, width - 18 - ARROW * 2));

  const stepNum = Math.min(totalSteps, Math.max(1, currentStep + 1));
  const isLast = isLastStep || stepNum >= totalSteps;
  const nextLabel = isLast
    ? config?.doneButtonText || onboardingCopy.finished
    : config?.nextButtonText || onboardingCopy.next;
  const prevLabel = config?.prevButtonText || onboardingCopy.prev;
  const skipLabel = config?.skipButtonText || onboardingCopy.skip;
  const progress = stepNum / Math.max(totalSteps, 1);

  function onCardLayout(e: LayoutChangeEvent) {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - cardH) > 2) setCardH(h);
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.layer, { width: W, height: H }]}
      accessibilityViewIsModal
    >
      <View
        onLayout={onCardLayout}
        style={[styles.card, { left: cardLeft, top: cardTop, width }]}
      >
        {/* Poquito / caret hacia el target */}
        {placeBelow ? (
          <View style={[styles.arrowUp, { left: arrowLeft }]} />
        ) : (
          <View style={[styles.arrowDown, { left: arrowLeft }]} />
        )}

        {!hideSkipButton && (
          <Pressable
            onPress={onSkip}
            hitSlop={10}
            style={({ pressed }) => [styles.skip, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
          >
            <Text style={styles.skipTxt}>{skipLabel}</Text>
          </Pressable>
        )}

        <View style={styles.emojiWrap}>
          {emoji ? (
            <Text style={styles.emoji}>{emoji}</Text>
          ) : rest === 'Hola' ? (
            <BrandLogo width={148} />
          ) : TOUR_ILLUSTRATIONS[rest] && win.height >= 600 ? (
            <Illustration name={TOUR_ILLUSTRATIONS[rest]} size={72} />
          ) : null}
        </View>

        <Text style={styles.title}>{rest}</Text>
        {!!description && <Text style={styles.body}>{description}</Text>}

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.max(progress * 100, 8)}%` as `${number}%` }]} />
        </View>
        <Text style={styles.counter}>
          {onboardingCopy.progress(stepNum, totalSteps)}
        </Text>

        <View style={styles.actions}>
          {!hidePrevButton && stepNum > 1 && (
            <Pressable
              onPress={onPrev}
              style={({ pressed }) => [styles.btnGhost, pressed && (reduced ? styles.btnReduced : styles.btnPressed)]}
              accessibilityRole="button"
              accessibilityLabel={prevLabel}
            >
              <Text style={styles.btnGhostTxt}>{prevLabel}</Text>
            </Pressable>
          )}
          {!hideNextButton && (
            <Pressable
              onPress={onNext}
              disabled={nextDisabled}
              style={({ pressed }) => [
                styles.btnPrimary,
                nextDisabled && styles.btnDisabled,
                pressed && !nextDisabled && (reduced ? styles.btnReduced : styles.btnPressed),
                { flex: 1 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={nextLabel}
            >
              <Text style={styles.btnPrimaryTxt}>{nextLabel}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    zIndex: 10001,
  },
  card: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderRadius: radius.hero,
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floatingNav,
  },
  arrowUp: {
    position: 'absolute',
    top: -ARROW + 1,
    width: 0,
    height: 0,
    borderStyle: 'solid',
    borderLeftWidth: ARROW,
    borderRightWidth: ARROW,
    borderBottomWidth: ARROW,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: colors.surface,
  },
  arrowDown: {
    position: 'absolute',
    bottom: -ARROW + 1,
    width: 0,
    height: 0,
    borderStyle: 'solid',
    borderLeftWidth: ARROW,
    borderRightWidth: ARROW,
    borderTopWidth: ARROW,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.surface,
  },
  skip: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    zIndex: 2,
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  skipTxt: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.muted,
  },
  emojiWrap: {
    alignSelf: 'center',
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    marginTop: space.section,
  },
  emoji: { fontSize: 28 },
  title: {
    ...typography.section,
    textAlign: 'center',
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  body: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginBottom: 6,
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  counter: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  btnPrimary: {
    minHeight: layout.primaryButtonHeight,
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  btnPrimaryTxt: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: 15,
  },
  btnGhost: {
    minHeight: layout.minTouchTarget,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  btnGhostTxt: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: 14,
  },
  btnPressed: { transform: [{ scale: 0.97 }] },
  btnReduced: { opacity: 0.8 },
  btnDisabled: { backgroundColor: colors.disabledSurface },
});
