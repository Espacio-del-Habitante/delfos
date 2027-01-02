# Informe de corrección de hallazgos de campo

Prueba de campo del 29 de diciembre de 2026 en Mercamío La Flora y D1 La Flora.

## Versión y punto de restauración

- Rama base: `main`, commit `a16c072e9d26a00f35316832a7b545bdc13d7047` (29/12/2026, 3:08 p. m. hora de Bogotá).
- Versión de la app: 1.0.0 (`versionCode` 1).
- La prueba se hizo en Chrome sobre iPhone. El respaldo no registra el commit publicado. Desde `43ea4ef` (27/12) hasta `a16c072` solo cambiaron estilos de alertas y foco, así que el parser, las categorías y el cierre eran los mismos.
- Punto de restauración: rama `cursor/mercapp-restore-point-7303` sobre `a16c072`.
- Rama de trabajo: `cursor/mercapp-field-fixes-7303`.

## 1. Diagnóstico de causa raíz

El respaldo guarda el resultado de cada registro y no la frase dictada. Donde la frase se desconoce, la causa se marca como probable.

### Registro e interpretación

| Hallazgo | Causa raíz | Corrección |
| --- | --- | --- |
| "2 bolsas de arroz de 5000 g cada una a 20700" daba $20.700 | "cada una" después del contenido se descartaba como si describiera el empaque. | Si le sigue un precio, aplica al precio. |
| "llevo 2" se leía como precio | No había regla para conteos dichos al final. | "llevo", "son", "cojo" y similares fijan la cantidad. |
| "Cada una a 20700" creaba "producto" | Una frase sin nombre siempre agregaba una línea. | Completa la última línea sin precio. |
| "2 yogures de 500 gramos a 10000 cada uno" daba $5.000.000 | El conteo inicial se ignoraba si había gramos y el precio se multiplicaba por gramo. | Conteo y contenido separados; "cada uno" sobre g o ml es el precio del empaque. |
| "veintiún mil cero cincuenta y tres" daba 53; "por ciento veinte mil" daba 20.000 | "cero" cortaba el número y "por ciento" siempre era porcentaje. | Ambas formas se interpretan como número. |
| Bocadillo en 21 unidades | Probable: "bocadillo veintiún leño" reproduce exactamente `bocadillo leno`, 21 und. Cualquier número de hasta 48 en medio del nombre era cantidad. | Un número en medio del nombre pide confirmación. |
| Yogur griego en 500 unidades | Frase desconocida. El parser anterior solo producía 500 und si se decía "unidades" o se editaba a mano. La revisión solo cubría 100 kg o lb o más. | Revisión con más de 24 unidades, precio unitario menor de $500 o precio fuera del doble del historial. |
| Leche a $8.490 en vez de $3.150 | El origen de $8.490 no consta. No había contraste con historial ni factura. | Aviso por precio inusual y conciliación con la factura. |
| Precios heredados incoherentes | El último precio se aplicaba aunque la unidad fuera otra. | Solo se reutiliza con unidad comparable. |
| Nombres con muletillas, puntos y cifras | Limpieza limitada y miles partidos por el dictado ("21. 850"). | Limpieza de muletillas, puntuación y diminutivos. |
| Lógica repartida | El flujo de registro vivía dentro de `MercadoScreen.tsx`. | Centralizado en `services/productEntry.ts`. |

### Identidad y categorías

| Hallazgo | Causa raíz | Corrección |
| --- | --- | --- |
| Osorio, Fruko, As Oros, Kolita, Cinética | El dictado no conocía marcas y no había alias. | Alias confirmados, sugerencias fonéticas con confirmación y vocabulario aprendido. |
| Productos huérfanos en el catálogo | `touchProductMeta` escribía el catálogo al agregar y editar. | El catálogo se escribe solo al cerrar; las dudas quedan como borrador. |
| Café y queso parmesano en Otros | Entraron como "kfc sello rojo" y "que es su parmesano" y renombrar no recalculaba la categoría. | Renombrar recalcula una categoría Otros. |
| Azúcar, aceite, panela, salsa, costilla, granola, arándanos en Otros | No existía categoría de despensa ni esas palabras en las reglas. | Categoría `despensa` y palabras nuevas en las categorías existentes. |
| Iconos genéricos | Faltaban productos frecuentes. | Todos los productos de ambas compras tienen icono propio. |

### Conciliación

El cierre solo comparaba totales ($10.000 o 3 %), así que en Mercamío los errores se compensaron. No existía lectura de factura ni corrección de líneas al cerrar, y `closeTrip` llevaba esos valores al catálogo y a la inflación. Ahora el cierre lista líneas dudosas y ofrece conciliación opcional.

### Proponer mi mercado

- Cada producto tenía una cantidad fija por persona y semana multiplicada por `personas × días / 7`. Atún: 2 × 3 × 30/7 ≈ 26 latas.
- La selección recorría grupos fijos en el mismo orden.
- El LLM decidía cantidades y podía llegar a 4 veces la referencia.
- `adjustProposalToBudget` recortaba cantidades sin explicar ni ofrecer alternativas.
- Los precios exigían nombre exacto y no mostraban fecha ni antigüedad.

Ahora la necesidad es porción × personas × veces que se come cada plato. El presupuesto es un techo y no interviene en el cálculo. El LLM solo propone comidas.

### Experiencia móvil e IA

| Hallazgo | Causa raíz | Corrección |
| --- | --- | --- |
| La fecha abría el teclado | Los campos de fecha de comidas eran texto libre; vencimientos usaba tres selectores. | `DateField`: `input type="date"` en web y botones en nativo. |
| Huevos como cubetas o botellas | Los lotes solo admitían la unidad de compra, los cambios incompatibles conservaban la cifra y la ruleta convertía en cada paso. | Lotes visibles en unidades de contenido y conversión desde el origen. |
| 1800 se guardaba como 1,8 | El campo mostraba «1.800» y lo leía como decimal. | Formato sin separador de miles en el campo. |
| Contenido bajo la navegación | Mercado sin compra se desplazaba por debajo. | Se reserva el espacio. |
| Teclado en iOS | Dependencia de `innerHeight`, navegación sobre el teclado y cierre del teclado con cualquier arrastre. | Cálculo estable, navegación oculta al escribir y compensación común en modales. |
| Total no visible | Solo estaba en el encabezado. | Fila compacta de total en la barra inferior. |
| Uso de IA desconocido | No había registro por llamada. | Registro local por función, modelo y compra. |

## 2. Plan de implementación

1. **P0 Integridad de datos.** Fixtures, modelo de producto, parser, borradores y catálogo solo al cerrar.
2. **P1 Identidad.** Alias, vocabulario, categorías e iconos.
3. **P1 Conciliación.** Motor, cierre atómico e interfaz.
4. **P2 Propuestas.** Generación por comidas, precios y sustituciones.
5. **P2 Experiencia móvil.** Fechas, lotes, teclado, total fijo y supermercado.
6. **P3 Observabilidad.** Uso y costo de IA.
7. **Validación.** Regresión completa, E2E y APK.

## 3. Fixtures

En `fixtures/field/`. Cada archivo declara `"origin"`.

- Reales: `real-backup-2026-12-29.json` (sin foto ni clave), `real-mercamio.json`, `real-d1.json`. Las líneas de factura se transcribieron del informe. En Mercamío el orden es aproximado y los precios por kilo, salvo el pepino de res, se derivan de total ÷ peso.
- Sintéticos: `synthetic-parser.json`, `synthetic-recon.json`, `synthetic-proposal.json`, `synthetic-ux.json`, `synthetic-ux-ai.json`.

## 4. Resultados

Cómo repetir, desde `demeter/`:

```
npm run check          # incluye npm run check:field
E2E_BASE_URL=http://127.0.0.1:8081/ npm run e2e:field
```

Las respuestas de IA, el dictado y las notificaciones de los E2E son simulados. Evidencia por caso en `docs/e2e-acceptance/campo/`.

| Suite | PASS | FAIL | BLOCKED |
| --- | --- | --- | --- |
| `npm run check` (47 archivos de pruebas unitarias e integración + `tsc`) | 48 | 0 | 0 |
| [`e2e-field-entry`](e2e-acceptance/campo/e2e-field-entry.txt) | 5 | 0 | 0 |
| [`e2e-field-recon`](e2e-acceptance/campo/e2e-field-recon.txt) | 12 | 0 | 0 |
| [`e2e-field-proposal`](e2e-acceptance/campo/e2e-field-proposal.txt) | 7 | 0 | 0 |
| [`e2e-field-ux`](e2e-acceptance/campo/e2e-field-ux.txt) | 14 | 0 | 0 |
| [`e2e-remediation`](e2e-acceptance/campo/e2e-remediation.txt) | 32 | 0 | 2 |
| [`e2e-evolution`](e2e-acceptance/campo/e2e-evolution.txt) | 29 | 0 | 0 |
| [`e2e-design`](e2e-acceptance/campo/e2e-design.txt) | 32 | 0 | 0 |

### Registro

| Caso | Resultado |
| --- | --- |
| 10 casos obligatorios y 40 frases del fixture | PASS |
| Vencimiento en la frase, identificador corto, entradas inválidas | PASS |
| Borrador recuperado tras recargar, marcas aprendidas, supermercado | PASS |
| 52 productos sin conexión a 320 px y persistencia | PASS |

### A. Mercamío

| Caso | Resultado |
| --- | --- |
| Factura $636.274, carrito $635.653, diferencia $621 | PASS |
| Acemas detectado como faltante pese al total cercano | PASS |
| Diferencias de peso, precio y presentación | PASS |
| Diferencia de cantidad (sintética sobre el arroz real; no hubo una en campo) | PASS |
| Agrupación de arroz, panela y huevos | PASS |
| Tras aceptar: $636.274 en 30 productos, sin duplicados | PASS |

### B. D1

| Caso | Resultado |
| --- | --- |
| Factura $90.800, carrito $165.740, diferencia $74.940 | PASS |
| 16 leches a $3.150 y bocadillo de 21 a 1 | PASS |
| Arándanos sin precio y Trident faltante | PASS |
| Total conciliado $90.800 | PASS |
| Descuentos, impuestos, ilegibles, idempotencia, rollback y estadísticas | PASS |

### C. Propuestas

| Caso | Resultado |
| --- | --- |
| 1 persona 7 días, 2 personas 15 días, 3 personas 30 días | PASS |
| Sin historial; historial parcial y precios antiguos | PASS |
| Presupuesto insuficiente y presupuesto muy superior | PASS |
| Vegetariano y exclusión por alergias | PASS |
| Sin conexión; IA incompleta o inválida | PASS |
| Cantidades justificadas, variedad configurable, presupuesto que no infla | PASS |

### D. Regresión

Respaldo `fixtures/mercapp-backup-pruebas-sep-dic-2026.json`, verificado en `src/services/store.integration.check.mjs` y MKT01.

| Indicador | Esperado | Resultado |
| --- | --- | --- |
| Gasto histórico | $634.600 | PASS |
| Compras | 5 | PASS |
| Promedio | $126.920 | PASS |
| Gasto de diciembre | $463.000 | PASS |
| Variación de canasta | +15,47 % | PASS |
| Cobertura | 42,86 % | PASS |
| Mercado habitual | $61.000 | PASS |

| Área | Cobertura | Resultado |
| --- | --- | --- |
| Registro, edición y eliminación | E2E-01, E2E-03, B01 | PASS |
| Recuperación de productos eliminados | La app no tiene esa función; solo se deshacen decisiones de conciliación | No aplica |
| Cierre con y sin factura | E2E-05, B12, e2e-field-recon | PASS |
| Anuladas y excluidas | E2E-19, E2E-20, B07 | PASS |
| Comparación y conversión | E09, E10, B03, B11, E2E-16 | PASS |
| Persistencia y respaldos | E25, E27, B15, E2E-G7 | PASS |
| Lotes y vencimientos | E19–E24, e2e-field-ux | PASS |
| Presupuestos y cambios de precio | E2E-02, E2E-15, F05 | PASS |
| Sin conexión | E26, E2E-G1 | PASS |
| 50 o más productos | E2E-F3, e2e-field-entry | PASS |
| Desde 320 px | E2E-F1, E28, F02 | PASS |
| Entradas inválidas | B05, E2E-G8 | PASS |

### Pruebas previas ajustadas

- `mission.check.mjs`: aceite pasa de `otros` a `despensa`.
- `marketProposal.check.mjs` (dominio y servicio), `fixtures/evolution/llm.json`, E01, E02, E04, E27, E29 y F03: nuevo contrato de comidas.
- E23: el selector nativo no admite 29/02/2027; se comprueba que una fecha vacía no se guarda. La fecha inválida sigue cubierta en pruebas unitarias.
- `e2e-remediation.mjs`: espera a que aparezca el selector de mes, que fallaba de forma intermitente.

### Bloqueadas

| Prueba | Estado | Motivo |
| --- | --- | --- |
| Dictado de voz real | BLOCKED | Requiere dispositivo compatible. |
| Notificaciones nativas | BLOCKED | Requiere dispositivo compatible. |
| Android físico o emulador | BLOCKED | Sin emulador disponible (E2E-F2). |
| iPhone físico, teclado y cámara | BLOCKED | Solo Chrome de escritorio con teclado simulado. |
| Lectura de facturas y propuestas con IA real | BLOCKED | Solo se usaron respuestas simuladas. |
| Respaldo `mercapp-backup-2026-12-05.json` | BLOCKED | Archivo ausente desde antes (E2E-21). |

### APK

Se compiló `mercapp-campo-arm64.apk` (release, arm64-v8a, 29 MB) con `gradlew assembleRelease`. No se instaló en un dispositivo ni se publicó en tiendas. `e2e-design` y `e2e-field-proposal` se ejecutaron justo antes del último ajuste menor al formulario de vencimiento y al espacio de la pantalla de inicio; las demás suites corrieron sobre el código final.

**Condición de salida:** no quedan fallos críticos conocidos de integridad de datos y todas las pruebas ejecutables pasaron. Las bloqueadas siguen pendientes.

## 5. Capturas

![Carrito con total fijo](e2e-acceptance/campo/campo-entry-carrito-390.jpg)
![Sugerencia de marca](e2e-acceptance/campo/campo-entry-marca-390.jpg)
![Tutorial de foto](e2e-acceptance/campo/campo-recon-tutorial.jpg)
![Conciliación](e2e-acceptance/campo/campo-recon-diferencias.jpg)
![Confirmación](e2e-acceptance/campo/campo-recon-confirmacion.jpg)
![Propuesta](e2e-acceptance/campo/campo-proposal-resumen.jpg)
![Plan de comidas](e2e-acceptance/campo/campo-proposal-plan.jpg)
![Sustituciones](e2e-acceptance/campo/campo-proposal-sustituciones-320.jpg)
![Lotes](e2e-acceptance/campo/campo-ux-lotes.jpg)
![Uso de IA](e2e-acceptance/campo/campo-ux-uso-ia.jpg)

## 6. Riesgos y pendientes

**Registro**
- La libra sigue en 453,6 g. Pasar a la libra comercial de 500 g requiere decisión y migración (`docs/MODELO_PRODUCTO.md`).
- Los umbrales de revisión son fijos y pueden pedir confirmaciones de más.
- El historial anterior con nombres mal oídos ("galletas osorio") no se reescribe, así que queda separado del nombre corregido.
- Las compras históricas conservan su categoría Otros; solo las sugerencias futuras se reclasifican.
- Se guarda un solo borrador a la vez y no viaja en el respaldo.
- El respaldo con IA del registro solo se ofrece con IA en la nube activada.

**Conciliación**
- Las abreviaturas reales de caja producirán más coincidencias dudosas que los nombres limpios del informe.
- No se pueden emparejar a mano dos líneas que el motor no relacionó.
- Con varias fotos, el usuario quita las líneas repetidas y solo se conserva la primera foto. Las fotos se reducen a 1600 px.
- La conciliación conserva el nombre del carrito y no agrega contenido de empaque a líneas que no lo tenían.

**Propuestas**
- La validación de IA es estricta y con un modelo real puede recurrir a menudo a la alternativa local.
- Con el historial real solo 4 de 29 productos tienen precio, porque muchas compras no guardaron contenido neto.
- Las porciones son orientativas. Al cambiar un ingrediente, el título de la comida no cambia.
- Los ingredientes escritos fuera del catálogo dependen de lo que reconoce el filtro de restricciones.

**Móvil e IA**
- El selector de fechas nativo y el teclado real faltan por probar en dispositivo.
- `gemini-3.8-flash` no tiene tarifa cargada y su costo aparece como desconocido.
- Los errores de validación posteriores a la llamada no se cuentan como error de IA.
- Pagos y suscripciones quedan fuera de este ciclo.
