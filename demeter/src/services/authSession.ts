import { getSupabase, readSupabaseConfig } from './supabaseClient';

export type AccountState = {
  configured: boolean;
  email: string | null;
  displayName: string | null;
  householdName: string | null;
  notice: string | null;
};

let state: AccountState = emptyState();
const listeners = new Set<() => void>();
let started = false;

function emptyState(): AccountState {
  return {
    configured: readSupabaseConfig().ready,
    email: null,
    displayName: null,
    householdName: null,
    notice: null,
  };
}

function emit() {
  listeners.forEach((fn) => fn());
}

export function getAccountState() {
  return state;
}

export function subscribeAccount(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function startAuthSession() {
  if (started) return;
  started = true;
  const supabase = getSupabase();
  if (!supabase) {
    state = emptyState();
    emit();
    return;
  }
  void supabase.auth.getSession().then(({ data }) => {
    if (data.session) void refreshAccount();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      state = { ...emptyState(), configured: true };
      emit();
      return;
    }
    void refreshAccount();
  });
}

export async function signUpAccount(input: {
  email: string;
  password: string;
  displayName: string;
  householdName: string;
}) {
  const supabase = requireClient();
  const email = input.email.trim();
  const displayName = cleanName(input.displayName, 'tu nombre');
  const householdName = cleanName(input.householdName || 'Mi hogar', 'el hogar');
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { display_name: displayName, household_name: householdName } },
  });
  if (error) throw error;
  if (!data.session) {
    state = {
      ...emptyState(),
      configured: true,
      notice: 'Revisa tu correo para confirmar la cuenta. Después entra con tu clave.',
    };
    emit();
    return;
  }
  await bootstrapCurrent(displayName, householdName);
}

export async function signInAccount(email: string, password: string) {
  const supabase = requireClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  await refreshAccount();
}

export async function signOutAccount() {
  const supabase = requireClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  state = { ...emptyState(), configured: true };
  emit();
}

async function refreshAccount() {
  const supabase = getSupabase();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return;
  const meta = user.user_metadata || {};
  const displayName = String(meta.display_name || user.email?.split('@')[0] || 'Cuenta');
  const householdName = String(meta.household_name || 'Mi hogar');
  try {
    await bootstrapCurrent(displayName, householdName);
  } catch (err) {
    state = {
      configured: true,
      email: user.email || null,
      displayName,
      householdName: null,
      notice: err instanceof Error ? err.message : 'No se pudo preparar tu hogar.',
    };
    emit();
  }
}

async function bootstrapCurrent(displayName: string, householdName: string) {
  const supabase = requireClient();
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase.rpc('bootstrap_account', {
    p_display_name: displayName,
    p_household_name: householdName,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  const householdId = row?.household_id as string | undefined;
  let savedHousehold = householdName;
  if (householdId) {
    const household = await supabase.from('households').select('name').eq('id', householdId).maybeSingle();
    if (household.data?.name) savedHousehold = household.data.name;
  }
  const profile = await supabase.from('profiles').select('display_name').maybeSingle();
  state = {
    configured: true,
    email: userData.user?.email || null,
    displayName: profile.data?.display_name || displayName,
    householdName: savedHousehold,
    notice: null,
  };
  emit();
}

function requireClient() {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error('Falta la URL o la clave publicable de Supabase.');
  }
  return supabase;
}

function cleanName(value: string, label: string) {
  const clean = value.trim();
  if (clean.length < 1 || clean.length > 80) {
    throw new Error(`Escribe ${label}, entre 1 y 80 caracteres.`);
  }
  return clean;
}
