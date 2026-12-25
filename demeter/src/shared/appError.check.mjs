import assert from 'node:assert/strict';

function friendlyError(err, fallback = 'No pudimos completar eso. Inténtalo de nuevo.') {
  const msg = String(err && typeof err === 'object' && 'message' in err ? err.message : err || '').trim();
  if (!msg) return fallback;
  if (/failed to fetch|network request failed|load failed|net::|econnrefused|cors/i.test(msg)) {
    return 'No hay conexión con el servicio. Revisa tu red o la dirección del servicio. Tus compras siguen guardadas en este teléfono.';
  }
  if (/timeout|timed out|aborted/i.test(msg)) {
    return 'Se demoró demasiado. Inténtalo de nuevo.';
  }
  if (msg.length <= 140 && !/^[A-Za-z]+Error\b/.test(msg) && !/^HTTP\s*\d/i.test(msg)) {
    return msg;
  }
  return fallback;
}

assert.match(friendlyError(new Error('Failed to fetch')), /conexión|red|dirección/i);
assert.doesNotMatch(friendlyError(new Error('Failed to fetch')), /Ajustes/);
assert.match(friendlyError(new Error('timeout')), /demoró|Inténtalo/i);
assert.equal(friendlyError(new Error('El carrito está vacío')), 'El carrito está vacío');
assert.equal(friendlyError(new Error('TypeError: boom')), 'No pudimos completar eso. Inténtalo de nuevo.');

console.log('appError.check ok');
