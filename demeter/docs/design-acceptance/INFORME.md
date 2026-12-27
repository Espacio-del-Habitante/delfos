# Informe final de aceptación del rediseño

Pruebas ejecutadas en Chrome web con datos ficticios y almacenamiento aislado. Las respuestas del LLM fueron simuladas. La revisión independiente inicial está en [QA.md](QA.md); este informe registra la repetición después de corregir los defectos.

## Matriz de aceptación

| ID | Escenario | Resultado web | Evidencia |
|---|---|---|---|
| B01 | Registrar tres productos, verificar presupuesto y persistencia | PASS | Total $53.750, disponible $46.250 y 53,75 %; los datos persisten al recargar. |
| B02 | Registrar carne por kilos y dos cubetas de huevos | PASS | Carne $300.000, dos cubetas de huevos x30 por $21.000, total $321.000 y disponible $79.000 (80,25 %). La interfaz muestra «huevos x30» y «2 cubetas», sin escribir explícitamente «60 huevos»; la prueba de dominio verifica 60 huevos. |
| B03 | Convertir 750 gramos desde el precio por kilo | PASS | 750 g a $32.000/kg cuestan $24.000 con dos formas de escribir la entrada. |
| B04 | Aclarar precio total o por kilo antes de guardar | PASS | La aplicación pide aclaración antes de modificar el carrito; cada confirmación guarda el importe correspondiente. |
| B05 | Rechazar cantidades y precios inválidos sin cambiar el carrito | PASS | Se rechazan las cantidades negativas, el precio cero y el precio no numérico. El producto conserva su precio anterior. |
| B06 | Consultar tres meses cerrados y el acumulado | PASS | Importes, cantidades de compras y acumulado $346.776 correctos. Porcentajes: 71,78 %, 88,73 % y 70,67 %. |
| B07 | Anular una compra y excluir compras abiertas, de prueba y anuladas | PASS | Tras anular la compra, enero queda en $92.700 y el acumulado en $306.376. Se excluyen compras abiertas, de prueba y anuladas. |
| B08 | Interactuar con el gráfico mensual y distinguir el mes en curso | PASS | El gráfico muestra el valor exacto de cada mes; las comparaciones entre meses cerrados son correctas y diciembre se identifica como mes en curso. El porcentaje del presupuesto de diciembre también presenta D02. |
| B09 | Abrir el detalle de proteína del mismo mes | PASS | Las siete categorías y el detalle de proteína corresponden al mismo mes; proteína representa 45,52 %. |
| B10 | Consultar la serie de precios de huevos y sus fechas | PASS | Se muestran la serie, sus fechas, los cambios de 5,56 %, 0 % y 2,63 %, y el acumulado de 8,33 %. Repetido después de actualizar el selector de la prueba. |
| B11 | Comparar café de 500 gramos y de un kilo | PASS | Café pasa de $40.000/kg a $38.000/kg: −$2.000/kg y −5 %. Repetido después de actualizar el selector de la prueba. |
| B12 | Conciliar el detalle de la compra con una factura mayor | PASS | Detalle $107.676, factura $110.000 y diferencia $2.324; las categorías conservan sus importes. |
| B13 | Separar compras a ambos lados de la medianoche de Bogotá | PASS | Los dos lados de la medianoche de Bogotá se asignan al mes correcto, tanto con datos preparados como al cerrar compras desde la interfaz. |
| B14 | Mostrar la canasta habitual solo con tres meses completos | PASS | La canasta requiere tres meses completos, incluye productos presentes en al menos dos y muestra la fórmula a petición. |
| B15 | Editar sin conexión, cerrar dos veces y restaurar un respaldo | PASS | Alta y edición sin conexión, recarga, doble pulsación al cerrar, dos respaldos inválidos y restauración de un respaldo ficticio: `e2e-design`. Timeout y respuesta inválida del LLM: E29, E2E-G2, E2E-G3 y E2E-G4. |
| F01 | Resumen del presupuesto en cuatro anchos | PASS | En 320, 375, 390 y 430 px, el total blanco, el disponible y el progreso son visibles y completos. |
| F02 | Navegación flotante, teclado y final de listas en cuatro anchos | PASS | Cinco pestañas de solo iconos, con nombres accesibles y estado seleccionado, de 49 × 49 px. Separación inferior de 12 px, o 46 px con un área segura inferior emulada de 34 px. Teclado simulado y navegación con Tab y Enter correctos; el final de las listas queda accesible al desplazarse. |
| F03 | Volver y editar el cuestionario y agregar dos de tres sugerencias | PASS | El cuestionario conserva las respuestas al volver, agregar dos de tres sugerencias no duplica productos y las preferencias persisten. |
| F04 | Navegar de mes a categoría y producto y volver al mismo periodo | PASS | En los cuatro anchos, la navegación de mes a categoría y producto restaura el periodo y los valores al volver. |
| F05 | Filtrar y ordenar cambios de precio | PASS | Filtros de subida, bajada y sin cambios, orden y producto sin comparación correctos. Repetido después de actualizar el selector de la prueba. |
| F06 | Revisar fotografías simuladas y recuperarse de imágenes inválidas | PASS | Fotografías y OCR simulados: revisión editable, imagen inválida, respuesta inválida y alternativa manual. No se registra nada en el carrito antes de confirmar. |
| F07 | Registrar vencimientos pasados, de hoy y futuros sin avisos amarillos | PASS | Vencimientos pasados, actuales y futuros, dos lotes y consumo persistente en los cuatro anchos, sin alertas amarillas. Compra sin fecha y recordatorios denegados: E19–E24. |
| F08 | Editar porciones y consultar preferencias desde recetas y ajustes | PASS | Cambio de porciones y gramajes, persistencia y consulta de preferencias y alergias. La nutrición se identifica como estimación con fuente USDA; también E15–E18. |
| F09 | Revisar textos, imágenes y diseño de todas las secciones en cuatro anchos | PASS | Cinco secciones, estados vacíos, carga, error del LLM y recorrido inicial en los cuatro anchos. No se detectaron textos técnicos ni desbordamiento horizontal. El logo y las ilustraciones son locales. |
| F10 | Contraste, controles táctiles, accesibilidad y movimiento reducido | PASS | La auditoría no detectó textos habilitados con contraste inferior a 4,5:1, controles menores de 44 × 44 px ni controles sin nombre accesible en las pantallas revisadas. El foco permanece en el diálogo y no se observó desplazamiento del diálogo con movimiento reducido. Repetido después de actualizar el selector de la prueba. |

## Suites

| Suite | Resultado final |
|---|---|
| `npm run check` (unitarias, integración, TypeScript y cálculos de aceptación) | PASS |
| `scripts/e2e-design.mjs` | 25 PASS, 0 FAIL, 0 BLOCKED. La ejecución completa tuvo 21 PASS y 4 FAIL (B10, B11, F05, F10) porque el selector no encontraba la sección después de agregar su ilustración. Se corrigió el selector y los cuatro escenarios pasaron al repetirlos. |
| `scripts/e2e-evolution.mjs` | 29 PASS, 0 FAIL, 0 BLOCKED |
| `scripts/e2e-remediation.mjs` | 32 PASS, 0 FAIL, 2 BLOCKED |
| `scripts/visual-design.mjs` | PASS: 26 capturas finales en 320 y 430 px. QA independiente capturó 52 en 320, 375, 390 y 430 px. |

Resultados: [final-results.json](final-results.json). Las suites adicionales ejecutadas por QA independiente están en [QA.md](QA.md).

## Comprobaciones bloqueadas

| Comprobación | Estado | Motivo |
|---|---|---|
| Android/iOS, lector de pantalla, teclado y áreas seguras reales | BLOCKED | No hay emulador ni dispositivo nativo. En web se emularon las áreas seguras. |
| Cámara real y denegación de su permiso | BLOCKED | Solo se probó el flujo web y fotografías simuladas. |
| Notificaciones nativas | BLOCKED | Se probaron notificaciones simuladas y avisos web. |
| Proveedor LLM real | BLOCKED | No hay credenciales reales. |
| Restauración del respaldo histórico real (E2E-21) | BLOCKED | Falta el archivo histórico. La restauración de un respaldo ficticio pasó. |

## Regresiones y limitaciones

- D01 corregido: un precio no numérico muestra un error y conserva el producto anterior. Vaciar el campo sigue permitiendo dejar un producto sin precio.
- D02 corregido: el porcentaje del presupuesto muestra como máximo dos decimales.
- D03 corregido: «Tu mercado habitual» explica cuando hay suficientes meses pero ningún producto se repite.
- D04 pendiente: durante el QA independiente se perdió una vez un carácter al escribir rápidamente «Café». No se reprodujo en 48 intentos adicionales y E28 pasó en la ejecución final.
- D05 pendiente: «papa 2 kg por 8000 en total» conserva «papa 2 kg» como nombre. La cantidad y el importe son correctos. El analizador agrega la medida al nombre cuando aparece después del producto; cambiarlo afectaría también nombres de presentaciones existentes.
- Las categorías del editor se desplazan horizontalmente en pantallas pequeñas, por lo que una categoría puede verse parcialmente en el borde.
- La suite histórica `e2e-acceptance.mjs` conserva expectativas anteriores. En el QA independiente tuvo 23 PASS, 8 FAIL y 3 BLOCKED; los ocho fallos pasaron en `e2e-remediation.mjs`.
- No se eliminaron funcionalidades. Los únicos archivos eliminados fueron el logo y el símbolo anteriores, reemplazados por la identidad aprobada.
- No se publicó en tiendas ni se desplegó a producción. Las comprobaciones bloqueadas impiden declarar la aplicación lista para producción.

## Comparaciones antes y después

### 320 px

| Pantalla | Antes | Después | Comparación |
|---|---|---|---|
| ajustes | [Antes](before/320-ajustes.jpg) | [Después](after/320-ajustes.jpg) | [Ver comparación](comparacion/320-ajustes.jpg) |
| comparar | [Antes](before/320-comparar.jpg) | [Después](after/320-comparar.jpg) | [Ver comparación](comparacion/320-comparar.jpg) |
| editar-producto | [Antes](before/320-editar-producto.jpg) | [Después](after/320-editar-producto.jpg) | [Ver comparación](comparacion/320-editar-producto.jpg) |
| estadisticas-vacio | [Antes](before/320-estadisticas-vacio.jpg) | [Después](after/320-estadisticas-vacio.jpg) | [Ver comparación](comparacion/320-estadisticas-vacio.jpg) |
| estadisticas | [Antes](before/320-estadisticas.jpg) | [Después](after/320-estadisticas.jpg) | [Ver comparación](comparacion/320-estadisticas.jpg) |
| historial-vacio | [Antes](before/320-historial-vacio.jpg) | [Después](after/320-historial-vacio.jpg) | [Ver comparación](comparacion/320-historial-vacio.jpg) |
| historial | [Antes](before/320-historial.jpg) | [Después](after/320-historial.jpg) | [Ver comparación](comparacion/320-historial.jpg) |
| mercado-carrito | [Antes](before/320-mercado-carrito.jpg) | [Después](after/320-mercado-carrito.jpg) | [Ver comparación](comparacion/320-mercado-carrito.jpg) |
| mercado-vacio | [Antes](before/320-mercado-vacio.jpg) | [Después](after/320-mercado-vacio.jpg) | [Ver comparación](comparacion/320-mercado-vacio.jpg) |
| mercado | [Antes](before/320-mercado.jpg) | [Después](after/320-mercado.jpg) | [Ver comparación](comparacion/320-mercado.jpg) |
| propuesta | [Antes](before/320-propuesta.jpg) | [Después](after/320-propuesta.jpg) | [Ver comparación](comparacion/320-propuesta.jpg) |
| recetas | [Antes](before/320-recetas.jpg) | [Después](after/320-recetas.jpg) | [Ver comparación](comparacion/320-recetas.jpg) |
| vencimientos | [Antes](before/320-vencimientos.jpg) | [Después](after/320-vencimientos.jpg) | [Ver comparación](comparacion/320-vencimientos.jpg) |

### 430 px

| Pantalla | Antes | Después | Comparación |
|---|---|---|---|
| ajustes | [Antes](before/430-ajustes.jpg) | [Después](after/430-ajustes.jpg) | [Ver comparación](comparacion/430-ajustes.jpg) |
| comparar | [Antes](before/430-comparar.jpg) | [Después](after/430-comparar.jpg) | [Ver comparación](comparacion/430-comparar.jpg) |
| editar-producto | [Antes](before/430-editar-producto.jpg) | [Después](after/430-editar-producto.jpg) | [Ver comparación](comparacion/430-editar-producto.jpg) |
| estadisticas-vacio | [Antes](before/430-estadisticas-vacio.jpg) | [Después](after/430-estadisticas-vacio.jpg) | [Ver comparación](comparacion/430-estadisticas-vacio.jpg) |
| estadisticas | [Antes](before/430-estadisticas.jpg) | [Después](after/430-estadisticas.jpg) | [Ver comparación](comparacion/430-estadisticas.jpg) |
| historial-vacio | [Antes](before/430-historial-vacio.jpg) | [Después](after/430-historial-vacio.jpg) | [Ver comparación](comparacion/430-historial-vacio.jpg) |
| historial | [Antes](before/430-historial.jpg) | [Después](after/430-historial.jpg) | [Ver comparación](comparacion/430-historial.jpg) |
| mercado-carrito | [Antes](before/430-mercado-carrito.jpg) | [Después](after/430-mercado-carrito.jpg) | [Ver comparación](comparacion/430-mercado-carrito.jpg) |
| mercado-vacio | [Antes](before/430-mercado-vacio.jpg) | [Después](after/430-mercado-vacio.jpg) | [Ver comparación](comparacion/430-mercado-vacio.jpg) |
| mercado | [Antes](before/430-mercado.jpg) | [Después](after/430-mercado.jpg) | [Ver comparación](comparacion/430-mercado.jpg) |
| propuesta | [Antes](before/430-propuesta.jpg) | [Después](after/430-propuesta.jpg) | [Ver comparación](comparacion/430-propuesta.jpg) |
| recetas | [Antes](before/430-recetas.jpg) | [Después](after/430-recetas.jpg) | [Ver comparación](comparacion/430-recetas.jpg) |
| vencimientos | [Antes](before/430-vencimientos.jpg) | [Después](after/430-vencimientos.jpg) | [Ver comparación](comparacion/430-vencimientos.jpg) |

Splash actualizado: [captura](after/390-splash.jpg).

## Recursos gráficos

El logo y el icono aprobados están en `demeter/assets/brand/`. Las 12 ilustraciones 3D están en `demeter/assets/3d/`, en WebP de 512 y 256 px y PNG de 256 px. El catálogo está en `demeter/assets/catalog.json` y se carga desde `demeter/src/shared/assets.tsx`.

## Documentación

- [Arquitectura](../ARQUITECTURA.md)
- [Design System y catálogo de componentes](../DESIGN_SYSTEM.md)
- [Inventario de pantallas y decisiones de diseño](../REDISENO.md)
