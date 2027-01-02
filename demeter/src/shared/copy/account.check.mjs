import assert from 'node:assert/strict';
import { accountInitials, householdRoleLabel } from './account.ts';

assert.equal(accountInitials('Ana Video'), 'AV');
assert.equal(accountInitials('Ana'), 'AN');
assert.equal(accountInitials(''), 'M');
assert.equal(householdRoleLabel('owner'), 'Propietario');
assert.equal(householdRoleLabel('member'), 'Miembro');
assert.equal(householdRoleLabel(null), '');

console.log('account copy ok');
