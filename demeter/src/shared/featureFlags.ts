/**
 * Feature flags de producto — compile-time (cambia y rebuild).
 * v1 tienda: sync Delfos apagado hasta probarlo bien.
 */
export type FeatureFlag = 'delfosSync';

export const FEATURES: Record<FeatureFlag, boolean> = {
  /** Enviar mercados cerrados a Delfos (Historial / Ajustes). */
  delfosSync: false,
};

export function featureEnabled(flag: FeatureFlag): boolean {
  return FEATURES[flag] === true;
}
