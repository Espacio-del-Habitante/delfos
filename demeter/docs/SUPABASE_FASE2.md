# MercApp — Fase 2: identidad y hogares en Supabase

Fecha de la auditoría: 2 de enero de 2027, hora de Colombia.
Proyecto revisado: `edh` (`phaomzzjqkertdfhidgn`), organización Espacio del Habitante, región `us-east-1`, estado `ACTIVE_HEALTHY`, Postgres 17.
Esta entrega no aplicó migraciones, no cargó semillas y no cambió Auth.

## Conexión

La conexión quedó hecha con el MCP oficial de Supabase, después de autorizar la cuenta. No hizo falta Supabase CLI: no está instalada y no se pidió un token de acceso.

Para esta auditoría no hay que crear secretos ni pegar claves. La URL pública del proyecto es `https://phaomzzjqkertdfhidgn.supabase.co`. La clave publicable y cualquier clave secreta no se guardan en Git.

La app sigue siendo local y offline. Esta fase no conecta MercApp a la red ni cambia `demeter_mercado_v1`.

## Diagnóstico

### Esquemas

| Esquema | Uso observado | Tablas |
| --- | --- | --- |
| `public` | Juego con salas, palabras y perfiles de jugador | `profiles`, `rooms`, `room_players`, `room_sessions`, `room_game_state`, `room_messages`, `game_categories`, `game_words`, `game_category_translations`, `word_reports`, `presencial_live_sessions` |
| `veritas` | Juego de roles | salas, rondas, preguntas y resultados |
| `kratos` | Misiones | `missions`, `player_mission_progress` |
| `chronos` | Esquema vacío | ninguna tabla |
| `mercapp` | Esquema vacío, dueño `postgres` | ninguna tabla ni función |

`auth.users` tiene 0 filas en el momento de la lectura. `public.profiles` no referencia `auth.users`: su `id` se genera solo y guarda nombre, avatar y color de jugador. MercApp no debe reutilizar esa tabla.

### Migraciones

El historial global tiene 30 versiones, de `20260606172630` a `20260815191512`. Todas corresponden al catálogo del juego. No hay migraciones de MercApp. No se reparó ni se reescribió ese historial.

### Triggers sobre `auth.users`

No hay triggers de usuario sobre `auth.users`.

### Permisos y RLS

- `anon`, `authenticated` y `service_role` tienen `USAGE` en `public`, `veritas` y `kratos`.
- `mercapp` no concede `USAGE` a esos roles y su ACL está vacía. Hoy la API no puede entrar a ese esquema.
- Las tablas de `public` conceden todos los privilegios a `anon` y `authenticated`. La contención depende de RLS, y varias políticas de `public` permiten lectura o escritura anónima con condición `true`, incluida `public.profiles`.
- El asesor de seguridad marca funciones `SECURITY DEFINER` ejecutables por `anon` en `public` y `veritas`, políticas anónimas en tablas de juego, `veritas.round_results` con RLS y sin políticas, y la protección de contraseñas filtradas desactivada.
- Esos hallazgos pertenecen a otras aplicaciones. Esta fase no los corrige.

### Conflictos

1. `public.profiles` ya existe y es de otra aplicación. El perfil de MercApp debe vivir en `mercapp.profiles`.
2. Un trigger nuevo sobre `auth.users` sería un cambio global de Auth. No se propone aplicarlo sin aprobación.
3. Agregar `mercapp` a los esquemas expuestos de la Data API es un ajuste del proyecto compartido. No se hizo.
4. Las migraciones de MercApp, si se aprueban, quedarán en el mismo historial global. El nombre debe llevar prefijo `mercapp_` y una versión posterior a `20260815191512`.

## Estrategia de migraciones

- Cada cambio de base queda en `demeter/supabase/migrations/` como SQL versionado.
- La migración solo puede crear o alterar objetos de `mercapp`.
- No se tocan `public`, `veritas`, `kratos`, `chronos`, `auth` ni el historial existente.
- No se usa `db reset`, ni reparación de migraciones, ni un proyecto nuevo, ni branching de pago.
- La semilla ficticia vive en `demeter/supabase/seed/` y no se ejecuta en `edh`.
- Aplicar la migración remota requiere revisar el SQL y una aprobación explícita.
- Después de aprobarla, y solo entonces, hay que exponer el esquema `mercapp` en la Data API sin quitar los esquemas que ya usan las otras aplicaciones.

## Diseño propuesto

Archivo: `demeter/supabase/migrations/20270102120000_mercapp_identity_households.sql`.

- `mercapp.profiles`: una fila por usuario autenticado. `id` referencia `auth.users`.
- `mercapp.households`: hogar con nombre y creador.
- `mercapp.household_members`: membresía `owner` o `member`.

RLS queda activo y forzado. `anon` no recibe permisos. `authenticated` solo lee o escribe lo propio o el hogar del que es miembro. Las funciones de membresía son `SECURITY DEFINER`, con `search_path` vacío y comprobación de `auth.uid()`. Crear un hogar pasa por `mercapp.create_household`, que registra al creador como `owner`.

El alta del perfil la hace la app autenticada. No hay trigger global sobre `auth.users`.

## Pruebas y semilla

- `demeter/supabase/identity.check.mjs` verifica que la propuesta no conceda `anon`, no cree triggers de Auth y active RLS.
- `demeter/supabase/tests/identity_isolation.sql` describe el aislamiento entre usuarios y hogares para una base local.
- `demeter/supabase/seed/dev_identity.sql` deja la semilla comentada, con datos ficticios, y prohíbe ejecutarla en `edh`.

## Configuración manual

Para la conexión de esta auditoría no falta ningún paso: el MCP ya está autorizado.

Cuando se apruebe conectar la app, y no antes:

1. En el proyecto `edh`, abrir Data API y agregar `mercapp` a los esquemas expuestos, sin quitar `public`, `veritas` ni `kratos`.
2. Guardar la URL y la clave publicable como secretos de la app. No pegarlas en el chat ni en Git.
3. No entregar la `service_role` a la app.
4. No activar proveedores de pago, no crear otro proyecto y no cambiar Auth de forma global sin una aprobación aparte.

## Pendiente de aprobación

- Aplicar `20270102120000_mercapp_identity_households.sql` en `edh`.
- Exponer el esquema `mercapp` en la Data API.
- Cualquier trigger sobre `auth.users`.
- Ejecutar pruebas de aislamiento con usuarios reales o ficticios. Esas pruebas corresponden a una base local, no al proyecto compartido.
