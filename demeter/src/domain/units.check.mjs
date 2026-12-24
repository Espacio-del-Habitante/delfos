import assert from 'node:assert/strict';

const TO_KG = { kg: 1, lb: 0.453592, g: 0.001, gr: 0.001 };
const TO_LT = { lt: 1, l: 1, ml: 0.001 };

function convertQty(qty, from, to) {
  const q = Number(qty);
  if (!Number.isFinite(q)) return null;
  const a = from === 'gr' ? 'g' : from === 'l' ? 'lt' : from;
  const b = to === 'gr' ? 'g' : to === 'l' ? 'lt' : to;
  if (a === b) return q;
  if (a in TO_KG && b in TO_KG) {
    const kg = q * TO_KG[a];
    return Math.round((kg / TO_KG[b]) * 1000) / 1000;
  }
  if (a in TO_LT && b in TO_LT) {
    const lt = q * TO_LT[a];
    return Math.round((lt / TO_LT[b]) * 1000) / 1000;
  }
  return null;
}

function unitPriceAs(total, qty, unit, asUnit) {
  const t = Number(total);
  const q = Number(qty);
  if (!Number.isFinite(t) || !Number.isFinite(q) || t <= 0 || q <= 0) return null;
  const converted = convertQty(q, unit, asUnit);
  if (converted == null || converted <= 0) {
    if (unit === asUnit) return Math.round(t / q);
    return null;
  }
  return Math.round(t / converted);
}

function coerceMassQty(qty, unit) {
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) return q;
  const u = unit === 'gr' ? 'g' : unit;
  if ((u === 'kg' || u === 'lb') && q >= 100) {
    return Math.round((q / 1000) * 1000) / 1000;
  }
  return Math.round(q * 1000) / 1000;
}

function suggestMassCoerce(qty, unit) {
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) return null;
  const u = unit === 'gr' ? 'g' : unit;
  if ((u !== 'kg' && u !== 'lb') || q < 100) return null;
  const to = coerceMassQty(q, u);
  if (to === q) return null;
  return { from: q, to };
}

function inferPackFromText(text) {
  const t = String(text || '');
  const m = t.match(
    /(?:x\s*|\*)?(\d+(?:[.,]\d+)?)\s*(kg|kilos?|g|gr|gramos?|lb|libras?|ml|mililitros?|lt|l|litros?)\b/i,
  );
  if (m) {
    const qty = Number(String(m[1]).replace(',', '.'));
    if (Number.isFinite(qty) && qty > 0) {
      let unit = m[2].toLowerCase();
      if (unit.startsWith('kilo') || unit === 'kg') unit = 'kg';
      else if (unit.startsWith('libra') || unit === 'lb') unit = 'lb';
      else if (unit.startsWith('mililitro') || unit === 'ml') unit = 'ml';
      else if (unit.startsWith('litro') || unit === 'lt' || unit === 'l') unit = 'lt';
      else unit = 'g';
      return { qty, unit };
    }
  }
  if (/\*?kilo\b/i.test(t)) return { qty: 1, unit: 'kg' };
  return null;
}

// 3 lb × 8000 → ~2667 / lb
assert.equal(unitPriceAs(8000, 3, 'lb', 'lb'), 2667);

// Éxito 5000 g por 30000 vs 1 lb a 3000
const exitoPerLb = unitPriceAs(30000, 5000, 'g', 'lb');
const minePerLb = unitPriceAs(3000, 1, 'lb', 'lb');
assert.ok(exitoPerLb != null && minePerLb != null);
assert.ok(exitoPerLb < minePerLb, 'pack grande debe salir más barato por libra');

assert.deepEqual(inferPackFromText('Arroz Diana 5000g'), { qty: 5000, unit: 'g' });
assert.deepEqual(inferPackFromText('Arroz x 5 kg'), { qty: 5, unit: 'kg' });
assert.deepEqual(inferPackFromText('Aceite 750 ml'), { qty: 750, unit: 'ml' });
assert.deepEqual(inferPackFromText('Leche 1.5 lt'), { qty: 1.5, unit: 'lt' });
assert.deepEqual(inferPackFromText('ACEITE MERCAMIO*5000ml SOYA'), { qty: 5000, unit: 'ml' });
assert.deepEqual(inferPackFromText('YOG MARQUETA*1800ml MELOCOTON'), {
  qty: 1800,
  unit: 'ml',
});
assert.deepEqual(inferPackFromText('C/CERDO LOMO*KILO'), { qty: 1, unit: 'kg' });
assert.equal(inferPackFromText('Sin peso'), null);

assert.equal(coerceMassQty(1530, 'kg'), 1.53);
assert.equal(coerceMassQty(1095, 'kg'), 1.095);
assert.equal(coerceMassQty(2.145, 'kg'), 2.145);
assert.equal(coerceMassQty(10, 'kg'), 10);
assert.equal(coerceMassQty(425, 'g'), 425);
assert.deepEqual(suggestMassCoerce(1530, 'kg'), { from: 1530, to: 1.53 });
assert.equal(suggestMassCoerce(2.145, 'kg'), null);
assert.equal(suggestMassCoerce(425, 'g'), null);

assert.equal(convertQty(1000, 'ml', 'lt'), 1);
assert.equal(convertQty(2, 'lt', 'ml'), 2000);
assert.equal(convertQty(1, 'lb', 'ml'), null);

// Por unidad: 8500/lb × 2.5 lb → total
const rate = 8500;
assert.equal(Math.round(rate * 2.5), 21250);

console.log('units.check ok');
