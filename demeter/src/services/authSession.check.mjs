import assert from 'node:assert/strict';
import fs from 'node:fs';

const example = fs.readFileSync(new URL('../../.env.example', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('./supabaseClient.ts', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('./authSession.ts', import.meta.url), 'utf8');

assert.match(example, /^EXPO_PUBLIC_SUPABASE_URL=https:\/\/phaomzzjqkertdfhidgn\.supabase\.co$/m);
assert.match(example, /^EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$/m);
assert.doesNotMatch(example, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=.+/);
assert.doesNotMatch(example, /sb_publishable_|sb_secret_|eyJ/);
assert.match(client, /schema:\s*'mercapp'/);
assert.match(client, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
assert.match(client, /sb_secret_/);
assert.doesNotMatch(client, /process\.env\.[A-Z0-9_]*SERVICE_ROLE/);
assert.match(auth, /bootstrap_account/);
assert.match(auth, /signInWithPassword/);
assert.match(auth, /signUp/);

console.log('authSession.check ok');
