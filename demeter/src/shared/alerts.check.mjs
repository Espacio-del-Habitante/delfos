import assert from 'node:assert/strict';
import { hideAlert, showAlert, subscribeAlerts } from './alerts.ts';

const seen = [];
const stop = subscribeAlerts((alert) => seen.push(alert));

showAlert('  Mercado abierto  ');
assert.equal(seen.at(-1)?.message, 'Mercado abierto');
assert.equal(seen.at(-1)?.tone, 'info');

const first = seen.at(-1).id;
showAlert('No entendí', 'warn');
assert.equal(seen.at(-1)?.tone, 'warn');
hideAlert(first);
assert.equal(seen.at(-1)?.message, 'No entendí');

hideAlert();
assert.equal(seen.at(-1), null);

showAlert('   ');
assert.equal(seen.at(-1), null);

stop();
console.log('alerts.check ok');
