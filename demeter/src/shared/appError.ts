/** Traduce errores técnicos a copy de app (nunca “Failed to fetch” crudo). */

export function friendlyError(
  err: unknown,
  fallback = 'No pudimos completar eso. Inténtalo de nuevo.',
): string {
  const msg = String(
    err && typeof err === 'object' && 'message' in err
      ? (err as { message?: unknown }).message
      : err || '',
  ).trim();

  if (!msg) return fallback;

  const translated: Record<string, string> = {
    'Ese backup vino vacío': 'La copia de seguridad está vacía. Elige otro archivo.',
    'Ese backup no trae datos': 'La copia de seguridad no tiene datos. Elige otro archivo.',
    'Ese archivo no parece un backup de MercApp': 'Ese archivo no es una copia de seguridad de MercApp.',
    'Ese backup trae mercados inválidos': 'La copia de seguridad tiene compras con datos incorrectos. Tus compras actuales se conservaron.',
    'El sync con Delfos viene en una próxima versión': 'Todavía no puedes sincronizar tus compras con Delfos.',
    'Pon la URL de Delfos en Ajustes': 'Escribe la dirección de Delfos en Ajustes.',
  };
  if (Object.prototype.hasOwnProperty.call(translated, msg)) return translated[msg];

  if (/quotaexceeded|quota exceeded|exceeded the quota/i.test(msg)) {
    return 'No hay espacio suficiente para guardar. Libera espacio en tu dispositivo e inténtalo de nuevo.';
  }
  if (/offline|failed to fetch|network request failed|load failed|net::|econnrefused|cors/i.test(msg)) {
    return 'No hay conexión con el servicio. Revisa tu red o la dirección del servicio. Tus compras siguen guardadas en este teléfono.';
  }
  if (/timeout|timed out|aborted/i.test(msg)) {
    return 'Se demoró demasiado. Inténtalo de nuevo.';
  }
  if (/api key|falta api|unauthorized|401/i.test(msg)) {
    return 'Falta la clave de acceso o no es válida. Revísala en Ajustes.';
  }
  if (/403|forbidden/i.test(msg)) {
    return 'El servicio no dio permiso. Revisa la configuración en Ajustes.';
  }
  if (/404|not found/i.test(msg)) {
    return 'No encontramos esa información. Inténtalo de nuevo.';
  }
  if (/5\d\d|internal server|bad gateway/i.test(msg)) {
    return 'El servicio no respondió bien. Inténtalo en un rato.';
  }
  if (/json|unexpected token|syntaxerror/i.test(msg)) {
    return 'La respuesta no se pudo leer. Inténtalo de nuevo.';
  }

  // Conserva los mensajes comprensibles y oculta detalles internos.
  if (
    msg.length <= 140 &&
    !/^[A-Za-z]+Error\b/.test(msg) &&
    !/\b(HTTP|undefined|null|NaN|qty|closed|open|invalid|cannot|can't|failed|failure|exception|stack|undefined|internal|unavailable|not valid|no valid|busy|cancelled|changed|conflict)\b/i.test(msg) &&
    !/\b[a-z][a-z0-9]*_[a-z0-9_]+\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(msg) &&
    !(err instanceof TypeError || err instanceof ReferenceError || err instanceof RangeError)
  ) {
    return msg;
  }

  return fallback;
}

export function friendlyNotice(kind: 'ai-fallback' | 'empty-cart' | 'offline-ok'): string {
  if (kind === 'ai-fallback') return 'La ayuda automática no respondió. Te dejamos ideas caseras.';
  if (kind === 'empty-cart') return 'Primero agrega productos al carrito y luego pide ideas.';
  return 'Sin conexión. Puedes seguir registrando el mercado en este teléfono.';
}
