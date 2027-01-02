import assert from 'node:assert/strict';
import { FEEDBACK_PX, FLOAT_ILLUSTRATION, TONE_ICON, floatIllustrationSize } from './feedbackSize.ts';
import { askConfirm, settleConfirm, subscribeConfirm } from './confirm.ts';
import { hideAlert, showAlert, subscribeAlerts } from './alerts.ts';

assert.ok(FEEDBACK_PX.toast >= 28 && FEEDBACK_PX.toast <= 36);
assert.ok(FEEDBACK_PX.alert >= 48 && FEEDBACK_PX.alert <= 64);
assert.ok(FEEDBACK_PX.dialog >= 48 && FEEDBACK_PX.dialog <= 64);
assert.ok(FEEDBACK_PX.empty >= 72 && FEEDBACK_PX.empty <= 96);
assert.equal(FLOAT_ILLUSTRATION.overhang, 0.4);
assert.equal(floatIllustrationSize(320, 568), 80);
assert.equal(floatIllustrationSize(390, 844), 96);
assert.ok(floatIllustrationSize(320, 720) >= 80 && floatIllustrationSize(430, 932) <= 96);
assert.equal(TONE_ICON.info, 'success');
assert.equal(TONE_ICON.warn, 'warning');
assert.equal(TONE_ICON.error, 'error');

const alerts = [];
const stopAlerts = subscribeAlerts((alert) => alerts.push(alert));
showAlert('Agregué leche', 'info', 'cart-added');
assert.equal(alerts.at(-1)?.icon, 'cart-added');
hideAlert();
stopAlerts();

const seen = [];
const stop = subscribeConfirm((request) => seen.push(request));
const first = askConfirm({
  title: 'Quitar producto',
  message: '¿Quitar café?',
  confirmLabel: 'Quitar',
  cancelLabel: 'Cancelar',
  destructive: true,
  icon: 'delete',
});
assert.equal(seen.at(-1)?.icon, 'delete');
const second = askConfirm({
  title: 'Confirmar',
  message: '¿Anular?',
  confirmLabel: 'Sí',
  cancelLabel: 'Cancelar',
});
assert.equal(await first, false);
settleConfirm(true);
assert.equal(await second, true);
assert.equal(seen.at(-1), null);
stop();
console.log('feedback.check ok');
