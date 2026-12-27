import assert from 'node:assert/strict';

import { friendlyError } from './appError.ts';

assert.match(friendlyError(new Error('Failed to fetch')), /conexión|red|dirección/i);
assert.doesNotMatch(friendlyError(new Error('Failed to fetch')), /Ajustes/);
assert.match(friendlyError(new Error('timeout')), /demoró|Inténtalo/i);
assert.equal(friendlyError(new Error('El carrito está vacío')), 'El carrito está vacío');
assert.equal(friendlyError(new Error('TypeError: boom')), 'No pudimos completar eso. Inténtalo de nuevo.');

const fallback = 'No pudimos completar eso. Inténtalo de nuevo.';
for (const error of ['AI unavailable', 'No valid recipes', 'invalid', 'search HTTP 429', new TypeError("Cannot read properties of undefined"), 'demeter_mercado_v1']) {
  assert.equal(friendlyError(error), fallback);
}
assert.match(friendlyError(new Error('offline')), /conexión/);
assert.match(friendlyError(new Error('Ese backup vino vacío')), /copia de seguridad/);
assert.match(friendlyError(new Error('QuotaExceededError')), /espacio/);
assert.equal(friendlyError(new Error('Escribe un número entero de porciones entre 1 y 100.')), 'Escribe un número entero de porciones entre 1 y 100.');

console.log('appError.check ok');
