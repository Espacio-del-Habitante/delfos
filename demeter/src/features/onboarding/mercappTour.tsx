import type { TourStep } from '@wrack/react-native-tour-guide';
import { createTheme } from '@wrack/react-native-tour-guide';
import type { BottomNavId } from '../../shared/BottomNav';
import { colors, radius } from '../../shared/theme';
import { MercappTooltip } from './MercappTooltip';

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
    enablePulse: true,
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
  nextButtonText: 'Siguiente',
  prevButtonText: 'Atrás',
  skipButtonText: 'Omitir',
  doneButtonText: '¡Vamos!',
  renderTooltip: (props: Parameters<typeof MercappTooltip>[0]) => (
    <MercappTooltip {...props} />
  ),
};

export function buildMercappTourSteps(go: (tab: BottomNavId) => void): TourStep[] {
  return [
    {
      id: 'welcome',
      targetId: 'tour-brand',
      title: 'Hola',
      description: 'Esto es MercApp: tu asistente de mercado. Te muestro lo esencial en un minutito.',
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
      title: 'El carrito',
      description: 'Toca Empezar y anota con el micrófono o el teclado. El total se actualiza solo.',
      targetStyle: { borderRadius: 999 },
      tooltipPosition: 'bottom',
    },
    {
      id: 'nav-recetas',
      targetId: 'tour-nav-recetas',
      title: 'Recetas',
      description: 'Con lo del carrito te sugerimos qué cocinar, cuando tú lo pidas.',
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
      title: 'Historial',
      description: 'Cada compra que cierras queda aquí, lista para revisarla cuando quieras.',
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
      title: 'Estadísticas',
      description: 'Mira en qué se te va la plata: carnes, harinas y lo demás.',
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
      title: 'Personalizar',
      description: 'Elige qué quieres ver: en qué gastaste, el gasto del mes o tu mercado habitual.',
      targetStyle: { borderRadius: 999 },
      tooltipPosition: 'bottom',
    },
    {
      id: 'nav-ajustes',
      targetId: 'tour-nav-ajustes',
      title: 'Ajustes',
      description: 'Presupuesto, tipo de compra, ayuda automática y copia de seguridad. Tus datos se quedan en el teléfono.',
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
      title: 'Listo',
      description: 'Prueba dictar “pollo 25 mil”. Si te pasas del presupuesto, te avisamos sin juicio.',
      targetStyle: { borderRadius: 16 },
      tooltipPosition: 'bottom',
      before: async () => {
        go('mercado');
        await wait(360);
      },
    },
  ];
}
