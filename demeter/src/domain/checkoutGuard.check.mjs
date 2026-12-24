import assert from 'node:assert/strict';

const TICKET_GAP_ABS = 10_000;
const TICKET_GAP_PCT = 0.03;

function ticketCartDiff(ticket, cart) {
  const t = Number(ticket);
  const c = Number(cart) || 0;
  if (!Number.isFinite(t) || t <= 0) return null;
  return t - c;
}

function ticketGapRisky(ticket, cart) {
  const diff = ticketCartDiff(ticket, cart);
  if (diff == null) return false;
  const abs = Math.abs(diff);
  const c = Math.max(0, Number(cart) || 0);
  return abs >= TICKET_GAP_ABS || (c > 0 && abs >= c * TICKET_GAP_PCT);
}

assert.equal(ticketGapRisky(null, 100000), false);
assert.equal(ticketGapRisky(651960, 532673), true); // hueco 1ª prueba
assert.equal(ticketGapRisky(100500, 100000), false); // $500 < 10k y < 3%
assert.equal(ticketGapRisky(104000, 100000), true); // 4% 
assert.equal(ticketCartDiff(651960, 532673), 119287);

console.log('checkoutGuard.check ok');
