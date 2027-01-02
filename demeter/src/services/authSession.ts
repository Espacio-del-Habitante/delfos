import { getSupabase, readSupabaseConfig } from './supabaseClient';
import { switchLocalAccount } from './store';

export type AccountState = {
  configured: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  householdId: string | null;
  householdName: string | null;
  householdRole: 'owner' | 'member' | null;
  recovery: boolean;
  notice: string | null;
};

let state: AccountState = emptyState();
const listeners = new Set<() => void>();
let started = false;
let authTicket = 0;

function emptyState(): AccountState {
  return {
    configured: readSupabaseConfig().ready,
    userId: null,
    email: null,
    displayName: null,
    householdId: null,
    householdName: null,
    householdRole: null,
    recovery: false,
    notice: null,
  };
}

function emit() {
  listeners.forEach((fn) => fn());
}

function beginAuthTransition() {
  authTicket += 1;
  return authTicket;
}

function isCurrent(ticket: number) {
  return ticket === authTicket;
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
  const boot = beginAuthTransition();
  void supabase.auth.getSession().then(({ data }) => {
    if (!isCurrent(boot)) return;
    void applySession(data.session, boot);
  });
  supabase.auth.onAuthStateChange((event, session) => {
    const ticket = beginAuthTransition();
    void applySession(session, ticket, event);
  });
}

async function applySession(
  session: { user?: { id?: string } } | null,
  ticket: number,
  event?: string,
) {
  const userId = session?.user?.id || null;
  try {
    await switchLocalAccount(userId);
  } catch {
    // El mercado local avisa por su cuenta si no pudo leer el almacén.
  }
  if (!isCurrent(ticket)) return;
  if (!session) {
    state = { ...emptyState(), configured: true };
    emit();
    return;
  }
  if (event === 'PASSWORD_RECOVERY') {
    state = { ...state, configured: true, recovery: true, userId };
    emit();
  }
  await refreshAccount(ticket);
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
  const ticket = beginAuthTransition();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { display_name: displayName, household_name: householdName } },
  });
  if (error) throw error;
  if (!isCurrent(ticket)) return;
  if (!data.session) {
    await switchLocalAccount(null);
    if (!isCurrent(ticket)) return;
    state = {
      ...emptyState(),
      configured: true,
      notice: 'Revisa tu correo para confirmar la cuenta. Después entra con tu clave.',
    };
    emit();
    return;
  }
  await switchLocalAccount(data.session.user.id);
  if (!isCurrent(ticket)) return;
  await bootstrapCurrent(displayName, householdName, ticket);
}

export async function signInAccount(email: string, password: string) {
  const supabase = requireClient();
  const ticket = beginAuthTransition();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!isCurrent(ticket)) return;
  await switchLocalAccount(data.session?.user.id || data.user?.id || null);
  if (!isCurrent(ticket)) return;
  await refreshAccount(ticket);
}

export async function signOutAccount() {
  const supabase = requireClient();
  const ticket = beginAuthTransition();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  await switchLocalAccount(null);
  if (!isCurrent(ticket)) return;
  state = { ...emptyState(), configured: true };
  emit();
}

export async function requestPasswordReset(email: string) {
  const supabase = requireClient();
  const redirectTo =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) throw error;
  state = {
    ...state,
    notice: 'Si ese correo tiene cuenta, te enviamos un enlace para crear una clave nueva.',
  };
  emit();
}

export async function updatePassword(password: string) {
  const supabase = requireClient();
  if (password.length < 6) throw new Error('La clave es demasiado corta.');
  const ticket = authTicket;
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  if (!isCurrent(ticket)) return;
  state = { ...state, recovery: false, notice: 'Clave actualizada.' };
  emit();
  await refreshAccount(ticket);
}

export async function updateDisplayName(displayName: string) {
  const supabase = requireClient();
  const name = cleanName(displayName, 'tu nombre');
  const ticket = authTicket;
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('Entra para editar tu perfil.');
  const { error } = await supabase.from('profiles').update({ display_name: name }).eq('id', userId);
  if (error) throw error;
  if (!isCurrent(ticket) || state.userId !== userId) return;
  state = { ...state, displayName: name, notice: null };
  emit();
}

export async function updateHouseholdName(householdName: string) {
  const supabase = requireClient();
  const name = cleanName(householdName, 'el hogar');
  const ticket = authTicket;
  const householdId = state.householdId;
  if (!householdId) throw new Error('Todavía no hay un hogar para editar.');
  if (state.householdRole !== 'owner') throw new Error('Solo quien creó el hogar puede cambiar el nombre.');
  const { error } = await supabase.from('households').update({ name }).eq('id', householdId);
  if (error) throw error;
  if (!isCurrent(ticket)) return;
  state = { ...state, householdName: name, notice: null };
  emit();
}

async function refreshAccount(ticket: number) {
  const supabase = getSupabase();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!isCurrent(ticket)) return;
  const user = data.user;
  if (!user) return;
  const meta = user.user_metadata || {};
  const displayName = String(meta.display_name || user.email?.split('@')[0] || 'Cuenta');
  const householdName = String(meta.household_name || 'Mi hogar');
  try {
    await bootstrapCurrent(displayName, householdName, ticket);
  } catch (err) {
    if (!isCurrent(ticket)) return;
    state = {
      configured: true,
      userId: user.id,
      email: user.email || null,
      displayName,
      householdId: null,
      householdName: null,
      householdRole: null,
      recovery: state.recovery,
      notice: err instanceof Error ? err.message : 'No se pudo preparar tu hogar.',
    };
    emit();
  }
}

async function bootstrapCurrent(displayName: string, householdName: string, ticket: number) {
  const supabase = requireClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!isCurrent(ticket)) return;
  const userId = userData.user?.id || null;
  const { data, error } = await supabase.rpc('bootstrap_account', {
    p_display_name: displayName,
    p_household_name: householdName,
  });
  if (error) throw error;
  if (!isCurrent(ticket)) return;
  const row = Array.isArray(data) ? data[0] : data;
  const householdId = (row?.household_id as string | undefined) || null;
  let savedHousehold = householdName;
  let role: 'owner' | 'member' | null = null;
  if (householdId) {
    const household = await supabase.from('households').select('name').eq('id', householdId).maybeSingle();
    if (!isCurrent(ticket)) return;
    if (household.data?.name) savedHousehold = household.data.name;
    if (userId) {
      const member = await supabase
        .from('household_members')
        .select('role')
        .eq('household_id', householdId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!isCurrent(ticket)) return;
      if (member.data?.role === 'owner' || member.data?.role === 'member') role = member.data.role;
    }
  }
  const profile = await supabase.from('profiles').select('display_name').maybeSingle();
  if (!isCurrent(ticket)) return;
  state = {
    configured: true,
    userId,
    email: userData.user?.email || null,
    displayName: profile.data?.display_name || displayName,
    householdId,
    householdName: savedHousehold,
    householdRole: role,
    recovery: state.recovery,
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
