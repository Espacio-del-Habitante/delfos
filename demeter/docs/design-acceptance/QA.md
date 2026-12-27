# QA independiente del rediseño de MercApp

Fecha: 27 de diciembre de 2026. Rama: `cursor/mercapp-design-qa-7303`. Versión anterior al rediseño: `27e8f9c`. Versión de la aplicación evaluada: `471c91d`.

**Conclusión:** el rediseño conserva la mayoría de los flujos y presenta una interfaz coherente en los cuatro anchos móviles. La aceptación completa queda pendiente por la pérdida del precio al editar con texto inválido (D01), el formato de porcentajes (D02) y las comprobaciones nativas que no pudieron ejecutarse.

Las pruebas se ejecutaron en Chrome web contra `http://127.0.0.1:8094/`, con datos ficticios, contextos de navegador aislados y zona horaria America/Bogota. Las respuestas del LLM fueron simuladas. No se modificó el código de la aplicación.

## Matriz de aceptación

| ID | Resultado web | Evidencia |
|---|---|---|
| B01 | PASS | Total $53.750, disponible $46.250 y 53,75 %; los datos persisten al recargar. |
| B02 | PASS | Carne $300.000, dos cubetas de huevos x30 por $21.000, total $321.000 y disponible $79.000 (80,25 %). La interfaz muestra «huevos x30» y «2 cubetas», sin escribir explícitamente «60 huevos»; la prueba de dominio verifica 60 huevos. |
| B03 | PASS | 750 g a $32.000/kg cuestan $24.000 con dos formas de escribir la entrada. |
| B04 | PASS | La aplicación pide aclaración antes de modificar el carrito; cada confirmación guarda el importe correspondiente. |
| B05 | **FAIL** | Se rechazan las cantidades negativas y el precio cero. Al reemplazar el precio por `abc`, el producto queda sin precio y aparece «Quedó guardado» (D01). |
| B06 | **FAIL** | Los importes, cantidades de compras y el acumulado $346.776 son correctos. Los porcentajes se muestran con tres decimales (D02). |
| B07 | PASS | Tras anular la compra, enero queda en $92.700 y el acumulado en $306.376. Se excluyen compras abiertas, de prueba y anuladas. |
| B08 | PASS | El gráfico muestra el valor exacto de cada mes; las comparaciones entre meses cerrados son correctas y diciembre se identifica como mes en curso. El porcentaje del presupuesto de diciembre también presenta D02. |
| B09 | PASS | Las siete categorías y el detalle de proteína corresponden al mismo mes; proteína representa 45,52 %. |
| B10 | PASS | Se muestran la serie, sus fechas, los cambios de 5,56 %, 0 % y 2,63 %, y el acumulado de 8,33 %. |
| B11 | PASS | Café pasa de $40.000/kg a $38.000/kg: −$2.000/kg y −5 %. |
| B12 | PASS | Detalle $107.676, factura $110.000 y diferencia $2.324; las categorías conservan sus importes. |
| B13 | PASS | Los dos lados de la medianoche de Bogotá se asignan al mes correcto, tanto con datos preparados como al cerrar compras desde la interfaz. |
| B14 | PASS | La canasta requiere tres meses completos, incluye productos presentes en al menos dos y muestra la fórmula a petición. Ver observación D03. |
| B15 | PASS | Alta y edición sin conexión, recarga, doble pulsación al cerrar, dos respaldos inválidos y restauración de un respaldo ficticio: `e2e-design`. Timeout y respuesta inválida del LLM: E29, E2E-G2, E2E-G3 y E2E-G4. |
| F01 | PASS | En 320, 375, 390 y 430 px, el total blanco, el disponible y el progreso son visibles y completos. |
| F02 | PASS | Cinco pestañas de solo iconos, con nombres accesibles y estado seleccionado, de 49 × 49 px. Separación inferior de 12 px, o 46 px con un área segura inferior emulada de 34 px. Teclado simulado y navegación con Tab y Enter correctos; el final de las listas queda accesible al desplazarse. |
| F03 | PASS | El cuestionario conserva las respuestas al volver, agregar dos de tres sugerencias no duplica productos y las preferencias persisten. |
| F04 | PASS | En los cuatro anchos, la navegación de mes a categoría y producto restaura el periodo y los valores al volver. |
| F05 | PASS | Filtros de subida, bajada y sin cambios, orden y producto sin comparación correctos. |
| F06 | PASS | Fotografías y OCR simulados: revisión editable, imagen inválida, respuesta inválida y alternativa manual. No se registra nada en el carrito antes de confirmar. |
| F07 | PASS | Vencimientos pasados, actuales y futuros, dos lotes y consumo persistente en los cuatro anchos, sin alertas amarillas. Compra sin fecha y recordatorios denegados: E19–E24. |
| F08 | PASS | Cambio de porciones y gramajes, persistencia y consulta de preferencias y alergias. La nutrición se identifica como estimación con fuente USDA; también E15–E18. |
| F09 | PASS | Cinco secciones, estados vacíos, carga, error del LLM y recorrido inicial en los cuatro anchos. No se detectaron textos técnicos ni desbordamiento horizontal. El logo y las ilustraciones son locales. |
| F10 | PASS | La auditoría no detectó textos habilitados con contraste inferior a 4,5:1, controles menores de 44 × 44 px ni controles sin nombre accesible en las pantallas revisadas. El foco permanece en el diálogo y no se observó desplazamiento del diálogo con movimiento reducido. |

### Comprobaciones bloqueadas

| Comprobación | Estado | Motivo |
|---|---|---|
| Aplicación nativa Android/iOS, lector de pantalla, teclado y áreas seguras reales (F02, E2E-F2) | BLOCKED | No hay emulador ni dispositivo Android/iOS. |
| Cámara real y denegación de permiso de cámara (F06) | BLOCKED | En web, «Tomar foto» abre un selector de archivos; solo se probó su cancelación. |
| Notificaciones nativas de vencimiento (F07) | BLOCKED | Se probaron las notificaciones simuladas y los avisos web. |
| Proveedor LLM real | BLOCKED | No hay credenciales reales. |
| Restauración del respaldo histórico real (E2E-21) | BLOCKED | No está disponible `mercapp-backup-2026-12-05.json`. La restauración con un respaldo ficticio sí pasó. |

## Resumen de suites

Todos los comandos se ejecutaron desde `demeter/`.

| Suite | Resultado |
|---|---|
| `npm run check`, incluido `check:evolution`, TypeScript y `designAcceptance.check.mjs` | PASS. Dominio B01–B14 y F05 correctos. |
| `node src/domain/shareBlurb.check.mjs` | PASS. |
| `scripts/e2e-evolution.mjs` | Primera ejecución: 28 PASS, 1 FAIL (E28). La repetición de E28 sin cambios dio PASS en 320, 375, 430 y 1280 px. Ver D04. |
| `scripts/e2e-remediation.mjs` | 32 PASS, 0 FAIL, 2 BLOCKED. |
| `scripts/e2e-design.mjs` | 23 PASS, 2 FAIL (B05 y B06). B06 se repitió después de corregir un selector de la prueba y mantuvo FAIL por D02; F01 se repitió para verificar la auditoría de imágenes y dio PASS. |
| `scripts/visual-design.mjs` | PASS: 52 capturas en 320, 375, 390 y 430 px, sin errores de ejecución. |
| `scripts/chaos-new-user.mjs` | PASS: 15 de 15. |
| `scripts/chaos-ui-new-user.mjs` | PASS tras corregir el selector y aceptar la confirmación de restauración: 24 comprobaciones correctas. Registró un error de consola por conexión rechazada al proveedor local, clasificado por la suite como ruido. |
| `scripts/e2e-19-rerun.mjs` | PASS: 4 compras válidas por $346.776. |
| `scripts/e2e-acceptance.mjs` | **FAIL**: 23 PASS, 8 FAIL, 3 BLOCKED. Completó los 34 escenarios después de corregir los selectores. Es una suite histórica: E2E-12 tiene un FAIL fijo y otros casos no realizan la confirmación de precios ni seleccionan los periodos actuales. Los ocho casos que fallaron (E2E-06, 12, 13, 14, 17, 19, 20 y 22) pasaron en `e2e-remediation.mjs`. |
| `scripts/e2e-finish.mjs` | PASS tras corregir los selectores: completó el recorrido sin errores. |
| `scripts/e2e-rest.mjs` | PASS tras corregir los selectores: completó el recorrido sin errores. |
| `scripts/e2e-followup.mjs` | PASS tras corregir la navegación: completó el recorrido sin errores. |

Las suites antiguas se ejecutaron mediante copias temporales dirigidas al puerto 8094 y a `/tmp/qa-design`. Varias terminan con código 0 aunque registren un error; la tabla considera el contenido de sus resultados.

## Revisión visual y de accesibilidad

- Se revisaron capturas de 320, 375, 390 y 430 px. Durante el desplazamiento, la barra flotante pasa sobre el contenido; al llegar al final, las acciones y el último contenido quedan accesibles.
- Las categorías del editor de productos se desplazan horizontalmente en 320 px, por lo que una categoría puede verse parcialmente en el borde.
- La auditoría registró un posible recorte horizontal del aviso de seguridad alimentaria a 390 px. La captura `/tmp/qa-design/evidence/expiry-390.jpg` muestra el texto completo.
- Los 41 recursos del kit y su catálogo coinciden con los archivos de `demeter/assets`. La auditoría inicial de imágenes de `e2e-design` omitía las imágenes porque React Native Web oculta el elemento `img` y las dibuja como fondo; se corrigió y F01 verificó cinco imágenes cargadas localmente en cada ancho.
- Las áreas seguras se emularon con Chrome DevTools (44 px arriba y 34 px abajo). El logo quedó a 52 px del borde superior.

## Defectos

### D01 — Alta: un precio no numérico elimina el precio guardado

1. Abrir un carrito con arroz de $23.000.
2. Tocar arroz y reemplazar «Precio total» por `abc`.
3. Tocar «Listo».

Resultado: el arroz queda «sin precio» y aparece «Listo. Quedó guardado». B05 exige rechazar la entrada inválida, mostrar un mensaje útil y conservar el estado anterior. Borrar intencionalmente el precio para dejar un producto sin precio es una función existente, pero la aplicación trata igual un texto inválido.

Archivo probable: `demeter/src/features/mercado/components/ItemEditSheet.tsx`, funciones `onAmountType` y `save`. El filtrado de caracteres no numéricos ya existía en `27e8f9c`.

Captura: `/tmp/qa-design/evidence/B05-fallo.jpg`.

### D02 — Baja: porcentajes del presupuesto con tres decimales

1. Cargar compras cerradas de diciembre de 2026 ($107.676), enero de 2027 ($133.100) y febrero de 2027 ($106.000), con presupuesto mensual de $150.000.
2. Abrir Estadísticas y seleccionar cada mes.

Resultado: aparecen 71,784 %, 88,733 % y 70,667 %. El plan de aceptación especifica normalmente dos decimales: 71,78 %, 88,73 % y 70,67 %. En diciembre de 2026, B08 muestra 30,389 % en lugar de 30,39 %.

Archivo probable: `demeter/src/domain/money.ts`, función `formatUsedPct`, usada por `demeter/src/features/stats/screens/StatsScreen.tsx`. La función ya existía en `27e8f9c`, y la prueba anterior E2E-12 de `e2e-remediation.mjs` espera estos valores de tres decimales. Si se cambia el formato, también habrá que actualizar esa prueba.

Captura: `/tmp/qa-design/design-final-partial/B06-fallo.jpg`.

### D03 — Baja: mensaje contradictorio en «Tu mercado habitual»

1. Cargar tres meses completos en los que ningún producto se repita.
2. Abrir Estadísticas y desplazarse hasta «Tu mercado habitual».

Resultado: aparece «Hacen falta compras de 3 meses completos. Ahora hay 3.». El mensaje no explica que faltan productos repetidos.

Archivos probables: `demeter/src/features/stats/screens/StatsScreen.tsx` y `demeter/src/shared/uiCopy.ts` (`idealNeed`). El texto `idealNeed` ya existía en `27e8f9c`.

Captura: `/tmp/qa-design/evidence/expiry-canasta.jpg`.

### D04 — Media, intermitente: pérdida de un carácter al escribir con el teclado

1. Abrir Mercado → Comparar productos → Escribir producto usando el teclado.
2. Llegar con Tab al campo Nombre y escribir rápidamente «Café».

Resultado: en la primera ejecución de E28 quedó «Caé». La repetición completa de E28 pasó, y 48 escrituras adicionales en los cuatro anchos conservaron «Café». No se determinó la causa.

Archivos probables: `demeter/src/features/mercado/components/CompareProducts.tsx` y `demeter/src/shared/ui.tsx` (`Input`).

Captura: `/tmp/qa-design/evidence/E28-fallo.jpg`.

### D05 — Baja: el nombre del producto conserva la cantidad escrita al final

1. Iniciar un mercado.
2. Escribir «papa 2 kg por 8000 en total» y agregarlo.

Resultado: el producto se llama «papa 2 kg» y debajo aparece «2 kilos». El importe y la cantidad son correctos. Con «2 kg de papa a 4000 el kilo», el nombre queda «papa».

Archivo probable: `demeter/src/domain/parseUtterance.ts`.

Captura: `/tmp/qa-design/design-full/B15-fallo.jpg`.

## Cambios en las pruebas

- Se creó `demeter/scripts/e2e-design.mjs` para ejecutar los 25 escenarios de aceptación.
- `demeter/scripts/e2e-remediation.mjs` acepta `E2E_BASE_URL` y `E2E_OUT` y conserva sus valores predeterminados.
- Se actualizaron selectores de las suites antiguas para la navegación de solo iconos, el campo de respaldo y el botón «Listo», que coincide con el título de una notificación.
- No se guardaron capturas nuevas en el repositorio. Las capturas están en `/tmp/qa-design/`.

## Archivos de resultados

`domain-results.json`, `design-results.json`, `evolution-results.json`, `evolution-e28-results.json`, `remediation-results.json`, `visual-results.json`, `assets-results.json`, `keyboard-results.json` y `legacy-results.json`, en esta misma carpeta.
