import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync(new URL('./migrations/20270102120000_mercapp_identity_households.sql', import.meta.url), 'utf8');
const seed = fs.readFileSync(new URL('./seed/dev_identity.sql', import.meta.url), 'utf8');
const sql = migration.replace(/--.*$/gm, '');

assert.match(seed, /No ejecutar en el proyecto compartido/);
assert.doesNotMatch(sql, /on\s+auth\.users/i);
assert.doesNotMatch(sql, /grant\s+.+\s+to\s+anon/i);
assert.match(sql, /enable row level security/);
assert.match(sql, /force row level security/);
assert.match(sql, /security definer/);
assert.match(sql, /set search_path = ''/);
assert.match(sql, /\(select auth\.uid\(\)\)/);
assert.match(sql, /bootstrap_account/);
assert.match(sql, /pg_advisory_xact_lock/);
assert.match(sql, /last owner/);
assert.match(sql, /with check/);
for (const table of ['profiles', 'households', 'household_members']) {
  assert.match(sql, new RegExp(`create table mercapp\\.${table}`));
  assert.match(sql, new RegExp(`alter table mercapp\\.${table} enable row level security`));
}
assert.doesNotMatch(sql, /public\.|veritas\.|kratos\.|chronos\./);
assert.doesNotMatch(sql, /grant insert on table mercapp\.household_members to authenticated/i);
assert.doesNotMatch(sql, /grant update on table mercapp\.household_members to authenticated/i);

console.log('mercapp identity migration ok');
