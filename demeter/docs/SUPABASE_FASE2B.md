# MercApp — Fase 2B: autenticación

La app lee la URL y la clave publicable desde variables de entorno. No usa la secret key ni `service_role`. El mercado sigue local: entrar es opcional.

## Variables

`demeter/.env.example` deja la URL pública y la clave vacía.

```bash
EXPO_PUBLIC_SUPABASE_URL=https://phaomzzjqkertdfhidgn.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Copia el ejemplo a `demeter/.env` y completa solo la clave publicable de MercApp. `.env` no se versiona.

## Dónde poner la clave en el agente

No la pegues en el chat.

1. Abre [Cloud Agents](https://cursor.com/dashboard/cloud-agents) y entra a Secrets.
2. Agrega `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` como Runtime Secret.
3. Agrega `EXPO_PUBLIC_SUPABASE_URL` como Environment Variable, con la URL de arriba.
4. Aplica el secreto a este repositorio.
5. Arranca un agente nuevo. Este agente ya estaba en marcha y no recibe secretos agregados después.

La clave publicable viaja en la app. Aun así no debe quedar en Git ni en el chat.

## Cliente

`src/services/supabaseClient.ts` crea el cliente con `db.schema = mercapp` y rechaza una clave `sb_secret_` o `service_role`.

La sesión queda en SecureStore en el teléfono y en el almacenamiento del navegador en la vista web.

Al entrar o crear la cuenta, la app llama `mercapp.bootstrap_account`. Si el proyecto pide confirmar el correo, la cuenta se crea y el hogar se prepara en el primer ingreso.

`mercapp` ya está entre los esquemas expuestos de la Data API, junto con `public`, `veritas`, `kratos` y `chronos`. `anon` sigue sin permiso sobre `mercapp`.

## Qué no hace esta fase

- No sincroniza mercados.
- No invita a otras personas al hogar.
- No cambia la configuración global de Auth.
