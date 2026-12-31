# MercApp — Arquitectura (Expo)

Fuente de verdad para auditar el código móvil. Deliberadamente simple: **features + services + domain**, alineado al espíritu de Delfos (sin Clean Architecture con UseCases/IoC).

Revisado con el árbol real de `demeter/src/` (nov 2026).

```
App.tsx
  └── src/app/AppRoot.tsx              # shell + BottomNav (píldora)
        ├── features/mercado/
        │     screens/MercadoScreen    # carrito, hábitos, perfil, FAB + composer
        │     components/
        │       CheckoutSheet          # cierra + foto factura (sin sync)
        │       ItemEditSheet          # qty/precio/foto + búsqueda
        │       InAppBrowser           # cards de precios
        │       VerticalWheel
        ├── features/recipes/          # propuestas de recetas (IA bajo demanda / local)
        ├── features/history/          # lista + detalle “Qué compramos” + sync lote
        ├── features/stats/            # resumen, ideal mensual, categorías, sparks
        ├── features/settings/         # perfil, backup, Delfos, IA
        └── features/onboarding/       # splash y recorrido
              │
              ▼
        services/   store, speech, recipes, backup, priceSearch, webSearch, aiComplete, secureSecrets, syncDelfos
        domain/     parseUtterance, money, dates, units, stats, cartLine, recipes, aiPrompts
        shared/     theme, ui, uiCopy, alerts, AlertHost, ProfilePicker, format, BottomNav

Más detalle: `docs/ARCHITECTURE.md`, `docs/SYSTEM_DESIGN.md`, `docs/AI_ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/adr/`.
```

## Capas

| Capa | Puede | No debe |
|------|-------|---------|
| `app/` | Tabs, wiring de pantallas | Lógica de negocio, persistencia |
| `features/*` | UI, orquestar services/domain | Fetch crudo, fórmulas de dinero |
| `services/` | AsyncStorage, speech, HTTP, foto, AI, sync | Render UI |
| `domain/` | Funciones puras (parse, stats, ideal mensual) | React Native / AsyncStorage / fetch |
| `shared/` | Theme, format, BottomNav | Estado global |

## Navegación y safe-area

- Bottom nav: cápsula flotante con iconos y etiquetas accesibles, `navDockBottom(insets.bottom)`. Tokens visuales en `shared/theme.ts`.
- FABs / composer: `floatingDockBottom` = tope de píldora + gap.
- Listas: `contentBottomPad` para no quedar bajo el dock.

## Persistencia

- Clave AsyncStorage: `demeter_mercado_v1`
- Modelo: `settings` (+ `shopProfile`) + `trips[]` + `products{}` + `activeTripId`
- Local-first en el teléfono.
- Backup JSON (`exportBackupObject` / `restoreFromBackupObject`) desde Ajustes.
- **API key IA:** SecureStore (Android Keystore / iOS Keychain). Nunca en AsyncStorage ni en el backup JSON. En memoria solo mientras la app corre.

## Sync a Delfos

- Gate: `FEATURES.delfosSync` en `shared/featureFlags.ts` (**off en v1 tienda**).
- **No** ocurre al cerrar el mercado (Checkout solo guarda).
- Pendientes = `status === 'closed' && !sync?.ok` (incluye meses sin sync y reintentos).
- `syncAllPendingToDelfos` en Historial y Ajustes: un gasto por mercado, en lote.
- Con el flag apagado: UI oculta + servicio no llama red.

## Historial y Stats (solo cerrados)

- Historial = `listClosedTrips()` → `status === 'closed'`. Un mercado abierto no aparece ahí.
- Estadísticas (barras, donut, trend, share) también sobre viajes cerrados. Productos/hábitos siguen siendo locales.

## Categorías propias

- `settings.customCategories` + helpers `addCustomCategory` / `removeCustomCategory`.
- Se mezclan con el catálogo builtin (`mergeCategories`) en Mercado, Stats e ItemEdit.

## Precio unitario

- En ItemEdit: muestra COP/unidad; al cambiar qty recalcula el total con el rate actual.
- Comparación web: `inferPackFromText` + `unitPriceAs` para ver Éxito 5 kg vs tu libra en la misma unidad.

## Stats — mercado ideal mensual

- `domain/stats.idealMonthlyMarket(products)`
- Por producto: compras / meses distintos × cantidad moda × último unitario.
- UI en Stats: “Tu ritmo · Mercado ideal mensual” (estimación, no presupuesto fijo).

## Stats en vivo (antes de cerrar)

- En Mercado, link “Ver estadísticas” (no el bloque completo: no tapa el carrito).
- Modal `TripStatsSheet` con `categoryBars` + `shareBlurb` (top 2 categorías reales).
- Ítems del carrito: swipe izquierda → Quitar (`SwipeableRow` con PanResponder).

## Stats — gadgets de gráficos

- Librería: `react-native-gifted-charts` (+ `react-native-svg`).
- Catálogo en `domain/stats.STATS_WIDGETS` (con emoji); selección en `settings.statsWidgets`.
- UI: botón “Gadgets” en Estadísticas → `WidgetPicker`; charts en `features/stats/components/ChartGadgets`.
- Widgets chart: donut categorías, barras, gasto mensual (línea/área).

## Onboarding / walkthrough

- Librería: `@wrack/react-native-tour-guide` (spotlight + tooltips, Expo/web).
- Steps en `features/onboarding/mercappTour.ts`; bootstrap en `TourBootstrap`.
- Targets: `tour-brand`, `tour-start`, `tour-nav-*`, `tour-gadgets`.
- Persistencia “una vez” vía AsyncStorage; replay desde Ajustes.

## Features

| Capacidad | Estado |
|-----------|--------|
| Carrito + voz + hábitos | ✅ |
| Stats del carrito (modal) | ✅ |
| FAB escritura + mic | ✅ |
| Búsqueda de precios + cards | ✅ |
| Historial + detalle compras | ✅ |
| Estadísticas + share + ideal mensual | ✅ |
| Gadgets charts elegibles (gifted-charts) | ✅ |
| Checkout (foto + total factura) | ✅ |
| Sync lote → Delfos | ✅ |
| Perfiles (fitness / divertido / excéntrico) | ✅ |
| Recetas IA bajo demanda (+ fallback local) | ✅ |
| Sugerencias “deberías sumar” por perfil | ✅ |
| Backup / restore JSON | ✅ |
| OCR visión de factura y conciliación | ✅ opcional al cerrar (`receipt.reconciliation`) |

## Checks auditables

```bash
cd demeter && npm run check
```

Cubre dominio, store, formato, tema, alertas, prompts de IA y `tsc --noEmit`. La lista viva está en `package.json`.

## Planificación y aprovechamiento de alimentos

Mercado incluye «Proponer mi mercado», «Comparar productos» y «Por consumir pronto». Estadísticas incluye la inflación personal y Recetas incluye «Planear mis comidas». La persistencia agrega el campo opcional `planning` y campos opcionales en los productos, compatibles con backups anteriores. Detalle y pruebas: `docs/PLANIFICACION.md`.

El registro en lenguaje natural pasa por `services/productEntry.ts`. El modelo de producto, el vocabulario aprendido y los borradores se describen en `docs/MODELO_PRODUCTO.md`.

## Presentación compartida — Soft Bento

Las pantallas de `features/` conservan la orquestación de `services/` y `domain/`. La presentación común se centraliza en:

| Módulo | Responsabilidad |
|---|---|
| `shared/theme.ts` | Tokens de color semántico, tipografía, espaciado, elevación, radios y movimiento |
| `shared/ui.tsx`, `shared/planningUi.tsx`, `shared/InfoModal.tsx`, `shared/BottomNav.tsx` | Componentes, formularios, modales y navegación |
| `shared/assets.tsx`, `shared/icons.tsx` | Logo aprobado, ilustraciones WebP con alternativa PNG e iconos |
| `shared/uiCopy.ts`, `shared/copy/` | Textos de interfaz por área |
| `shared/format.ts` | Moneda, cantidades, porcentajes y fechas en es-CO |
| `shared/appError.ts` | Mensajes comprensibles para errores |

El catálogo de componentes está en [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). El inventario de pantallas y las decisiones del rediseño están en [REDISENO.md](REDISENO.md). Este cambio no modifica la persistencia, los respaldos ni la comunicación centralizada con proveedores LLM.
