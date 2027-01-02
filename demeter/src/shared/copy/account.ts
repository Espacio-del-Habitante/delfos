export const accountCopy = {
  title: 'Cuenta',
  leadGuest: 'Puedes usar MercApp sin cuenta. Si entras, guardamos tu perfil y tu hogar.',
  leadUser: 'Tu perfil, tu hogar y los ajustes de este teléfono.',
  guestHint: 'Tus compras siguen en este teléfono aunque no entres.',
  name: 'Tu nombre',
  household: 'Nombre del hogar',
  email: 'Correo',
  password: 'Clave',
  newPassword: 'Clave nueva',
  signIn: 'Entrar',
  signUp: 'Crear cuenta',
  haveAccount: 'Ya tengo cuenta',
  createAccount: 'Crear una cuenta',
  forgot: 'Olvidé mi clave',
  sendLink: 'Enviar enlace',
  backToSignIn: 'Volver a entrar',
  savePassword: 'Guardar clave',
  recoveryHint: 'Elige una clave nueva para tu cuenta.',
  personal: 'Información personal',
  personalHint: 'Nombre visible de tu cuenta',
  householdSection: 'Hogar',
  householdHintOwner: 'Puedes cambiar el nombre del hogar',
  householdHintMember: 'Tu rol en este hogar',
  settings: 'Ajustes',
  settingsHint: 'Presupuesto, preferencias y copia de seguridad',
  ai: 'Inteligencia artificial',
  aiHint: 'Ayuda automática, proveedor y clave de acceso',
  security: 'Seguridad',
  securityHint: 'Cambiar la clave de tu cuenta',
  save: 'Guardar',
  edit: 'Editar',
  signOut: 'Salir',
  owner: 'Propietario',
  member: 'Miembro',
  missingConfig: 'Esta copia no tiene la URL o la clave publicable. El mercado sigue guardado en este teléfono.',
  openSettings: 'Abrir ajustes',
} as const;

export function accountInitials(name: string) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = `${parts[0]?.[0] || ''}${parts[1]?.[0] || parts[0]?.[1] || ''}`.toUpperCase();
  return letters || 'M';
}

export function householdRoleLabel(role: 'owner' | 'member' | null) {
  if (role === 'owner') return accountCopy.owner;
  if (role === 'member') return accountCopy.member;
  return '';
}
