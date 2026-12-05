import assert from 'node:assert/strict';

function normalizeQty(n) {
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 1000) / 1000;
}

function sanitizeQtyTyping(text) {
  let out = '';
  let seenSep = false;
  for (const ch of String(text)) {
    if (ch >= '0' && ch <= '9') {
      out += ch;
      continue;
    }
    if ((ch === '.' || ch === ',') && !seenSep) {
      seenSep = true;
      out += ch;
    }
  }
  return out;
}

assert.equal(sanitizeQtyTyping('1,'), '1,');
assert.equal(sanitizeQtyTyping('0.'), '0.');
assert.equal(sanitizeQtyTyping('1.5'), '1.5');
assert.equal(sanitizeQtyTyping('1,25'), '1,25');
assert.equal(sanitizeQtyTyping('1.2.3'), '1.23');
assert.equal(normalizeQty(0.5), 0.5);
assert.equal(normalizeQty(1.2345), 1.235);
assert.equal(normalizeQty(0), null);

// Mid-type should NOT coerce to integer via Number+String
const mid = sanitizeQtyTyping('1,');
assert.notEqual(String(Number(mid.replace(',', '.'))), mid);

console.log('qtyDecimal.check ok');
