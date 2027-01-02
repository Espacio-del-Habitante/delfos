import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountInitials, householdRoleLabel } from './account.ts';

assert.equal(accountInitials('Ana Video'), 'AV');
assert.equal(accountInitials('Ana'), 'AN');
assert.equal(accountInitials(''), 'M');
assert.equal(householdRoleLabel('owner'), 'Propietario');
assert.equal(householdRoleLabel('member'), 'Miembro');
assert.equal(householdRoleLabel(null), '');
assert.equal(accountInitials('María Fernanda López Castillo'), 'MF');
const long = 'Nombre muy largo que no debe perder las iniciales del perfil';
assert.equal(accountInitials(long).length, 2);

const icons = [
  'profile',
  'household',
  'household-members',
  'invitation',
  'personal-info',
  'preferences',
  'security',
  'device-sync',
  'notifications',
  'support',
  'logout',
  'household-created',
];
for (const name of icons) {
  const file = readFileSync(new URL(`../../../assets/3d/account/${name}.png`, import.meta.url));
  assert.equal(file.subarray(1, 4).toString(), 'PNG');
  assert.equal(file.readUInt32BE(16), 320);
  assert.equal(file.readUInt32BE(20), 320);
  assert.equal(file[25], 6);
}

console.log('account copy ok');
