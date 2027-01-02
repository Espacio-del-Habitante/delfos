# MercApp — Fase 2B: autenticación

La app lee la URL y la clave publicable desde variables de entorno. No usa la secret key ni `service_role`. El mercado sigue local: entrar es opcional.

## Variables

`demeter/.env.example` deja la URL pública y la clave vacía.

```bash
EXPO_PUBLIC_SUPABASE_URL=https://phaomzzjqkertdfhidgn.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Copia el ejemplo a `demeter/.env` y completa solo la clave publicable de MercApp. `.env` no se versiona.

## Cliente

`src/services/supabaseClient.ts` crea el cliente con `db.schema = mercapp` y rechaza una clave `sb_secret_` o `service_role`.

La sesión queda en SecureStore en el teléfono y en el almacenamiento del navegador en la vista web. En web, `detectSessionInUrl` permite completar la recuperación de clave cuando el enlace vuelve a la app.

Al entrar o crear la cuenta, la app llama `mercapp.bootstrap_account`. Si el proyecto pide confirmar el correo, la cuenta se crea y el hogar se prepara en el primer ingreso.

`mercapp` está entre los esquemas de la Data API. `anon` no tiene `USAGE` sobre `mercapp`: una solicitud anónima recibe `permission denied for schema mercapp`. Un usuario autenticado sí puede leer su perfil y su hogar.

## Cuenta

- Registro, confirmación de correo, login y `bootstrap_account`.
- Recuperación de contraseña y cambio de clave tras el enlace.
- Edición de `profiles.display_name` y, si el rol es `owner`, de `households.name`.
- El invitado sigue usando `demeter_mercado_v1`. Cada cuenta usa `demeter_mercado_v1:user:<id>`.
- Un ticket de sesión descarta respuestas tardías de un login o bootstrap anterior después de salir o cambiar de usuario.

## Migración

El archivo local se renombró a `demeter/supabase/migrations/20270102163501_mercapp_identity_households.sql` para coincidir con la versión remota. El SQL no se volvió a aplicar.

## Qué no hace esta fase

- No sincroniza mercados.
- No invita a otras personas al hogar.
- No cambia la configuración global de Auth.
- No activa suscripciones ni IA administrada.
