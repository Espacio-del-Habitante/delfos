# MercApp — Fase 2A: identidad, perfiles y hogares

Proyecto: `edh` (`phaomzzjqkertdfhidgn`). Esquema objetivo: `mercapp`.
La app sigue local y offline. Esta fase no conecta MercApp a la red, no carga semillas en `edh` y no expone todavía el esquema en la Data API.

## Modelo

`auth.users` sigue siendo la identidad de Supabase. MercApp guarda el perfil, el hogar y la membresía en `mercapp`.

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--o{ HOUSEHOLDS : "created_by"
  PROFILES ||--o{ HOUSEHOLD_MEMBERS : "user_id"
  HOUSEHOLDS ||--o{ HOUSEHOLD_MEMBERS : "household_id"

  AUTH_USERS {
    uuid id PK
  }
  PROFILES {
    uuid id PK
    text display_name
    timestamptz created_at
    timestamptz updated_at
  }
  HOUSEHOLDS {
    uuid id PK
    text name
    uuid created_by FK
    timestamptz created_at
  }
  HOUSEHOLD_MEMBERS {
    uuid household_id PK
    uuid user_id PK
    text role
    timestamptz created_at
  }
```

`households.created_by` puede quedar en null si se borra la cuenta creadora. El hogar no queda huérfano: si era el último miembro, el hogar se elimina; si quedan miembros y era el último propietario, se promueve al miembro más antiguo.

## Registro y bootstrap

No hay trigger sobre `auth.users`. Después del alta en Auth, la sesión autenticada llama `mercapp.bootstrap_account`.

```mermaid
sequenceDiagram
  participant App as MercApp
  participant Auth as Supabase Auth
  participant API as Data API
  participant DB as mercapp

  App->>Auth: signUp o signIn
  Auth-->>App: sesión con auth.uid()
  App->>API: rpc bootstrap_account
  API->>DB: bootstrap_account(display_name, household_name)
  DB->>DB: exige auth.uid() y bloqueo por usuario
  alt perfil u hogar ya existen
    DB-->>API: mismos ids
  else primera vez
    DB->>DB: perfil, hogar y membresía owner
    DB-->>API: profile_id y household_id
  end
  API-->>App: cuenta lista
```

La fase 2B expone `mercapp` en la Data API y llama este RPC con la sesión autenticada.

## Operaciones de la migración

Archivo: `demeter/supabase/migrations/20270102163501_mercapp_identity_households.sql`. El contenido es el mismo SQL aplicado en remoto; solo se alineó el nombre de archivo con la versión `20270102163501`. No se volvió a ejecutar.

- Crea `profiles`, `households` y `household_members` solo en `mercapp`.
- `profiles.id` referencia `auth.users` con `ON DELETE CASCADE`.
- `households.created_by` referencia `profiles` con `ON DELETE SET NULL`.
- Activa y fuerza RLS. `anon` y `public` no reciben uso del esquema ni de las tablas.
- `authenticated` lee su perfil, sus hogares y sus membresías. Solo puede actualizar `profiles.display_name` y `households.name`.
- No hay `INSERT`, `UPDATE` ni `DELETE` de cliente sobre `household_members`.
- `bootstrap_account` crea perfil, hogar inicial y propietario en una transacción, con bloqueo por usuario.
- `leave_household` permite salir, salvo al último propietario si quedan otros miembros.
- El borrado de cuenta no usa un trigger global: el cascade borra el perfil y los triggers de `mercapp` promueven propietario o eliminan el hogar vacío.
- Las funciones `SECURITY DEFINER` fijan `search_path` vacío, revocan `EXECUTE` a `public` y `anon`, y solo conceden ejecución a `authenticated` cuando el cliente las necesita.

La incorporación de terceros queda para una fase de invitaciones. Las pruebas insertan un segundo miembro solo en la base local.

## Pruebas

Comando local:

```bash
node demeter/supabase/identity.check.mjs
sudo -u postgres bash demeter/supabase/tests/run_identity.sh
```

Resultado del 2 de enero de 2027, hora de Colombia:

- `mercapp identity migration ok`
- `identity isolation ok`
- `identity concurrency ok`
- `identity tests ok`

La base desechable usó PostgreSQL 16 y un stub de `auth.users`. El proyecto remoto usa PostgreSQL 17. Las semillas no se ejecutaron en `edh`.

Casos certificados en local: bootstrap inicial, idempotencia, seis llamadas concurrentes del mismo usuario, lectura exclusiva del perfil propio, aislamiento entre hogares, rechazo de `anon`, imposibilidad de mutar membresías o columnas no editables, protección del último propietario, borrado de cuenta sin hogar huérfano y ausencia de grants nuevos sobre un esquema de otra aplicación.

## Despliegue remoto

Antes de aplicar: el historial terminaba en `20260815191512`, `mercapp` no tenía tablas y `auth.users` no tenía triggers de usuario.

La migración se aplicó con el MCP oficial `apply_migration`, nombre `mercapp_identity_households`.

- Versión remota: `20270102163501`
- Archivo local: `demeter/supabase/migrations/20270102163501_mercapp_identity_households.sql`
- Commit del SQL aplicado: `400f8e9a1f1a7edbeb57e0823de887f67981a5f8`
- Hora de registro: 2 de enero de 2027, 11:35, hora de Colombia

Verificación posterior:

- `mercapp` tiene `profiles`, `households` y `household_members`, con RLS activo y forzado.
- Las restricciones incluyen `profiles.id` → `auth.users` `ON DELETE CASCADE` y `households.created_by` → `profiles` `ON DELETE SET NULL`.
- Las nueve funciones de `mercapp` son `SECURITY DEFINER` y fijan `search_path=""`.
- `anon` no tiene `USAGE` ni `EXECUTE`. `authenticated` ejecuta solo `bootstrap_account`, `leave_household`, `is_household_member` e `is_household_owner`.
- `authenticated` actualiza solo `profiles.display_name` y `households.name`. No inserta, actualiza ni borra membresías.
- Las tablas quedaron vacías. No se cargó la semilla. `auth.users` siguió en 34 filas y sin triggers de usuario.
- `public`, `veritas`, `kratos` y `chronos` conservaron su cantidad de relaciones y la ACL previa. `public` sigue con el `USAGE` anónimo que ya tenían las otras aplicaciones.

En el despliegue de 2A el esquema `mercapp` todavía no estaba en la Data API. La fase 2B lo usa con la clave publicable.

## Reversión

No ejecutar en `edh` salvo una decisión explícita de revertir. No borra el esquema `mercapp`, que ya existía, ni toca otros esquemas.

```sql
drop trigger if exists household_members_delete_empty on mercapp.household_members;
drop trigger if exists household_members_guard on mercapp.household_members;
drop trigger if exists households_protect_columns on mercapp.households;
drop trigger if exists profiles_prepare_delete on mercapp.profiles;
drop trigger if exists profiles_touch on mercapp.profiles;

drop function if exists mercapp.delete_empty_household();
drop function if exists mercapp.prepare_profile_delete();
drop function if exists mercapp.guard_household_member();
drop function if exists mercapp.protect_household_columns();
drop function if exists mercapp.touch_profile();
drop function if exists mercapp.leave_household(uuid);
drop function if exists mercapp.bootstrap_account(text, text);
drop function if exists mercapp.is_household_owner(uuid);
drop function if exists mercapp.is_household_member(uuid);

drop table if exists mercapp.household_members;
drop table if exists mercapp.households;
drop table if exists mercapp.profiles;

revoke usage on schema mercapp from authenticated, service_role;
```

Si la migración ya quedó registrada en el historial remoto, la reversión de objetos no debe reparar ni borrar ese historial.

## Data API

Cuando se vaya a conectar la app, y no antes:

1. En el proyecto `edh`, abrir Data API.
2. Agregar `mercapp` a los esquemas expuestos.
3. Conservar `public`, `veritas` y `kratos`.
4. Confirmar que `anon` no tiene `USAGE` sobre `mercapp`.
5. Guardar la URL y la clave publicable como secretos de la app. No pegarlas en Git.
6. No entregar la clave `service_role` a la app.

Este paso cambia una configuración del proyecto compartido. No forma parte de la migración SQL.
