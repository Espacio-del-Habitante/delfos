import type { TourStep } from '@wrack/react-native-tour-guide';
import { createTheme } from '@wrack/react-native-tour-guide';
import type { BottomNavId } from '../../shared/BottomNav';
import { colors, radius } from '../../shared/theme';
import { MercappTooltip } from './MercappTooltip';
import { onboardingCopy } from '../../shared/copy/onboarding';

/** v3: flecha del tooltip + card centrada en el logo. */
export const MERCAPP_TOUR_ID = 'mercapp-welcome-v3';

export const mercappTourTheme = createTheme({
  tooltipStyles: {
    backgroundColor: colors.surface,
    titleColor: colors.text,
    descriptionColor: colors.muted,
    buttonTextColor: colors.surface,
    primaryButtonColor: colors.primary,
    secondaryButtonColor: colors.surface,
    skipButtonColor: colors.muted,
    borderRadius: radius.hero,
  },
  spotlightStyles: {
    overlayColor: colors.text,
    overlayOpacity: 0.78,
    enablePulse: false,
    pulseColor: colors.brandSecondary,
    pulseWidth: 2,
    pulseDuration: 1600,
  },
});

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export const mercappTourConfig = {
  tourId: MERCAPP_TOUR_ID,
  ...mercappTourTheme,
  motion: 'morph' as const,
  showProgressDots: false,
  showStepCounter: false,
  tooltipWidth: 312,
  tooltipOffset: 18,
  nextButtonText: onboardingCopy.next,
  prevButtonText: onboardingCopy.prev,
  skipButtonText: onboardingCopy.skip,
  doneButtonText: onboardingCopy.done,
  renderTooltip: (props: Parameters<typeof MercappTooltip>[0]) => (
    <MercappTooltip {...props} />
  ),
};

export function buildMercappTourSteps(go: (tab: BottomNavId) => void): TourStep[] {
  return [
    {
      id: 'welcome',
      targetId: 'tour-brand',
      title: onboardingCopy.steps.welcome.title,
      description: onboardingCopy.steps.welcome.description,
      targetStyle: { borderRadius: 16 },
      tooltipPosition: 'bottom',
      before: async () => {
        go('mercado');
        await wait(320);
      },
    },
    {
      id: 'carrito',
      targetId: 'tour-start',
      title: onboardingCopy.steps.carrito.title,
      description: onboardingCopy.steps.carrito.description,
      targetStyle: { borderRadius: 999 },
      tooltipPosition: 'bottom',
    },
    {
      id: 'nav-recetas',
      targetId: 'tour-nav-recetas',
      title: onboardingCopy.steps['nav-recetas'].title,
      description: onboardingCopy.steps['nav-recetas'].description,
      targetStyle: { borderRadius: 22 },
      tooltipPosition: 'top',
      before: async () => {
        go('recetas');
        await wait(360);
      },
    },
    {
      id: 'nav-historial',
      targetId: 'tour-nav-historial',
      title: onboardingCopy.steps['nav-historial'].title,
      description: onboardingCopy.steps['nav-historial'].description,
      targetStyle: { borderRadius: 22 },
      tooltipPosition: 'top',
      before: async () => {
        go('historial');
        await wait(360);
      },
    },
    {
      id: 'nav-stats',
      targetId: 'tour-nav-stats',
      title: onboardingCopy.steps['nav-stats'].title,
      description: onboardingCopy.steps['nav-stats'].description,
      targetStyle: { borderRadius: 22 },
      tooltipPosition: 'top',
      before: async () => {
        go('stats');
        await wait(360);
      },
    },
    {
      id: 'gadgets',
      targetId: 'tour-gadgets',
      title: onboardingCopy.steps.gadgets.title,
      description: onboardingCopy.steps.gadgets.description,
      targetStyle: { borderRadius: 999 },
      tooltipPosition: 'bottom',
    },
    {
      id: 'nav-ajustes',
      targetId: 'tour-nav-ajustes',
      title: onboardingCopy.steps['nav-ajustes'].title,
      description: onboardingCopy.steps['nav-ajustes'].description,
      targetStyle: { borderRadius: 22 },
      tooltipPosition: 'top',
      before: async () => {
        go('ajustes');
        await wait(360);
      },
    },
    {
      id: 'done',
      targetId: 'tour-brand',
      title: onboardingCopy.steps.done.title,
      description: onboardingCopy.steps.done.description,
      targetStyle: { borderRadius: 16 },
      tooltipPosition: 'bottom',
      before: async () => {
        go('mercado');
        await wait(360);
      },
    },
  ];
}
