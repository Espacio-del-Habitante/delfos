# Informe de aceptación End-to-End de MercApp, ciclo de remediación

Validación de la versión remediada de MercApp sobre la interfaz web. La línea base es el informe de aceptación del commit `210bcae`. La reejecución integrada ocurrió el 25 de diciembre de 2026, entre las 9:15 a. m. y las 9:20 a. m., hora de America/Bogota. Un revisor independiente contrastó después el mismo `results.json`, las capturas y el código.

**Recomendación: no lanzar.** Los 32 escenarios ejecutables pasaron. Siguen bloqueados la restauración del respaldo real y la app nativa. Los bloqueados no cuentan como aprobados.

Este informe no es un estudio con usuarios humanos. Los tiempos de la suite G son mediciones de Playwright en este entorno.

## Entorno

- App web en `http://127.0.0.1:8081/`, Chrome, Playwright.
- Cada escenario usó un contexto de navegador con `localStorage` vacío.
- Fechas controladas con zona `America/Bogota`. El reloj avanza durante el splash y se congela cuando la pantalla inicial ya está lista.
- Los flujos principales se hicieron por la interfaz.
- El estado persistido se leyó de `demeter_mercado_v1`.
- El dictado usó un entorno de prueba: el navegador expone `SpeechRecognition` y el script inyecta la transcripción. No se usó un micrófono real.
- El archivo real `mercapp-backup-2026-12-05.json` no está en el repositorio ni en la búsqueda de GitHub. Solo existe la reconstrucción `demeter/fixtures/mercapp-backup-2026-12-05.reconstruction.json`.
- Esta máquina no tiene `/dev/kvm`, `adb` ni emulador Android o iOS.

Tolerancias aplicadas: dinero `$0` después del redondeo a peso; porcentajes internos `0,01` puntos; duplicados `0`; registros perdidos `0`.

## Política de presentación

- El importe en pesos se muestra completo y debe coincidir con el cálculo.
- El porcentaje de presupuesto usa `formatUsedPct`: hasta 3 decimales, coma decimal y sin ceros de más. Así `97,925%` y `103,525%` quedan visibles.
- Las variaciones de estadísticas usan 2 decimales.
- La leyenda de categorías usa `formatPct`, con 1 decimal.
- La gráfica mensual puede abreviar el eje a miles. Debajo del gráfico cada mes muestra el importe exacto y la variación frente al mes anterior.

## Resumen

| Métrica | Valor |
|---|---|
| Escenarios definidos | 34 |
| Ejecutados | 32 |
| Aprobados | 32 |
| Fallidos | 0 |
| Bloqueados | 2 |
| Porcentaje de aprobación | 94,12% |

El porcentaje se calcula sobre los 34 escenarios definidos. Los 2 bloqueados cuentan como no aprobados: `32 / 34 = 94,12%`.

## Matriz de trazabilidad

| ID | Escenario | Esperado | Obtenido | Estado | Evidencia |
|---|---|---|---|---|---|
| E2E-01 | Crear y registrar un mercado real | 6 productos, total `$391.700`, disponible `$8.300`, `97,925%`. | Acumulados `$300.000`, `$321.000`, `$362.400`, `$372.400`, `$382.400` y `$391.700`. Pantalla: `$391.700`, `$8.300`, `97,925%`. Nombres: `carne 10 kg`, `huevos x30`, `arroz 5 kg`, `queso 500 g`, `agua 600 ml`. | PASS | `demeter/docs/e2e-acceptance/remediation/e2e-01.png` |
| E2E-02 | Superar el presupuesto | 7 productos, `$414.100`, exceso `$14.100`, `103,525%`. | `$414.100`, 7 productos, `Te pasaste por $14.100`, `103,525% utilizado`. | PASS | `e2e-02.png` |
| E2E-03 | Eliminar y corregir productos | Quitar café vuelve a `$391.700`. Huevos a 3: `$402.200`. Volver a 2: `$391.700`. | Los tres estados se cumplieron. Total final `$391.700`. | PASS | `e2e-03.png` |
| E2E-04 | Persistencia durante la compra | Tras recargar: 6 productos, `$391.700`, presupuesto `$400.000`. | Se conservaron productos, total y presupuesto. | PASS | `e2e-04.png` |
| E2E-05 | Finalización de compra | Una compra cerrada de `$391.700`, carrito nuevo vacío, sin duplicar. | 1 compra cerrada de `$391.700`, carrito nuevo en 0, el segundo intento no duplicó. | PASS | `e2e-05.png` |
| E2E-06 | Interpretación de entradas reales | Las 8 frases dejan el subtotal pedido. | Deltas `$300.000`, `$21.000`, `$30.000`, `$36.000`, `$36.000`, `$24.000`, `$41.400` y `$12.000`. `750 gramos de carne a $32.000/kg` guardó `$24.000`. `Kilo y medio de pollo por treinta y seis mil` pidió confirmación; al elegir el total, el delta fue `$36.000`. Carrito final `$500.400`. | PASS | `e2e-06.png`, `results.json` |
| E2E-06V | Dictado de las entradas reales | Las mismas frases dictadas producen los mismos subtotales. | El entorno de dictado inyectó las 8 frases por el botón de voz. Los 8 deltas coinciden con E2E-06. Carrito `$500.400`. | PASS | `e2e-06v.png` |
| E2E-07 | Entradas ambiguas | Pedir aclaración y no crear un registro sin confirmación. | Las tres frases dejaron el carrito en 0 productos y mostraron la pregunta. | PASS | `e2e-07.png` |
| E2E-08 | Productos por peso | `$26.776`, `$61.169`, `$39.398`. Total `$127.343`. | `1,055 kg`, `1,53 kg` y `1,095 kg` con esos subtotales. | PASS | `e2e-08.png` |
| E2E-09 | Mercado de diciembre | Compra cerrada por `$107.676` con 6 productos. | `total=107676`, 6 productos, `closedAt=2026-12-10T17:00:00.000Z`. | PASS | `e2e-09.png`, `results.json` |
| E2E-10 | Mercados de enero | Dos compras cerradas: `$92.700` y `$40.400`. | Persistidas con esos tickets y `closedAt` en enero. | PASS | `e2e-10.png`, `results.json` |
| E2E-11 | Mercado de febrero | Una compra cerrada por `$106.000`. | Persistida con ticket `$106.000` y `closedAt` en febrero. | PASS | `e2e-11.png`, `results.json` |
| E2E-12 | Resumen mensual | Diciembre `$107.676`, disponible `$42.324`, `71,784%`. Enero `$133.100`, disponible `$16.900`, `88,733%`. Febrero `$106.000`, disponible `$44.000`, `70,667%`. Acumulado `$346.776`. | El selector de mes mostró esos gastos, disponibles, porcentajes y conteos. Acumulado visible `$346.776`. | PASS | `e2e-12.png` |
| E2E-13 | Evolución del gasto | Diciembre `$107.676`, enero `$133.100`, febrero `$106.000`. `+$25.424` (`23,61%`) y `−$27.100` (`20,36%`). | El eje abrevia a miles. La lista exacta muestra `dic $107.676`, `ene $133.100 · +$25.424 · 23,61%` y `feb $106.000 · -$27.100 · -20,36%`. | PASS | `e2e-13.png`, `results.json` |
| E2E-14 | Distribución por categorías | Proteína `$267.726`, lácteos `$13.950`, granos `$42.700`, bebidas `$22.400`. Suma `$346.776`. | En `Todo` aparecen esos cuatro importes y el detallado `$346.776`. | PASS | `e2e-14.png` |
| E2E-15 | Historial de precios | Huevos `$16.500`, `$18.000` y `$19.000`. `9,09%`, `5,56%` y `15,15%`. Pechuga `−4,17%`. | `huevos x30`: `$16.500 · $18.000 · $18.000 · $19.000`, con `9,09%`, `5,56%` y `15,15%`. Pechuga `$24.000` a `$23.000`, `−4,17%`. La búsqueda `huevos x30` encontró la compra. | PASS | `e2e-15.png` |
| E2E-16 | Comparación entre presentaciones | Café 500 g = `$40.000/kg` y café 1 kg = `$38.000/kg`. Variación `−5%`. | La serie muestra `$40.000` y `$38.000`, `Bajó $2.000 por kilo · -5%`. | PASS | `e2e-16.png` |
| E2E-17 | Canasta habitual | Con 1 mes, no presentar un hábito consolidado. Con 2, muestra limitada. Con 3: huevos 2 × `$19.000`, pechuga 1,5 kg × `$23.000`, arroz 1 × `$22.000`. Total `$94.500`. Huevos 3/3, pechuga y arroz 2/3. | Con 1 mes: hacen falta 3 meses completos. Con 2: la muestra es limitada. Con 3: `$94.500`; huevos 2 cubetas `$38.000` en 3 de 3; pechuga 1,5 kilos `$34.500` en 2 de 3; arroz 1 paquete `$22.000` en 2 de 3. | PASS | `e2e-17.png`, `e2e-17-1mes.png`, `e2e-17-2meses.png` |
| E2E-18 | Conciliación | Gasto real `$110.000`, detallado `$107.676`, diferencia `$2.324` fuera de las categorías. | Ticket `$110.000`, detallado `$107.676`, diferencia `$2.324` visible. | PASS | `e2e-18.png` |
| E2E-19 | Exclusión de compras inválidas | Abierta `$50.000`, prueba `$25.000` y anulada `$10.000`. El gasto histórico sigue en `$346.776`. | Gasto válido `$346.776` con la compra abierta presente. | PASS | `e2e-19.png` |
| E2E-20 | Actualización después de anular una compra | Enero `$92.700`, disponible `$57.300`, 1 compra. Acumulado `$306.376`. | La pantalla de enero muestra `$92.700`, disponible `$57.300`, 1 compra y acumulado `$306.376`. | PASS | `e2e-20.png` |
| E2E-21 | Restauración del respaldo histórico | 1 compra, 35 productos, ticket `$651.960`, detallado `$532.673`, diferencia `$119.287`. | No está el archivo real `mercapp-backup-2026-12-05.json`. La reconstrucción no lo sustituye. | BLOCKED | `demeter/fixtures/mercapp-backup-2026-12-05.reconstruction.json` |
| E2E-22 | Límites de fechas | `2027-01-01T04:59:59Z` cae en diciembre y `2027-01-01T05:00:00Z` en enero. El historial usa la fecha de cierre. Un mes vacío no se muestra como `−100%`. | Historial: `31 de dic de 2026` para `$5.000` y `1 de ene de 2027` para `$4.000`. Febrero vacío muestra `$0` y no compara tendencia. | PASS | `e2e-22.png` |
| E2E-F1 | Experiencia en 320, 375 y 430 px | Registrar, corregir, navegar y mantener `Cerrar compra` visible con la barra abierta, sin recortar el aviso. | En los tres anchos: cierre visible, aviso sin recorte y edición guardada. Las pestañas miden al menos `44 × 44`. | PASS | `e2e-f-320-barra.png`, `e2e-f-375-barra.png`, `e2e-f-430-barra.png` |
| E2E-F2 | Versión nativa | Repetir los flujos en la app nativa si la plataforma objetivo lo permite. | La validación es web. No hay emulador ni dispositivo nativo. | BLOCKED | entorno Linux sin emulador |
| E2E-F3 | Carrito de 50 productos | Registrar y consultar al menos 50 productos. | 50 productos. `producto 50` visible. Nombres `producto 1`, `producto 2`, `producto 3`. | PASS | `e2e-f-50.png` |
| E2E-G1 | Pérdida de conectividad | Conservar datos y permitir seguir. | Papa y leche, total `$12.000`. | PASS | `e2e-g1.png` |
| E2E-G2 | Fallo del proveedor LLM | Conservar el carrito, comunicar el fallo y permitir seguir. | Aviso `La ayuda automática no respondió. Te dejamos ideas caseras.` Carrito `$15.000`. | PASS | `e2e-g2.png` |
| E2E-G3 | Respuesta inválida del LLM | Conservar datos y no romper el flujo. | Aviso `La IA se enredó · te dejamos ideas caseras del carrito`. Carrito `$15.000`. | PASS | `e2e-g3.png` |
| E2E-G4 | Tiempo de espera agotado | Recuperar el flujo sin bloquear el carrito, en menos de los `90` s anteriores. | Recuperación en `8328` ms. Aviso de ayuda no disponible e ideas caseras. Carrito `$15.000`. | PASS | `e2e-g4.png` |
| E2E-G5 | Cierre inesperado | No perder la compra abierta. | Al reabrir, papa seguía en `$8.000`. | PASS | `e2e-g5.png` |
| E2E-G6 | Doble pulsación | No duplicar el producto ni la compra cerrada. | 1 producto, `$8.000`, 1 compra cerrada. | PASS | `e2e-g6.png` |
| E2E-G7 | Respaldo corrupto | Conservar los datos y comunicar el error. | `Ese archivo no se entiende. Revisa que sea la copia completa.` Papa siguió en `$8.000`. | PASS | `e2e-g7.png` |
| E2E-G8 | Cantidades y precios inválidos | Rechazar `-3` y el precio `0`, conservar papa en `$8.000` y comunicar el error. | Cantidad `1`, importe `$8.000`. El precio `0` muestra `Ese precio no cuadra. No cambié el producto.` | PASS | `e2e-g8.png` |

Las capturas de E2E-09, E2E-10 y E2E-11 muestran el carrito nuevo después del cierre. El PASS se sostiene con el total y el `closedAt` persistidos, y con las estadísticas posteriores.

## Fórmula de la canasta habitual

`idealMonthlyMarket` usa los últimos 3 meses completos en `America/Bogota`.

- Un producto es recurrente si aparece en al menos 2 de esos 3 meses.
- La cantidad típica es la mediana de las cantidades mensuales. Un mes sin compra cuenta como `0`.
- El precio es el último precio unitario comparable. En cubeta y paquete se usa el precio de la unidad de venta. En peso se usa el precio por kilo.
- Con menos de 3 meses completos con compras no se presenta un total consolidado. Con una muestra parcial se indica que es limitada.

En el fixture, con el reloj en marzo de 2027:

- Huevos: cantidades `2`, `3` y `2`. Mediana `2`. `2 × $19.000 = $38.000`.
- Pechuga: cantidades `0`, `1,5` y `2`. Mediana `1,5`. `1,5 × $23.000 = $34.500`.
- Arroz: cantidades `0`, `1` y `1`. Mediana `1`. `1 × $22.000 = $22.000`.
- Total: `$94.500`.

El lomo, visto en un solo mes, no entra.

## Comando ejecutado

```bash
cd demeter
npm run check
node scripts/e2e-remediation.mjs
```

`npm run check` pasó. `e2e-remediation.mjs` registró los 34 escenarios en `demeter/docs/e2e-acceptance/remediation/results.json`.

## Limitaciones

- E2E-06V recorre el botón de dictado con una transcripción inyectada. No se validaron el micrófono, el permiso ni la calidad del reconocimiento.
- `Kilo y medio de pollo por treinta y seis mil` es ambigua. El subtotal `$36.000` queda después de confirmar que el precio era el total.
- `Dos cubetas por treinta mil en total` se guarda con el nombre `producto`, porque la frase no nombra el alimento. El subtotal sí es `$30.000`.
- La canasta mira meses completos. Si el reloj sigue en el mes de la compra, un mes de datos informa `0` meses completos y no arma la canasta.
- Tras editar en E2E-F1, el nombre `papa 2 kg` puede quedar junto a la cantidad `3 kilos`. El importe de esa edición fue `$12.000`.
- `e2e-13.png` y `e2e-17-1mes.png` no alcanzan a mostrar todo el bloque inferior. El texto de `results.json` y las capturas de 2 y 3 meses sostienen esos criterios.

## Revisión independiente

Un revisor aparte contrastó `results.json`, las capturas y el código del parser, el dinero, las fechas, la canasta, el historial y el timeout. Sostuvo 32 PASS, 0 FAIL y 2 BLOCKED, y la aprobación de `94,12%`. También sostuvo la recomendación de no lanzar mientras E2E-21 y E2E-F2 sigan bloqueados.

## Recomendación de lanzamiento

**No aprobar el lanzamiento.**

En la web revisada ya se pueden conciliar el registro, el cierre y las estadísticas de los fixtures de aceptación. Faltan el respaldo histórico real y la repetición en la app nativa. Mientras esos dos escenarios sigan bloqueados, la aceptación no cubre los 34 escenarios del plan.
