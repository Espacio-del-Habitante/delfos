import assert from 'node:assert/strict';
import fs from 'node:fs';

const example = fs.readFileSync(new URL('../../.env.example', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('./supabaseClient.ts', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('./authSession.ts', import.meta.url), 'utf8');
const store = fs.readFileSync(new URL('./store.ts', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../features/account/screens/AccountScreen.tsx', import.meta.url), 'utf8');
const nav = fs.readFileSync(new URL('../shared/BottomNav.tsx', import.meta.url), 'utf8');
const settings = fs.readFileSync(new URL('../features/settings/screens/SettingsScreen.tsx', import.meta.url), 'utf8');
const migration = fs.readFileSync(
  new URL('../../supabase/migrations/20270102163501_mercapp_identity_households.sql', import.meta.url),
  'utf8',
);

assert.match(example, /^EXPO_PUBLIC_SUPABASE_URL=https:\/\/phaomzzjqkertdfhidgn\.supabase\.co$/m);
assert.match(example, /^EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$/m);
assert.doesNotMatch(example, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=.+/);
assert.doesNotMatch(example, /sb_publishable_|sb_secret_|eyJ/);
assert.match(client, /schema:\s*'mercapp'/);
assert.match(client, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
assert.match(client, /sb_secret_/);
assert.match(client, /detectSessionInUrl:\s*Platform\.OS === 'web'/);
assert.doesNotMatch(client, /process\.env\.[A-Z0-9_]*SERVICE_ROLE/);
assert.match(auth, /bootstrap_account/);
assert.match(auth, /signInWithPassword/);
assert.match(auth, /signUp/);
assert.match(auth, /resetPasswordForEmail/);
assert.match(auth, /updateUser\(\{\s*password/);
assert.match(auth, /from\('profiles'\)\.update\(\{\s*display_name/);
assert.match(auth, /from\('households'\)\.update\(\{\s*name/);
assert.match(auth, /switchLocalAccount/);
assert.match(auth, /isCurrent\(ticket\)/);
assert.match(store, /\$\{BASE_KEY\}:user:/);
assert.match(store, /export async function switchLocalAccount/);
const copy = fs.readFileSync(new URL('../shared/copy/account.ts', import.meta.url), 'utf8');
assert.match(copy, /Olvidé mi clave/);
assert.match(copy, /Información personal/);
assert.match(copy, /Mi cuenta/);
assert.match(ui, /askConfirm/);
assert.match(ui, /AccountArt/);
assert.match(ui, /accountCopy\.forgot/);
assert.match(ui, /updateDisplayName/);
assert.match(ui, /updateHouseholdName/);
assert.match(ui, /accountInitials/);
assert.doesNotMatch(ui, /Guardar perfil/);
assert.match(nav, /'cuenta'/);
assert.doesNotMatch(nav, /id: 'ajustes'/);
assert.doesNotMatch(settings, /AccountSettings/);
assert.match(settings, /focus === 'budget'/);
assert.match(settings, /focus === 'preferences'/);
assert.match(settings, /focus === 'data'/);
assert.doesNotMatch(settings, /focus === 'ai'/);
assert.doesNotMatch(ui, /setView\('ai'\)|accountCopy\.ai/);
assert.match(ui, /style=\{styles\.scroll\}/);
assert.match(settings, /style=\{styles\.scroll\}/);
assert.match(ui, /multiline/);
assert.match(ui, /overflowWrap: 'anywhere'/);
assert.doesNotMatch(ui, /profileName[\s\S]{0,80}numberOfLines/);
assert.doesNotMatch(ui, /api_key|Clave de acceso/);
assert.match(migration, /bootstrap_account/);
assert.doesNotMatch(migration, /on\s+auth\.users/i);

console.log('authSession.check ok');
