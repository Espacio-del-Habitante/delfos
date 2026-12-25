import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./theme.ts', import.meta.url), 'utf8');
const expected = {
  primary: '#1C754C',
  primaryDark: '#145A3C',
  brandSecondary: '#4D9C32',
  bg: '#F2F5F3',
  surface: '#FCFDFC',
  text: '#17251E',
  muted: '#67776E',
  border: '#E4ECE7',
  errorBg: '#FAE7E1',
  errorText: '#9B362E',
};

for (const [key, value] of Object.entries(expected)) {
  assert.match(src, new RegExp(`${key}: '${value}'`));
}

console.log('theme.check ok');
