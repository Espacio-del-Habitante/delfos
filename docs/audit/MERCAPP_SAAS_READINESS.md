# MercApp — Auditoría de preparación para SaaS

Fecha de la auditoría: 31 de diciembre de 2026, hora de Bogotá.  
Código auditado: `main` en `e4c77d5` (árbol equivalente a `70105ac`).  
Alcance: la aplicación móvil en `demeter/`. Delfos (`backend/`, `frontend/`) solo aparece donde MercApp lo toca.  
Método: lectura del código, de la documentación de `demeter/docs/` y ejecución del motor de propuestas sobre escenarios fijos. No se modificó código de la aplicación, no se instalaron dependencias y no se ejecutaron migraciones.

Cada hallazgo se marca como **comprobado** (está en el código o se reprodujo) o **recomendación** (decisión de diseño todavía no implementada).

---

## 1. Resumen ejecutivo

MercApp es una aplicación Expo local-first. El carrito, el historial, el catálogo de precios, el presupuesto, las preferencias y la planificación viven en un único JSON de AsyncStorage. No hay cuentas, hogares, sincronización ni suscripciones. La IA es opcional, usa la clave del dispositivo y ya pasa por un solo cliente (`completeJson`).

La arquitectura actual **sí permite** agregar Supabase sin reescribir el dominio. Las reglas de dinero, parser, propuesta, conciliación y estadísticas están en `demeter/src/domain/` y no dependen de React Native ni de AsyncStorage. La persistencia está concentrada en `demeter/src/services/store.ts`. El camino correcto es un adaptador detrás de esa frontera, no una reescritura de pantallas.

Supabase es adecuado para Auth, Postgres, RLS, Storage de fotos, secretos de la IA administrada y webhooks. **No es adecuado** como motor de cantidades, como almacén de la clave BYOK del usuario, ni como única copia de los datos del mercado. El cálculo de la propuesta debe seguir en el dominio de la app. Las fotos y el historial cerrado deben seguir disponibles sin red. Cron y Edge Functions pueden programar borradores; no deben confirmar una compra.

Hay tres bloqueos antes de una beta con nube:

1. El motor actual todavía puede proponer cantidades poco realistas. Con estilo `economico`, 3 personas, 30 días, almuerzo y cena, variedad media y sin historial, la propuesta local produjo **24 latas de atún**. La causa ya no es la fórmula antigua de latas por semana. Hoy la cantidad sale de porción × personas × veces que se repite la comida, sin techo de historial y sin que el presupuesto recorte.
2. No existe identidad ni aislamiento. Cualquier diseño cloud-first dejaría los datos del hogar en el servidor sin una copia local usable.
3. En web la clave de IA se guarda en AsyncStorage, no en un almacén seguro. En nativo sí usa SecureStore.

El primer incremento de software, después de aprobar este informe, es acotar las cantidades de la propuesta con reglas deterministas. Automatizar el motor actual multiplicaría el error.

---

## 2. Arquitectura actual

MercApp no sigue Clean Architecture. La decisión está en `demeter/docs/adr/0001-capas-simples.md` y en `demeter/docs/ARQUITECTURA.md`.

| Capa | Ruta | Responsabilidad comprobada |
| --- | --- | --- |
| Shell | `demeter/App.tsx`, `demeter/src/app/AppRoot.tsx` | Pestañas, navegación, suscripción al store |
| Features | `demeter/src/features/` | Pantallas y hojas. Orquestan; no calculan dinero |
| Services | `demeter/src/services/` | AsyncStorage, SecureStore, HTTP, fotos, IA, respaldo |
| Domain | `demeter/src/domain/` | Funciones puras: parser, unidades, propuesta, stats, prompts |
| Shared | `demeter/src/shared/` | Tema, textos, formato, alertas, iconos de feedback |

```mermaid
flowchart TB
  subgraph ui [Interfaz]
    AppRoot[AppRoot]
    Mercado[Mercado]
    Historial[Historial]
    Stats[Estadísticas]
    Recetas[Recetas]
    Ajustes[Ajustes]
  end
  subgraph svc [Services]
    Store[store.ts AsyncStorage]
    Entry[productEntry]
    Proposal[marketProposal]
    Receipt[receiptReconciliation]
    AI[aiComplete]
    Secrets[secureSecrets]
    Usage[aiUsage]
    Backup[backup]
    Search[priceSearch y webSearch]
    Delfos[syncDelfos flag apagado]
  end
  subgraph dom [Domain puro]
    Parse[parseUtterance]
    Money[money y stats]
    Engine[marketProposal domain]
    Prompts[aiPrompts]
  end
  AppRoot --> Mercado
  AppRoot --> Store
  Mercado --> Entry
  Mercado --> Proposal
  Mercado --> Receipt
  Entry --> Parse
  Entry --> Store
  Proposal --> Engine
  Proposal --> AI
  Receipt --> AI
  AI --> Secrets
  AI --> Usage
  Store --> Backup
  Mercado --> Search
  Historial --> Delfos
  Engine --> Money
  AI --> Prompts
```

### Stack y versiones

**Comprobado** en `demeter/package.json` y `demeter/package-lock.json`:

| Pieza | Versión bloqueada |
| --- | --- |
| Expo | 58.0.26 |
| React | 19.3.0 |
| React Native | 0.88.1 |
| TypeScript | 6.0.3 |
| AsyncStorage | 2.2.0 |
| expo-secure-store | 58.0.3 |

Identificadores: `app.delfos.demeter`, versión `1.0.0`, `versionCode` 1 (`demeter/app.json`). No hay dependencia de Supabase en MercApp.

### Estado, persistencia y acoplamiento

**Comprobado.** No hay Redux ni un store de pantallas. `AppRoot` se vuelve a renderizar con `subscribe()` de `store.ts`. Diecinueve módulos de `features/` y `app/` importan `services/store`. Eso es acoplamiento de interfaz a la persistencia, aceptable en la arquitectura actual y el punto donde debe entrar el adaptador de sincronización.

`persist()` reescribe el estado entero en la clave `demeter_mercado_v1` (`store.ts`). Si la lectura inicial falla, `hydrateFailed` impide sobrescribir los datos. `restoreFromBackupObject` reemplaza el estado completo: no fusiona dos dispositivos.

Los identificadores salen de `uid()` en `demeter/src/shared/format.ts`: prefijo, tiempo en base 36 y un sufijo aleatorio corto. Sirven en un solo teléfono. No son UUID y no alcanzan para fusionar hogares.

Las fotos del producto y de la factura se guardan como `photoDataUrl` dentro del mismo JSON (`CartItem` y `Trip.receipt` en `store.ts`). En web se reducen a 1600 px (`pickPhoto.ts`); en nativo se pide `base64` con calidad 0.6. El historial crece dentro de un solo valor de AsyncStorage.

### Repositorios y casos de uso

**Comprobado.** No existen. `store.ts` mezcla estado, reglas de cierre y persistencia (1139 líneas). `MercadoScreen.tsx` tiene 1377 líneas. El dominio de propuesta tiene 977 y el parser 904. La deuda es de tamaño y de frontera, no de ausencia de un framework.

### Dependencias externas

- Proveedores de IA: Ollama local, Gemini, y un endpoint compatible (OpenRouter o Groq) en `aiSettings.ts` y `aiComplete.ts`.
- Búsqueda de precios: Mercado Libre y lectura de páginas vía `r.jina.ai` (`priceSearch.ts`, `webSearch.ts`).
- Delfos: `syncDelfos.ts`, apagado por `FEATURES.delfosSync` en `featureFlags.ts`.
- Voz, cámara y notificaciones locales: plugins de Expo.

### Pruebas

**Comprobado.** `npm run check` encadena 49 archivos `*.check.mjs`, checks de evolución y de campo, y `tsc --noEmit`. No hay Jest ni un runner de integración contra un backend, porque no hay backend de MercApp. Los E2E (`e2e-field-*.mjs`, `e2e-evolution.mjs`, `e2e-design.mjs`) corren sobre la web. `demeter/docs/PRUEBAS_PENDIENTES.md` deja voz, notificaciones nativas y otros casos pendientes de certificación en dispositivo. No hay workflow de CI en `.github/workflows`.

La cobertura del dominio es amplia para una app local. No cubre autenticación, RLS, conflictos de sincronización ni cuotas, porque esas piezas no existen.

---

## 3. Inventario de módulos y funcionalidades

| Área | Qué hace hoy | Dónde |
| --- | --- | --- |
| Mercado | Carrito, dictado, edición, presupuesto de la compra, cierre | `features/mercado`, `services/productEntry.ts`, `store.ts` |
| Registro | Parser local; IA solo si la frase es dudosa y el usuario la pide | `domain/parseUtterance.ts`, prompt `product-entry` |
| Catálogo | Productos y `priceHistory` al cerrar | `store.ts` `products` |
| Historial | Viajes `closed`; detalle de lo comprado | `features/history` |
| Estadísticas | Gasto, categorías, ideal mensual, inflación personal | `domain/stats.ts`, `domain/personalInflation.ts` |
| Presupuesto | Tope de la compra (`budgetDefault` / `trip.budget`) y presupuesto del mes (`monthlyBudget`) | `store.ts`, `StatsScreen.tsx` |
| Propuesta | Plan de comidas y lista con precios históricos | `domain/marketProposal.ts`, `services/marketProposal.ts` |
| Recetas y comidas | Recetas locales o IA; plan de comidas | `domain/meals.ts`, `services/meals.ts` |
| Vencimientos | Lotes y recordatorios locales | `domain/expiry.ts`, `services/expiryReminders.ts` |
| Conciliación | Lectura opcional de factura y comparación | `domain/receiptReconciliation.ts` |
| Comparar | Foto, precio y búsqueda web | `services/compareProducts.ts` |
| Ajustes | Perfil de compra, vocabulario, IA, respaldo, borrado | `features/settings` |
| Respaldo | JSON versión 1, sin clave de IA | `services/backup.ts`, `exportBackupObject` |
| Uso de IA | Últimas 300 llamadas, sin prompts ni claves | `services/aiUsage.ts` |
| Sync Delfos | Un gasto por mercado cerrado, flag apagado | `services/syncDelfos.ts` |

No hay inventario de usuarios, invitaciones, entitlements ni pagos.

---

## 4. Hallazgos técnicos

### H1. La persistencia es un solo documento local

**Comprobado.** Mercados, productos, presupuestos y preferencias están en `demeter_mercado_v1`:

- `settings`: `budgetDefault`, `monthlyBudget`, `currency`, `ai` sin clave, `customCategories`, `shopProfile`, `vocabulary`, widgets.
- `trips[]`: compra con `items`, `budget`, `receipt`, `status`.
- `products{}`: catálogo indexado por nombre, con historial de precios.
- `planning`: perfil alimentario (`people`, `days`, dieta, alergias, estilo, presupuesto de la propuesta), propuesta, recetas, comidas y recordatorios.
- `draft`: registro sin confirmar. No viaja en el respaldo (`docs/MODELO_PRODUCTO.md`).

No hay hogar, ni usuario, ni relación entre dispositivos.

### H2. El dominio se puede conservar

**Comprobado.** `buildMarketProposal`, `parseUtterance`, `tripReconcile` y los validadores de prompts no importan AsyncStorage. Un adaptador puede leer y escribir el mismo `State` y dejar esas funciones intactas.

**Recomendación.** No introducir repositorios por entidad en el primer incremento. La frontera útil ya es `store.ts`.

### H3. La restauración pisa el estado

**Comprobado.** `restoreFromBackupObject` asigna `trips`, `products` y `planning` desde el archivo y persiste. Sirve para recuperar un teléfono. No sirve para unir dos teléfonos ni para el primer inicio de sesión.

### H4. Las fotos viven dentro del JSON

**Comprobado.** `photoDataUrl` se serializa con el viaje. Un historial con fotos acerca el documento al límite práctico de AsyncStorage y hace cara cualquier sincronización del blob completo.

**Recomendación.** En la nube, las fotos van a Storage. En el teléfono siguen en archivo local. El JSON de sincronización lleva la ruta, no el data URL.

### H5. La clave BYOK está bien en nativo y mal en web

**Comprobado.** `secureSecrets.ts` usa SecureStore fuera de web. En web escribe `mercapp_ai_api_key_web` en AsyncStorage, con comentario `ponytail` que nombra el techo. `persist()` y el respaldo quitan `api_key`. Un respaldo viejo que traiga clave la migra a SecureStore.

### H6. El timeout no cancela la petición

**Comprobado.** `withTimeout` en `aiComplete.ts` rechaza por tiempo y no aborta `fetch`. La propuesta además corta a 10 s en `services/marketProposal.ts`. Un reintento de red puede duplicar consumo. No reintenta clave faltante, HTTP 4xx, timeout ni offline.

### H7. El costo del modelo por defecto no se estima

**Comprobado.** El modelo sugerido de Gemini es `gemini-3.8-flash` (`aiSettings.ts`). `AI_RATES` en `domain/aiUsage.ts` solo tiene `gemini-2.5-flash-lite` y `gemini-3.5-flash-lite`. Con el modelo por defecto, `aiCostUsd` devuelve `null`.

Tarifas públicas consultadas el 31 de diciembre de 2026 en la página de precios de Gemini API, modalidad Standard de pago:

| Modelo | Entrada USD / 1M | Salida USD / 1M |
| --- | --- | --- |
| `gemini-3.8-flash` | 0,75 hasta el 31/12/2026; 1,50 desde el 01/01/2027 | 3,75 hasta el 31/12/2026; 7,50 desde el 01/01/2027 |
| `gemini-3.5-flash-lite` | 0,30 | 2,50 |

El registro local no incluye el nivel gratuito ni la caché. Eso ya está documentado en `demeter/docs/AI_ARCHITECTURE.md`.

### H8. La propuesta ignora cantidades del modelo, y aun así puede pedir de más

**Comprobado.** El prompt `market-proposal` versión 2 pide comidas y prohíbe cantidades y precios (`aiPrompts.ts`). `parseMarketProposal` descarta cantidades del modelo. `usesOf` calcula `ingrediente × people × times`. `purchaseQty` redondea hacia arriba al empaque. El comentario de `buildMarketProposal` dice que el presupuesto no interviene.

Reproducción del 31 de diciembre de 2026, sin historial, fecha fija `2026-12-31`, momentos almuerzo y cena, variedad media:

| Personas | Días | Estilo | Resultado de atún |
| --- | --- | --- | --- |
| 1 | 30 | economico | 8 latas, necesidad 800 g, cena «Ensalada de atún con papa» 8 veces |
| 3 | 30 | economico | **24 latas**, necesidad 2400 g, la misma cena 8 veces |
| 4 | 30 | economico | 32 latas, necesidad 3200 g |
| 3 | 30 | variado (defecto) | La propuesta local no eligió atún |

La receta `local-atun-papa` en `domain/meals.ts` declara 200 g de atún para 2 porciones. `fromRecipe` deja 100 g por persona. El catálogo vende atún solo en lata de 100 g (`proposalCatalog.ts`). Ocho cenas × 3 personas × 100 g = 24 latas. El estilo económico favorece ingredientes `cheap`, y el atún está marcado así.

El informe de campo (`demeter/docs/INFORME_CAMPO.md`) describe la fórmula anterior: cantidad fija por persona y semana, atún ≈ 26 latas, y el modelo podía multiplicar la referencia. Esa fórmula ya no está. El síntoma de ~24–27 latas sigue siendo alcanzable por otro camino. La prueba `proposalScenario.check.mjs` solo exige que la necesidad de atún sea menor de 40 g por persona y día. 2400 / (3 × 30) = 26,7 g, así que la prueba pasa con 24 latas.

`idealMonthlyMarket` en `domain/stats.ts` sí usa historial: mediana de cantidad en meses completos, y solo publica si hay al menos 3 meses. La propuesta de mercado no usa esa mediana como techo.

### H9. El presupuesto mensual no alimenta la propuesta

**Comprobado.** `settings.monthlyBudget` se edita en Ajustes y se usa en el resumen de Estadísticas. El perfil de la propuesta tiene su propio `budget`, y ese valor solo clasifica el total como dentro o fuera. No cambia cantidades.

### H10. No hay generación programada

**Comprobado.** La propuesta se genera cuando la pantalla llama `generateMarketProposal`. No hay cola, borrador remoto ni trabajo en segundo plano.

### H11. El sync con Delfos no autentica

**Comprobado.** `syncTripToDelfos` hace `POST` a `{delfosApiBase}/api/expenses` sin token. Hoy no es un riesgo de producción porque `delfosSync` está en `false`. No debe encenderse como sustituto de la sincronización de MercApp.

### H12. Borrar datos es local y completo

**Comprobado.** `deleteAppData('all')` borra claves `demeter_`, `mercapp_` y del tour, y la clave de IA. No hay cuenta remota que borrar. El texto de Ajustes promete dejar la app como recién instalada.

### H13. La documentación de Delfos no describe MercApp

**Comprobado.** `docs/00_vision.md` y `docs/01_arquitectura.md` describen el copiloto de finanzas en Flask y Astro. La fuente de verdad de MercApp está en `demeter/docs/`. Un cambio de SaaS en MercApp no debe rediseñar Delfos.

---

## 5. Matriz de riesgos

| Id | Riesgo | Severidad | Evidencia | Momento |
| --- | --- | --- | --- | --- |
| R1 | Una propuesta o un borrador automático pide decenas de empaques | Alta | H8, reproducción de 24 latas | Antes de automatizar |
| R2 | Subir el JSON entero a la nube y perder el modo sin red | Alta | H1, H4 | Diseño de sync |
| R3 | Restaurar o iniciar sesión duplica o pisa compras | Alta | H3, `uid()` | Migración |
| R4 | RLS mal puesto expone el mercado de otro hogar | Alta | Hoy no hay RLS; el riesgo nace con las tablas | Beta con cuentas |
| R5 | La clave administrada o la `service_role` llega al cliente | Alta | Hoy la clave BYOK ya se separa del JSON; la administrada no existe | IA administrada |
| R6 | Clave de IA legible en el preview web | Media | H5 | Si la web es canal real |
| R7 | Fotos en base64 inflan almacenamiento y sync | Media | H4 | Antes de sync de historial |
| R8 | Timeout sin abortar y un reintento cobran dos veces | Media | H6 | Cuotas |
| R9 | Costo desconocido del modelo por defecto | Media | H7 | Plan Premium |
| R10 | Precio o búsqueda dependen de terceros sin contrato de cuota | Media | `priceSearch.ts`, `webSearch.ts` | Comercial |
| R11 | Proyecto Free de Supabase se pausa a la semana sin uso | Media | Página de precios de Supabase, plan Free | Beta pública |
| R12 | Edge Function con poco CPU para OCR o para generar muchos hogares | Media | Límites: 2 s de CPU, 150 s de espera en Free, 400 s en Pro | Cron |
| R13 | Borrar la cuenta deja JWT vivo hasta que expire | Media | Documentación de sesiones de Supabase Auth | Borrado de cuenta |
| R14 | Usar la suscripción de ChatGPT como si fuera una API key | Media | Ver sección 9 | BYOK |
| R15 | Encender el sync a Delfos sin autenticación | Baja hoy | H11, flag apagado | Si se reactiva |

---

## 6. Arquitectura objetivo con Supabase

**Recomendación.** Persistencia híbrida, con el teléfono como copia de trabajo.

```mermaid
flowchart LR
  subgraph phone [Teléfono]
    UI[Pantallas]
    Domain[Dominio]
    Local[(AsyncStorage y archivos)]
    Outbox[Cola local]
  end
  subgraph supa [Supabase]
    Auth[Auth]
    DB[(Postgres con RLS)]
    Store[Storage de fotos]
    Fn[Edge Functions]
    Cron[Cron]
  end
  Provider[Proveedor de IA]
  UI --> Domain
  Domain --> Local
  Local --> Outbox
  Outbox --> DB
  UI --> Auth
  Fn --> DB
  Fn --> Provider
  Cron --> Fn
  UI --> Fn
  Local --> Store
```

Qué hace cada pieza:

- **Auth.** Registro, sesión y recuperación. El cliente usa la clave publicable. La `service_role` solo vive en funciones.
- **Postgres.** Copia de sincronización del hogar, no el único lugar donde se puede armar el mercado.
- **RLS.** Toda tabla expuesta filtra por membresía del hogar. El rol autenticado solo no autoriza filas.
- **Storage.** Fotos de producto y factura. Políticas por prefijo de hogar.
- **Edge Functions.** IA administrada, validación de compra de la tienda, invitaciones y borrado de cuenta. La generación de un borrador cabe aquí si reutiliza el dominio y no llama al modelo para las cantidades.
- **Cron.** Un trabajo que encola hogares con generación activa. No un trabajo por hogar si el número crece. La documentación de Cron recomienda no pasar de unos 8 trabajos concurrentes y de 10 minutos por trabajo.

Dónde Supabase no alcanza:

- El motor de cantidades debe correr con las mismas funciones de `domain/marketProposal.ts`. Meter esa regla solo en SQL la duplica.
- La clave BYOK no debe guardarse en Postgres. Se queda en SecureStore. Si más adelante se sincroniza entre dispositivos del mismo usuario, hace falta un cofre con cifrado en el dispositivo, no una columna legible.
- Realtime no es necesario para la beta. El mercado en el pasillo del supermercado tiene que funcionar con la copia local.
- El plan Free sirve para un prototipo interno. Una beta con usuarios reales necesita un proyecto que no se pause y copias de seguridad. En la página de precios consultada, Pro figura en USD 25 al mes, con 8 GB de disco, 100 000 usuarios activos mensuales y 2 millones de invocaciones de Edge Functions.

La app sigue abriendo y comprando sin sesión. La cuenta se pide cuando el usuario activa nube, hogar o IA administrada.

---

## 7. Diagrama entidad-relación propuesto

Las entidades de la lista pedida se adaptan al modelo real. No se duplica el carrito como otra lista distinta del viaje.

| Pedido | En MercApp hoy | Tabla propuesta |
| --- | --- | --- |
| profiles | No hay usuario. El perfil de compra es `shopProfile` y el alimentario es `planning.profile` | `profiles` |
| households | No existe | `households` |
| household_members | No existe | `household_members` |
| household_invitations | No existe | `household_invitations` |
| shopping_lists | El viaje abierto o en caja es la lista | `trips` con `status` |
| purchases | El viaje cerrado es la compra | el mismo `trips` |
| products | `products` y `CartItem` | `products` y `trip_items` |
| receipts | `trip.receipt` | columnas y ruta de Storage en `trips` |
| budgets | `budget` del viaje, `budgetDefault`, `monthlyBudget`, `planning.profile.budget` | columnas de `households` y del viaje; no una tabla aparte al inicio |
| subscriptions | No existe | `subscriptions` |
| ai_usage | `demeter_ai_usage_v1` | `ai_usage`, autoritativa en el servidor para el plan administrado |

```mermaid
erDiagram
  profiles ||--o{ household_members : pertenece
  households ||--o{ household_members : tiene
  households ||--o{ household_invitations : invita
  households ||--o{ trips : registra
  households ||--o{ products : cataloga
  households ||--|| household_planning : planifica
  households ||--o{ subscriptions : contrata
  households ||--o{ ai_usage : consume
  trips ||--o{ trip_items : contiene
  products ||--o{ price_history : cotiza
  trips ||--o{ price_history : origina

  profiles {
    uuid id PK
    text display_name
  }
  households {
    uuid id PK
    int monthly_budget
    int default_trip_budget
    text currency
  }
  household_members {
    uuid household_id FK
    uuid user_id FK
    text role
  }
  household_invitations {
    uuid id PK
    uuid household_id FK
    text email
    text role
    timestamptz expires_at
  }
  trips {
    uuid id PK
    uuid household_id FK
    text status
    int budget
    text receipt_path
  }
  trip_items {
    uuid id PK
    uuid trip_id FK
    text name
    numeric qty
    text unit
    int amount
  }
  products {
    uuid id PK
    uuid household_id FK
    text name_key
  }
  price_history {
    uuid id PK
    uuid product_id FK
    uuid trip_id FK
    numeric unit_price
  }
  household_planning {
    uuid household_id PK
    jsonb profile
    jsonb proposal_draft
  }
  subscriptions {
    uuid household_id FK
    text plan
    text status
  }
  ai_usage {
    uuid id PK
    uuid household_id FK
    text feature
    int input_tokens
    int output_tokens
  }
```

`household_planning` guarda el JSON de `planning` que ya valida `normalizePlanning`. Partirlo en tablas de recetas y comidas puede esperar a que haya edición concurrente real.

Roles mínimos: `owner`, `editor`, `viewer`. El owner invita, cambia el plan y borra el hogar. El editor registra y cierra. El viewer consulta. Un usuario nuevo recibe un hogar propio en el mismo acto del registro, para no dejar la cuenta sin sitio donde escribir.

RLS, en todas las tablas de hogar:

- `SELECT`, `INSERT`, `UPDATE` y `DELETE` exigen membresía. `UPDATE` lleva `USING` y `WITH CHECK`.
- La membresía se lee de `household_members`, no de `user_metadata`.
- `subscriptions` y el conteo autoritativo de `ai_usage` no se escriben desde el cliente.
- Las vistas, si aparecen, usan `security_invoker`.
- Una función `SECURITY DEFINER` solo en un esquema no expuesto, y solo si RLS no puede expresar la invitación.

Borrado: el usuario pide borrar la cuenta; una función revoca sesiones, borra membresías y, si era el único owner, borra el hogar y los objetos de Storage. El teléfono conserva la copia local hasta que la persona confirme el borrado local. Cerrar sesión no borra el disco: deja de sincronizar y quita los tokens.

Amenazas principales: lectura cruzada entre hogares, invitación reenviada, foto en URL adivinable, clave administrada en el binario, prompt que incluye alergias y se registra en logs, y un cliente que declara su propio plan Premium.

---

## 8. Estrategia de migración y sincronización

### Qué debe seguir sin red

**Recomendación**, alineada con lo que hoy ya funciona offline:

- Compra abierta, alta, edición, cierre y total.
- Historial ya descargado, catálogo, presupuestos y preferencias.
- Propuesta local, recetas locales y recordatorios de vencimiento.
- Parser de voz o texto. La IA en la nube puede fallar; el registro manual no.

Pueden exigir red: inicio de sesión, invitación, IA administrada, búsqueda web de precios y la primera bajada en un teléfono nuevo.

### Comparación

| Enfoque | Qué pasa sin red | Qué pasa al cambiar de teléfono | Encaje con MercApp |
| --- | --- | --- | --- |
| Cloud-first | El mercado se detiene o queda a medias | Simple si hay red | Malo. Contradice el uso en tienda |
| Local-first con sync | La compra sigue | Hay que fusionar | Bueno, si la fusión es por entidad |
| Híbrido | Igual que local-first para operar | La nube es réplica y punto de encuentro del hogar | El recomendado |

El híbrido guarda en el teléfono el mismo modelo de hoy y sube cambios cuando hay sesión y red. La nube no reemplaza `demeter_mercado_v1` en el primer día.

### Migración sin pérdida ni duplicado

1. La persona sigue usando la app sin cuenta. No se toca el JSON.
2. Al crear la cuenta, se crea un hogar y se ofrece «Subir los datos de este teléfono».
3. La subida es idempotente: cada viaje, ítem y producto lleva un UUID nuevo guardado junto al id local. Reintentar no crea otra compra.
4. Si el hogar ya tiene datos, no se llama a `restoreFromBackupObject`. Se muestra un resumen y se fusiona.
5. El respaldo JSON versión 1 sigue existiendo como salida de emergencia.

Fusión:

- Viaje cerrado: se conserva. Si el mismo UUID ya está, no se duplica. Si dos cierres distintos tienen id distinto, ambos entran.
- Viaje abierto: solo puede haber uno activo por hogar. Si hay dos, se conservan los dos como borrador y la persona elige cuál sigue.
- Ítem: gana la edición con `updatedAt` más reciente. El conflicto de cantidad o precio se muestra; no se promedia.
- Borrado: lápida con fecha, no ausencia. Si no, el otro teléfono resucita el producto.
- Catálogo: la clave sigue siendo el nombre plegado, ahora dentro del hogar. El historial de precios se une por viaje de origen.
- Fotos: se suben aparte. Si la subida falla, el viaje ya está y la foto queda pendiente.

Cierre de sesión: se borran tokens y se detiene la cola. Los datos locales permanecen, marcados como de ese hogar, hasta que la persona pida borrarlos. Pérdida de red: la cola reintenta con espera creciente y el mismo identificador de operación.

Cambiar de dispositivo: iniciar sesión, bajar el hogar, y solo entonces reemplazar una instalación vacía. Si el teléfono nuevo ya tiene compras, se aplica la misma fusión.

---

## 9. Arquitectura de proveedores de IA

### Lo que ya está desacoplado

**Comprobado.**

- Las pantallas no llaman al modelo. El cliente único es `completeJson`.
- Los prompts están en `domain/aiPrompts.ts`, con id y versión.
- Cada respuesta pasa por un parser del dominio. Si falla, no se guarda.
- La propuesta no acepta precios ni cantidades del modelo.
- El uso se registra sin clave, prompt, foto ni texto de error.
- Sin red, `completeJson` lanza `offline` para proveedores de nube. El registro manual sigue.

Acoplamientos que quedan: `completeJson` conoce las tres formas HTTP. Agregar el proveedor administrado es una rama más, como ya dice `AI_ARCHITECTURE.md`. El dominio no debe importar Supabase.

### Dos modos

**BYOK, el modo actual.** La persona pega una API key. La app llama al proveedor. El registro local es informativo. El servidor no puede fiarse de ese conteo para cobrar.

**IA administrada.** El teléfono llama a una Edge Function con el JWT. La función comprueba membresía, plan y cuota, llama al proveedor con el secreto del proyecto, valida el JSON con el mismo parser y registra tokens y costo. La clave del proveedor no baja al dispositivo.

El cambio de proveedor no modifica el dominio: el servicio sigue recibiendo texto JSON.

### Clave de API y suscripción personal

**Comprobado en el código:** MercApp solo acepta una clave pegada. No hay OAuth de proveedores.

**Comprobado en documentación pública, 31 de diciembre de 2026:**

- Una suscripción de ChatGPT no es una API key de OpenAI. Son productos distintos.
- Existe «Sign in with ChatGPT» con uso del plan en la Responses API. La documentación de ese flujo lo limita a proyectos open source, proyectos personales locales y algunas apps privadas. Una app comercial publicada tiene que pasar por el formulario de interés. No es una integración disponible para la beta.
- Los créditos de API ligados a ChatGPT Pro o Business los reclama el dueño de una organización de API. No los puede canjear MercApp en nombre del usuario dentro de la app.
- Gemini, en el código actual, también entra por clave (`x-goog-api-key`). Esta auditoría no encontró un flujo OAuth de Gemini implementado ni un contrato que convierta la suscripción de consumo en credencial de API.

**Recomendación.** No prometer «entra con tu ChatGPT» en la beta. BYOK significa clave de API. La suscripción de MercApp es la IA administrada, cobrada por la tienda, con clave de MercApp en el servidor.

### Cuotas, costo y datos personales

- Cuota por hogar y por función, aplicada en la función antes de llamar al proveedor.
- Registro autoritativo: hogar, función, modelo, tokens, costo, latencia, error. Sin prompt, sin foto, sin alergias en el log.
- Al proveedor solo viaja lo que ya arma `profileForAi`: personas, días, dieta, restricciones y estilo. No el correo ni el id del hogar.
- Timeout con `AbortController`, un reintento como máximo, y la misma clave de idempotencia para no cobrar dos veces el mismo intento del usuario.
- Validación estructurada: se reutilizan `parseMarketProposal`, `parseReceipt`, `parseProductExtraction` y los demás parsers. Una respuesta inválida no descuenta como éxito de producto, aunque el proveedor sí haya cobrado tokens. Ese costo igual se registra.

---

## 10. Motor de automatización

### Qué debe decidir cada pieza

| Dato | Quién lo decide |
| --- | --- |
| Qué comidas | Reglas locales, o IA solo como elección de comidas ya validada |
| Cantidad | Dominio: porción, personas, veces, despensa, empaque |
| Techo | Historial: mediana de `idealMonthlyMarket` o cantidad habitual, cuando hay muestra |
| Precio | Historial cerrado. Si no hay precio, queda pendiente. El modelo no inventa el precio |
| Presupuesto | Techo posterior: propone sustituciones. No recorta en silencio |
| Cierre | La persona confirma el borrador |

El motor híbrido usa, en este orden:

1. Historial real de compras cerradas, excluyendo viajes de prueba y anulados. `isRealClosedTrip` ya existe en el dominio de alimentos.
2. Frecuencia de reposición y cantidad habitual, reutilizando la ventana de meses de `idealMonthlyMarket` cuando `ready` es verdadero.
3. Tamaño del hogar (`people`) y días.
4. Preferencias, exclusiones y alergias, con `foodConflict`.
5. Despensa y lotes vigentes.
6. Precio histórico y su antigüedad. Hoy un precio de más de 90 días ya se marca estimado (`STALE_PRICE_DAYS`).
7. Validación determinista: ningún empaque discreto supera el techo de historial más un margen explícito, salvo que la persona lo edite.
8. Conciliación de factura como retroalimentación del precio, no como fuente de la cantidad propuesta.

Sin historial, el motor puede usar porciones, pero tiene que limitar repeticiones de la misma proteína enlatada y mostrar que la cifra es una estimación de recetas, no un hábito. El caso de 24 latas debe fallar esa validación.

### Programación

**Recomendación.**

1. Cron diario, en hora de Bogotá, selecciona hogares con generación activa y plan que la permita.
2. Encola un trabajo por hogar. No genera todos los mercados dentro de una sola invocación.
3. La función lee viajes cerrados, planning y presupuesto. Ejecuta el mismo dominio. No le pide cantidades al modelo.
4. Guarda un borrador en `household_planning.proposal_draft`. No crea ítems en el viaje abierto.
5. La app, al abrir, muestra el borrador. La persona confirma, edita o descarta. Solo entonces `addPlannedItems` toca el carrito.

Si el teléfono está sin red, el borrador espera. La compra del día no depende de Cron.

Edge Functions puede orquestar esto. El límite de CPU de 2 s obliga a medir el dominio portado. Si la generación de un hogar no cabe, el cálculo de cantidades sigue en el teléfono y la función solo dispara el aviso. Esa alternativa es preferible a reescribir el motor en SQL.

---

## 11. Infraestructura y costos de IA

Supuestos, no mediciones de producción:

- Un hogar Premium genera 8 propuestas, 8 lecturas de factura, 20 comparaciones con foto y 30 recetas al mes.
- Tokens por llamada, supuesto conservador: propuesta 2500 de entrada y 400 de salida; factura o foto 1500 de entrada y 300 de salida; recetas 1200 de entrada y 800 de salida.
- Se usa `gemini-3.5-flash-lite` a USD 0,30 y 2,50 por millón, la tarifa que ya está en `AI_RATES`.
- No se aplica nivel gratuito, caché ni reintento. El reintento, si ocurre, suma otra llamada.
- Cambio de referencia del propio código: `COP_PER_USD = 3416` en `domain/aiUsage.ts`. Es una constante del registro, no una cotización del día.

Cuenta por hogar y mes:

| Función | Llamadas | Costo USD aproximado |
| --- | --- | --- |
| Propuesta | 8 | 0,014 |
| Factura y fotos | 28 | 0,034 |
| Recetas | 30 | 0,071 |
| Total | 66 | ≈ 0,12 |

Eso es del orden de $410 COP por hogar al mes con esos supuestos y ese modelo. Con `gemini-3.8-flash` a la tarifa vigente desde el 1 de enero de 2027 (USD 1,50 y 7,50), el mismo volumen queda cerca de 3,5 veces más, unos USD 0,41. El plan administrado no debe usar el modelo por defecto actual sin medir tokens reales.

Infraestructura, precios públicos consultados el 31 de diciembre de 2026:

| Concepto | Free | Pro |
| --- | --- | --- |
| Cuota mensual | USD 0 | USD 25 |
| Base de datos | 500 MB; el proyecto se pausa tras una semana sin actividad | 8 GB de disco |
| Auth | 50 000 usuarios activos al mes | 100 000 |
| Edge Functions | 500 000 invocaciones | 2 millones, luego USD 2 por millón |
| Storage | 1 GB | Según el plan; las fotos son el consumo a vigilar |
| Copias de seguridad | No incluidas | Diarias, 7 días |

Con 66 llamadas administradas por hogar, 2 millones de invocaciones cubren de sobra una beta de cientos de hogares. El costo que escala primero es Storage de fotos y, si se elige un modelo Flash, los tokens de salida. BYOK deja el costo de IA en la cuenta del usuario. El costo de Supabase sigue siendo de MercApp.

---

## 12. Roadmap incremental

El esfuerzo se describe por piezas que hay que tocar, no por calendario.

### P0 — Beta segura

| Incremento | Depende de | Qué cambia | Aceptación |
| --- | --- | --- | --- |
| Techo determinista de cantidades | Nada | `domain/marketProposal.ts` y su check | El escenario económico de 3 personas y 30 días no entrega 24 latas. El presupuesto sigue sin recortar en silencio. `npm run check` pasa |
| No perder el modo local | Nada | Ningún flujo actual exige red | Avión: se registra, se cierra y se consulta historial |
| Si se abre nube: Auth, hogar propio y RLS | Techo de cantidades si esa beta incluye borradores | Proyecto Supabase, tablas mínimas, políticas | Un usuario no lee el hogar de otro. Las pruebas de política fallan si se quita el filtro |

### P1 — Comercialización

| Incremento | Depende de | Qué cambia | Aceptación |
| --- | --- | --- | --- |
| Subida inicial y sync por entidad | Auth y RLS | Cola local, UUID, lápidas, Storage de fotos | Reintentar la subida no duplica viajes. Sin red, el mercado sigue |
| Invitaciones y roles | Hogares | `household_invitations` | Un viewer no cierra una compra. Una invitación vencida no entra |
| BYOK estable en nativo | Nada de pagos | Mantener SecureStore; no subir la clave | El respaldo y la sync no contienen la clave |
| IA administrada y cuotas | Auth, plan | Edge Function, `ai_usage` de servidor | Sin plan, la función responde cuota y la app usa la vía local |
| Entitlements en servidor | Cuenta de tienda | `subscriptions` escrita solo por webhook | El cliente no puede concederse Premium |
| Borrador programado | Motor acotado y sync | Cron y función | El borrador no entra al carrito sin confirmación |

### P2 — Después

| Incremento | Por qué puede esperar |
| --- | --- |
| Realtime entre integrantes | La cola al abrir la app alcanza para la beta |
| Varios hogares por usuario | Un hogar por cuenta cubre el inicio |
| OAuth de planes de consumo | No está disponible para esta app comercial |
| Partir `planning` en muchas tablas | El JSON validado ya migra |
| Encender sync hacia Delfos | Es otro producto y hoy no autentica |

---

## 13. Estrategia de pruebas

**Unitarias.** Seguir con `*.check.mjs`. El techo de cantidades necesita un caso que falle con 24 latas y otro que respete una edición manual. Los parsers de IA siguen siendo la red de seguridad de respuestas.

**Integración.** Cuando exista el adaptador, un check con AsyncStorage de prueba: guardar, simular cola, reintentar y comprobar que el viaje aparece una sola vez. El store ya tiene `store.integration.check.mjs` como patrón.

**Seguridad.** Pruebas de RLS con dos usuarios y dos hogares: lectura, escritura, cambio de `household_id` y acceso a Storage. Prueba de que la función administrada rechaza un JWT ausente, un hogar ajeno y un plan vencido. Ninguna prueba imprime claves.

**E2E.** Conservar los guiones web actuales como regresión de la app local. Agregar, cuando haya backend de prueba: registro, subida, segundo dispositivo simulado, borrador y confirmación. La certificación en teléfono sigue en `PRUEBAS_PENDIENTES.md`: voz, cámara y notificaciones no quedan cubiertas solo con la web.

**Regresión mínima de cada incremento.** `cd demeter && npm run check`. Si el incremento toca propuesta, además el escenario de la sección 10. Si toca interfaz, el E2E del flujo cambiado.

---

## 14. Qué posponer

- Pasarela de pagos y cualquier cobro dentro de la app. Las tiendas exigen su propio sistema de compra para bienes digitales; eso se diseña después, con validación en servidor.
- Reescribir MercApp en Clean Architecture. El ADR 0001 sigue siendo válido si el adaptador queda en `services/`.
- Meter la clave BYOK en Supabase.
- Generar el mercado solo en el servidor y dejar el teléfono como visor.
- Sustituir el parser local por el modelo.
- Pedirle al modelo precios o cantidades.
- Realtime, varios hogares, panel de administración y analítica de producto.
- OAuth de ChatGPT o de otra suscripción de consumo.
- Unificar la libra de 500 g. `docs/MODELO_PRODUCTO.md` dice que cambiarla exige migración explícita.
- Sincronizar con Delfos como atajo de nube.

---

## Clasificación de recomendaciones

**P0**

- Acotar cantidades de la propuesta con historial o con un límite explícito cuando no hay historial.
- No automatizar borradores mientras el caso de 24 latas siga pasando.
- Mantener compra, historial y cierre sin red.
- Si se crea el proyecto cloud: RLS en cada tabla expuesta, sin `service_role` en la app, sin clave administrada en el cliente.
- No usar el plan Free pausable como entorno de una beta con datos reales.

**P1**

- Sync híbrido por entidad, con UUID, lápidas y fotos en Storage.
- Invitaciones, roles y borrado de cuenta con revocación de sesión.
- IA administrada con cuota y registro autoritativo.
- Entitlements validados en servidor.
- Estimar costo con el modelo que realmente se vaya a ofrecer, incluidas las tarifas desde el 1 de enero de 2027.

**P2**

- Realtime, varios hogares, panel interno, OAuth de terceros y partición fina de `planning`.

---

## Primer incremento

El primer incremento es el techo determinista de la propuesta. No incluye Supabase.

Por qué va primero: el motor ya calcula por comidas y ya ignora las cantidades del modelo, pero con estilo económico, 3 personas y 30 días todavía propone 24 latas de atún. Un Cron que copie ese resultado a un borrador repetiría el error sin que nadie lo hubiera pedido en pantalla.

Archivos existentes que afectaría:

- `demeter/src/domain/marketProposal.ts` — `consolidate`, `makeItem` y `purchaseQty`, para aplicar el techo después de calcular la necesidad.
- `demeter/src/domain/stats.ts` — solo si el techo reutiliza la mediana de `idealMonthlyMarket`; no hace falta cambiar su firma si la propuesta lee el historial que ya recibe.
- `demeter/src/domain/proposalScenario.check.mjs` — el caso económico de 3 personas y 30 días, y un caso con historial.
- `demeter/src/services/marketProposal.ts` — únicamente si el borrador tiene que guardar el motivo del recorte. La pantalla no debería calcular el techo.

No entrarían en ese incremento: `store.ts`, Auth, tablas, Edge Functions, pagos ni el parser.

Cómo comprobar que no hay regresión:

1. `cd demeter && npm run check`.
2. Repetir el escenario de esta auditoría: estilo `economico`, 3 personas, 30 días, almuerzo y cena, sin historial. La cantidad de atún tiene que quedar por debajo de un techo escrito en la prueba, y cada ítem tiene que seguir justificando su necesidad con las comidas.
3. Un historial con compras habituales de atún no puede ser superado por la propuesta, salvo edición manual.
4. Dieta, alergias, despensa y precios pendientes siguen pasando en `proposalScenario.check.mjs`.
5. Sin red, generar la propuesta local y llevarla al carrito sigue funcionando.

La implementación queda detenida hasta que este informe se apruebe.
