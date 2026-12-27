# Rediseño de MercApp — pantallas y decisiones

El prototipo del kit de diseño se usó como referencia visual. Se conservó la aplicación existente, su persistencia y sus funcionalidades.

## Inventario de pantallas

| Sección | Archivos en `src/` | Cambio |
|---|---|---|
| Mercado y carrito | `features/mercado/screens/MercadoScreen.tsx`, `features/mercado/components/SwipeableRow.tsx` | Logo aprobado, resumen de total y presupuesto, accesos con ilustraciones 3D y acciones de añadir y cerrar compra |
| Edición de productos | `features/mercado/components/ItemEditSheet.tsx`, `VerticalWheel.tsx` | Formulario con jerarquía entre nombre, categoría, cantidad, unidad y precio |
| Cierre, resumen y búsqueda de precios | `features/mercado/components/CheckoutSheet.tsx`, `TripStatsSheet.tsx`, `InAppBrowser.tsx` | Superficies, controles y mensajes alineados |
| Propuesta y perfil alimentario | `features/mercado/components/MarketProposal.tsx`, `features/settings/components/FoodProfileSettings.tsx` | Cinco preguntas, una por paso, con progreso, regreso y selección de productos |
| Comparación | `features/mercado/components/CompareProducts.tsx` | Precios normalizados, ahorro destacado y corrección de datos de fotografías |
| Vencimientos | `features/mercado/components/ExpiryPanel.tsx`, `ExpiryItemEditor.tsx`, `ExpiryAddProduct.tsx`, `shared/ExpiryEditor.tsx` | Aviso compacto blanco con acento coral, gestión de lotes y alimentos consumidos |
| Recetas y planificación | `features/recipes/` | Nombre, porciones, ingredientes y preparación diferenciados; nutrición identificada como estimada |
| Historial | `features/history/screens/HistoryScreen.tsx` | Compras agrupadas por mes, búsqueda, respaldo y acciones secundarias en el detalle |
| Estadísticas | `features/stats/` | Selector de periodo, indicadores Bento, gráficos interactivos y detalles de categorías y productos |
| Ajustes | `features/settings/screens/SettingsScreen.tsx` | Formularios, categorías, respaldo y configuración de ayuda automática |
| Inicio y recorrido | `features/onboarding/` | Identidad aprobada e ilustraciones en el recorrido |
| Navegación, diálogos y avisos | `shared/` | Barra flotante de iconos, modales, estados vacíos y mensajes de error |

## Decisiones de diseño

- **Distribución del color.** El verde destaca el presupuesto y las acciones principales; el violeta identifica planificación; el amarillo, comparación. Los vencimientos usan blanco y coral. El coral `#D24E58` se usa como acento y `#B42335` para texto, por contraste.
- **Mercado.** «Cerrar compra» y «Añadir» permanecen sobre la navegación mientras hay una compra activa. El encabezado del carrito también permite añadir productos, como en el prototipo.
- **Propuesta.** Las opciones son filas abiertas separadas por líneas. En pantallas de menos de 360 px, la pregunta ocupa todo el ancho y la ilustración acompaña a la descripción.
- **Ilustraciones.** Se usan con moderación en encabezados, accesos y estados vacíos. Los productos conservan sus emojis.
- **Estadísticas.** Los porcentajes de categorías muestran dos decimales. El mes en curso se compara con los mismos días del mes anterior; los meses completos se comparan entre sí. El detalle del producto separa cantidad, total pagado y precio unitario. Las fórmulas se consultan bajo demanda.
- **Historial.** Cada compra muestra fecha, establecimiento, valor pagado y productos. Las acciones secundarias están al final del detalle.
- **Navegación.** La cápsula flotante muestra solo iconos, con nombres accesibles y un círculo verde para la pestaña seleccionada.
- **Compatibilidad.** Se reutilizaron los componentes existentes y se añadieron alias donde el nombre del sistema de diseño era distinto. No se agregaron dependencias.

## Evidencia y verificación

- [Informe de aceptación](design-acceptance/INFORME.md)
- [Catálogo de componentes](DESIGN_SYSTEM.md)

## Bordes y separadores

Los campos, separadores y tarjetas usan grises claros definidos en `shared/theme.ts`: `#D8DFDA` para campos y `#ECEFEC` para separadores y tarjetas. Los indicadores de radio, casillas e interruptores usan `#A7B2AB` para que sigan siendo distinguibles. Los estados seleccionados y los errores conservan sus colores.

## Color de los botones

Los botones de acción y los filtros seleccionados que antes eran amarillos usan violeta `#6135C5` con texto blanco. El amarillo se conserva en las tarjetas y detalles de comparación y en algunos gráficos.
