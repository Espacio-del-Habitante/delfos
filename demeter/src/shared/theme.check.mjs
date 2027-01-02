import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return { url: 'data:text/javascript,export {}', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { colors, tokens, layout, radius, space, typography, tones } = await import('./theme.ts');
assert.equal(colors.primary, '#087646');
assert.equal(colors.plan, '#6135C5');
assert.equal(colors.compare, '#FFDE21');
assert.equal(colors.expiryAccent, '#D24E58');
assert.equal(colors.text, '#333C37');
assert.equal(colors.title, '#55615B');
assert.equal(typography.title.color, colors.title);
assert.equal(typography.section.color, colors.title);
assert.equal(colors.secondary, '#454F49');
assert.equal(colors.bg, '#F4F5F4');
assert.equal(colors.surface, '#FFFFFF');
assert.equal(layout.primaryButtonHeight, 53);
assert.ok(layout.minTouchTarget >= 44);
assert.equal(radius.pill, 999);
assert.equal(space.lg, 16);
assert.deepEqual(typography.heroAmount.fontVariant, ['tabular-nums']);

function luminance(hex) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const pairs = Object.values(tones).flatMap((t) => [
  [t.foreground, t.background],
  [t.secondary, t.background],
]);
pairs.push(
  [colors.text, colors.bg],
  [colors.title, colors.bg],
  [colors.title, colors.surface],
  [colors.secondary, colors.bg],
  [colors.placeholder, colors.surface],
  [colors.disabledText, colors.disabledSurface],
  [colors.errorText, colors.errorBg],
  [colors.primary, colors.primarySoft],
  [colors.plan, colors.bg],
);
for (const [fg, bg] of pairs) {
  assert.ok(contrast(fg, bg) >= tokens.accessibility.minNormalTextContrast,
    `Contraste insuficiente: ${fg} sobre ${bg}: ${contrast(fg, bg).toFixed(2)}`);
}

const catalog = JSON.parse(readFileSync(new URL('../../assets/catalog.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('./assets.tsx', import.meta.url), 'utf8');
assert.equal(Object.keys(catalog.illustrations).length, 12);
assert.equal(Object.keys(catalog.account).length, 12);
for (const [name, entry] of Object.entries(catalog.account)) {
  assert.ok(existsSync(new URL(`../../${entry.png}`, import.meta.url)), `${name}: falta ${entry.png}`);
  assert.ok(source.includes(`require('../../${entry.png}')`), `${name}: no registrado ${entry.png}`);
}
for (const [name, entry] of [...Object.entries(catalog.illustrations), ...Object.entries(catalog.brand)]) {
  for (const key of ['png', 'webp', 'webp256', 'smallPng']) {
    if (!entry[key]) continue;
    assert.ok(existsSync(new URL(`../../${entry[key]}`, import.meta.url)), `${name}: falta ${entry[key]}`);
    assert.ok(source.includes(`require('../../${entry[key]}')`), `${name}: no registrado ${entry[key]}`);
  }
}
const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')).expo;
for (const path of [app.icon, app.web.favicon, app.android.adaptiveIcon.foregroundImage,
  app.android.adaptiveIcon.backgroundImage, app.android.adaptiveIcon.monochromeImage]) {
  assert.ok(existsSync(new URL(`../../${path}`, import.meta.url)), `Falta ${path}`);
}

console.log('theme.check ok');
