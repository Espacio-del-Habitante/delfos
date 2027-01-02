export const accountCopy = {
  title: 'Mi cuenta',
  leadGuest: 'Puedes usar MercApp sin cuenta. Si entras, guardamos tu perfil y tu hogar.',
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
  editProfile: 'Editar perfil',
  householdSection: 'Mi hogar',
  manageHousehold: 'Administrar hogar',
  householdHintOwner: 'Puedes cambiar el nombre del hogar',
  householdHintMember: 'Tu rol en este hogar',
  preferences: 'Preferencias',
  budget: 'Presupuesto',
  personalization: 'Personalización',
  accountGroup: 'Cuenta',
  security: 'Privacidad y seguridad',
  data: 'Datos y respaldo',
  help: 'Recorrido',
  settings: 'Ajustes',
  save: 'Guardar',
  signOut: 'Cerrar sesión',
  signOutTitle: '¿Cerrar sesión?',
  signOutBody: 'Tus compras de esta cuenta quedan en el teléfono. El carrito de invitado vuelve a estar disponible.',
  signOutConfirm: 'Cerrar sesión',
  cancel: 'Cancelar',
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
