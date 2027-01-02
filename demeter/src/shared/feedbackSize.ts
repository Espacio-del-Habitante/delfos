import type { AlertTone } from './alerts';

export type FeedbackName =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'cart-added'
  | 'purchase-saved'
  | 'receipt-diff'
  | 'expiry'
  | 'budget'
  | 'budget-exceeded'
  | 'offline'
  | 'backup'
  | 'delete'
  | 'empty-search'
  | 'ai-assistant'
  | 'processing'
  | 'logout';

export type FeedbackSize = 'toast' | 'alert' | 'dialog' | 'empty';

/** Toast 28–36, alerta y diálogo 48–64, vacío 72–96. */
export const FEEDBACK_PX: Record<FeedbackSize, number> = {
  toast: 32,
  alert: 48,
  dialog: 56,
  empty: 80,
};

/** Ilustración flotante del diálogo: 80 dp en pantallas chicas, 96 dp en el resto. El 40 % sobresale de la tarjeta. */
export const FLOAT_ILLUSTRATION = { min: 80, max: 96, overhang: 0.4 } as const;

export function floatIllustrationSize(width: number, height: number) {
  return width < 360 || height < 640 ? FLOAT_ILLUSTRATION.min : FLOAT_ILLUSTRATION.max;
}

/** El tono info del aviso global ya se mostraba con una marca de listo. */
export const TONE_ICON: Record<AlertTone, FeedbackName> = {
  info: 'success',
  warn: 'warning',
  error: 'error',
};
