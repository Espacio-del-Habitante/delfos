# Informe de aceptación End-to-End de MercApp

Validación independiente sobre la interfaz web de MercApp. El código bajo prueba es `main` en `210bcae`. La ejecución ocurrió el 24 de diciembre de 2026, entre las 8:31 p. m. y las 9:02 p. m., hora de America/Bogota.

**Recomendación: no lanzar.** Hay fallos de cálculo e interpretación monetaria, las estadísticas mensuales no se pueden consultar como pide el plan, y tres escenarios quedaron bloqueados. Los bloqueados no cuentan como aprobados.

Este informe no es un estudio con usuarios humanos. Los tiempos de la suite F son mediciones de Playwright en este entorno.

## Entorno

- App web en `http://127.0.0.1:8081/`, Chrome, Playwright.
- Cada escenario usó un contexto de navegador con `localStorage` vacío. No se tocó un historial real de usuario.
- Fechas controladas con zona `America/Bogota`.
- Los flujos principales se hicieron por la interfaz: escribir la frase, corregir, cerrar, abrir historial y estadísticas.
- El estado persistido se leyó de `demeter_mercado_v1` después de la operación visible.
- Voz controlada, app nativa y el archivo real `mercapp-backup-2026-12-05.json` no estuvieron disponibles.

Tolerancias aplicadas: dinero `$0` después del redondeo a peso; porcentajes `0,01` puntos; duplicados `0`; registros perdidos `0`.

## Resumen

| Métrica | Valor |
|---|---|
| Escenarios definidos | 34 |
| Ejecutados | 31 |
| Aprobados | 17 |
| Fallidos | 14 |
| Bloqueados | 3 |
| Porcentaje de aprobación | 50,00% |

El porcentaje se calcula sobre los 34 escenarios definidos. Los 3 bloqueados cuentan como no aprobados: `17 / 34 = 50,00%`.

Escenarios definidos: E2E-01 a E2E-22, el dictado de E2E-06 como E2E-06V, tres filas de la suite F y ocho filas de la suite G.

## Matriz de trazabilidad

| ID | Escenario | Esperado | Obtenido | Estado | Evidencia |
|---|---|---|---|---|---|
| E2E-01 | Crear y registrar un mercado real | 6 productos, total `$391.700`, disponible `$8.300`, `97,925%`. Cada acumulado visible. | Los seis acumulados quedaron en `$300.000`, `$321.000`, `$362.400`, `$372.400`, `$382.400` y `$391.700`. La tarjeta muestra `$391.700`, `$8.300` y `98% utilizado`. | FAIL | `demeter/docs/e2e-acceptance/e2e-01-carrito.png`, `results.json` |
| E2E-02 | Superar el presupuesto | 7 productos, total `$414.100`, exceso `$14.100`, `103,525%`, mensaje con el exceso. | `$414.100`, 7 productos, `Te pasaste por $14.100`. El porcentaje visible es `104%`. | FAIL | `e2e-02-exceso.png` |
| E2E-03 | Eliminar y corregir productos | Quitar café vuelve a `$391.700`. Huevos a 3: `$402.200` y exceso `$2.200`. Volver a 2: `$391.700`. Sin duplicados. | Los tres estados se cumplieron. Quedaron 6 productos, sin ids repetidos. | PASS | `e2e-03-correccion.png` |
| E2E-04 | Persistencia durante la compra | Tras recargar: 6 productos, `$391.700`, presupuesto `$400.000`. | Se conservaron cantidades, total y presupuesto. | PASS | `e2e-04-persistencia.png` |
| E2E-05 | Finalización de compra | Una compra cerrada de `$391.700`, diferencia `$0`, 6 productos consultables, carrito nuevo vacío, sin duplicar al cerrar otra vez. | Una compra cerrada, detalle con `$391.700`, carrito nuevo en `$0`, el segundo cierre no creó otro registro. | PASS | `results.json`; la captura `e2e-05-historial.png` muestra el carrito nuevo vacío |
| E2E-06 | Interpretación de entradas reales | Las 8 frases dejan el subtotal pedido. | Solo `Dos bolsas de arroz de 5 kg a $20.700 cada una` llegó a `$41.400`. Las frases con números en palabras quedaron sin precio. `750 gramos de carne a $32.000/kg` guardó `$32.000`, no `$24.000`. Total visible del carrito: `$73.400`. | FAIL | `e2e-06-lenguaje.png` |
| E2E-06V | Dictado de las entradas reales | Las mismas frases dictadas producen los mismos subtotales. | El botón de dictado está visible. Este entorno no puede inyectar un dictado controlado. | BLOCKED | `e2e-06-voz.png` |
| E2E-07 | Entradas ambiguas | Pedir aclaración y no crear un registro incorrecto sin confirmación. | Las tres frases crearon productos sin precio y sin pregunta: `carne treinta mil`, `leches ocho mil quinientos`, `arroz veinte`. Total visible `$0`. | FAIL | `e2e-07-ambiguas.png` |
| E2E-08 | Productos por peso | `$26.776`, `$61.169`, `$39.398`. Total `$127.343`. Los decimales no se leen como miles de kilos. | `1,055 kg`, `1,53 kg` y `1,095 kg` con esos subtotales. Total visible `$127.343`. | PASS | `e2e-08-peso.png` |
| E2E-09 | Mercado de diciembre | Compra cerrada por `$107.676` con 6 productos. | El detalle muestra `PAGASTE $107.676` y los 6 productos. `closedAt=2026-12-10T17:00:07.187Z`. | PASS | `e2e-09-detalle.png` |
| E2E-10 | Mercados de enero | Dos compras cerradas: `$92.700` y `$40.400`. | Persistidas con ticket `$92.700` y `$40.400`, `closedAt` en enero. El historial las lista con esos totales. | PASS | `results.json`, `e2e-09-11-historial.png` |
| E2E-11 | Mercado de febrero | Compra cerrada por `$106.000`. | Persistida con ticket `$106.000` y `closedAt` en febrero. El historial muestra `$106.000`. | PASS | `results.json`, `e2e-09-11-historial.png` |
| E2E-12 | Resumen mensual | Al elegir cada mes: diciembre 1 compra `$107.676`, disponible `$42.324`, `71,784%`; enero 2 compras `$133.100`, disponible `$16.900`, `88,733%`; febrero 1 compra `$106.000`, disponible `$44.000`, `70,667%`. Acumulado `$346.776`. | No hay selector de mes. Con el reloj en marzo de 2027, `Este mes` muestra `$0`, `0` compras y `-$106.000 · -100%`. El acumulado detallado sí muestra `$346.776`. | FAIL | `e2e-12-resumen.png` |
| E2E-13 | Evolución del gasto | Diciembre `$107.676`, enero `$133.100`, febrero `$106.000`. Dic→ene `+$25.424` (`23,61%`). Ene→feb `−$27.100` (`20,36%`). | La gráfica muestra `108 mil`, `133 mil` y `106 mil`. No aparecen las diferencias ni los porcentajes pedidos. La comparación visible es la del mes del reloj. | FAIL | `e2e-13-evolucion.png` |
| E2E-14 | Distribución por categorías | Proteína `$267.726`, lácteos `$13.950`, granos `$42.700`, bebidas `$22.400`. Suma `$346.776`. Porcentajes del periodo elegido. | La dona muestra el acumulado de por vida: Proteína `77%`, Granos `12%`, Bebidas `6%`, Lácteos `4%`, centro `Detallado $346.776`. No muestra los pesos por mes ni permite elegir el periodo. | FAIL | `e2e-14-categorias.png` |
| E2E-15 | Historial de precios | Huevos `$16.500`, `$18.000` y `$19.000`. Subidas `9,09%`, `5,56%` y `15,15%`. Pechuga `$24.000/kg` a `$23.000/kg`: `−4,17%`. | La búsqueda `Cubeta de huevos x30` no encontró nada; el nombre guardado es `huevos x`. El widget solo compara la última compra con la anterior: huevos `Subió $1.000 por cubeta · 5,6%` a `$19.000`; pechuga `Bajó $1.000 por kilo · -4,2%` a `$23.000`. | FAIL | `e2e-15-historial.png`, `e2e-15-precios-abajo.png` |
| E2E-16 | Comparación entre presentaciones | Café 500 g = `$40.000/kg` y café 1 kg = `$38.000/kg`. Variación `−5%`. | La pantalla muestra `Bajó $2.000 por kilo · -5%` y `$38.000`. No muestra a la vez el precio anterior de `$40.000/kg`. | FAIL | `e2e-16-cafe-abajo.png` |
| E2E-17 | Canasta habitual | Con 1 mes no presentar un hábito consolidado. Con 2, indicar muestra limitada. Con 3, huevos en 3/3, pechuga en 2/3 y arroz en 2/3. Documentar la fórmula usada. | Con 1 y 2 meses: `Hacen falta compras de al menos 3 meses`. Con 3 meses arma `$217.643` e incluye productos vistos en un solo mes. No informa 3/3, 2/3 ni 2/3. | FAIL | `e2e-17-1mes.png`, `e2e-17-2meses-abajo.png`, `e2e-17-3meses.png` |
| E2E-18 | Conciliación | Gasto real `$110.000`, detallado `$107.676`, diferencia `$2.324` visible y fuera de las categorías. | `Este mes $110.000`. La diferencia `$2.324` se explica y no se reparte. La dona queda en `Detallado $107.676`. | PASS | `e2e-18-conciliacion.png` |
| E2E-19 | Exclusión de compras inválidas | Con una abierta de `$50.000`, una de prueba de `$25.000` y una anulada de `$10.000`, el gasto histórico sigue en `$346.776`. | Repetición limpia: abierta `$50.000`, prueba `$25.000`, anulada `$10.000`, 4 compras válidas y `validPaid=346776`. La pantalla muestra `Detallado $346.776`. | PASS | `e2e-19-rerun.json`, `e2e-19-exclusiones.png` |
| E2E-20 | Actualización después de eliminar una compra | Enero `$92.700`, disponible `$57.300`, 1 compra. Acumulado `$306.376`. Historial, categorías, indicadores y gráfica se recalculan. | Tras anular la compra de `$40.400`, el persistido quedó en enero `$92.700`, 1 compra y acumulado `$306.376`. La pantalla muestra `Detallado $306.376` y enero como `93 mil`. No muestra enero `$92.700` ni disponible `$57.300`. | FAIL | `followup.json`, `e2e-20-anulacion.png` |
| E2E-21 | Restauración del respaldo histórico | 1 compra cerrada, 35 productos, ticket `$651.960`, detallado `$532.673`, diferencia `$119.287`. Reimportar no duplica. | No está el archivo real `mercapp-backup-2026-12-05.json`. La reconstrucción no sustituye ese respaldo. | BLOCKED | `demeter/fixtures/mercapp-backup-2026-12-05.reconstruction.json` |
| E2E-22 | Límites de fechas | `2027-01-01T04:59:59Z` cae en diciembre y `2027-01-01T05:00:00Z` en enero. Un mes vacío y el mes en curso no se presentan como tendencia comprobada. | Estadísticas asignó `$5.000` a diciembre y `$4.000` a enero. El historial fechó la compra de `$4.000` como `31 de dic de 2026` porque muestra `createdAt`. Febrero vacío muestra `$0` y también `-$4.000 · -100%`. | FAIL | `finish.json`, `e2e-22-diciembre.png`, `e2e-22-enero.png`, `e2e-22-febrero.png`, `e2e-22-marzo.png` |
| E2E-F1 | Experiencia en 320, 375 y 430 px | Registrar, corregir, ver presupuesto, navegar, sin etiquetas técnicas, sin recortes esenciales, controles de al menos `44 × 44`, contraste suficiente, persistencia y cifras conciliables. | Añadir y corregir funcionó. No aparecieron `qty`, `closed` ni `open`. Pestañas de `58 × 52` o más. Contraste medido entre `5,14` y `15,60`. Con la barra de escritura abierta, `Cerrar compra` no está visible. A 320 px el aviso de compra guardada se recorta y la barra inferior tapa contenido. No hay forma de consultar un mes anterior. | FAIL | `e2e-f-320.png`, `e2e-f-375.png`, `e2e-f-430.png`, `e2e-f-320-cierre.png`, `finish.json` |
| E2E-F2 | Versión nativa | Repetir los flujos en la app nativa si está disponible. | Esta máquina es Linux. No hay emulador ni dispositivo nativo. | BLOCKED | entorno de ejecución |
| E2E-F3 | Carrito de 50 productos | Registrar, consultar y eliminar al menos 50 productos, y conservar el resultado al recargar. | 50 productos, búsqueda `itembx` encontró 1 de 50, al quitarlo quedaron 49 y la recarga conservó 49. Total visible de los 50: `$101.225`. | PASS | `e2e-f-50.png`, `finish.json` |
| E2E-G1 | Pérdida de conectividad | Conservar datos, comunicar el error y permitir seguir. | Sin red se agregó leche. Quedaron papa y leche, total visible `$12.000`. El registro local no dependió de la red. | PASS | `e2e-g-offline.png` |
| E2E-G2 | Fallo del proveedor LLM | Conservar el carrito, comunicar el error y permitir seguir. | Ollama no respondió. El aviso dijo `La ayuda automática no respondió. Te dejamos ideas caseras.` El carrito siguió en `$15.000`. | PASS | `e2e-g-llm.png` |
| E2E-G3 | Respuesta inválida del LLM | Conservar datos y no romper el flujo. | La respuesta simulada no era JSON. La pantalla siguió con ideas caseras y el carrito en `$15.000`. | PASS | `e2e-g-llm-invalido.png`, `finish.json` |
| E2E-G4 | Tiempo de espera agotado | Conservar datos y recuperar el flujo. | La petición quedó sin respuesta. A los `90.737` ms la pantalla volvió a ideas caseras. El carrito siguió en `$15.000`. | PASS | `e2e-g-timeout.png` |
| E2E-G5 | Cierre inesperado | No perder la compra abierta. | Al reabrir, papa seguía en `$8.000`. | PASS | `e2e-g-cierre.png` |
| E2E-G6 | Doble pulsación | No duplicar el producto ni la compra cerrada. | Un solo `papa` de `$8.000` y una sola compra cerrada de `$8.000`. | PASS | `e2e-g-doble.png`, `finish.json` |
| E2E-G7 | Respaldo corrupto | Conservar los datos y comunicar el error. | El texto `{esto no es un respaldo` mostró `Ese archivo no se entiende`. Papa siguió en `$8.000`. | PASS | `e2e-g-backup.png` |
| E2E-G8 | Cantidades y precios inválidos | Rechazar el valor, conservar lo existente y comunicar el error. | `-3` se guardó como `3` unidades y el total pasó de `$8.000` a `$24.000`, sin aviso. Luego el precio `0` dejó `papa` `sin precio` y el carrito en `$0`. | FAIL | `finish.json`, `e2e-g-invalido.png` |

## Precondiciones, pasos y datos

Los datos de cada escenario son los del plan de validación. Las precondiciones comunes fueron: contexto aislado, recorrido de bienvenida marcado como completado, y presupuesto del escenario.

- Suite A: presupuesto `$400.000`. Las frases con dígitos sí registraron carne, huevos, arroz, queso, yogur y agua. Cada acumulado se leyó en pantalla y en el almacenamiento.
- Suite B: las frases se escribieron en la barra de agregar. No hubo confirmación previa al guardado.
- Suite C y D: presupuesto mensual `$150.000`. Reloj de diciembre 2026, enero 2027, febrero 2027 y consulta en marzo 2027.
- Suite E: la conciliación usó ticket `$110.000` sobre detalle `$107.676`. La exclusión se repitió con las tres compras inválidas presentes a la vez.
- Suite F: anchos 320, 375 y 430. El carrito largo usó nombres distintos porque el parser quita los números del nombre y `producto 1` / `producto 50` terminan llamándose `producto`.
- Suite G: se provocó el fallo en la interfaz o en la red del navegador, y se comprobó el carrito después.

## Fórmula de la canasta habitual

`idealMonthlyMarket` no usa la regla propuesta de “presente en al menos 2 de los últimos 3 meses”.

- Con menos de 3 meses distintos no muestra estimación.
- Frecuencia = veces comprado / meses distintos de ese producto.
- Cantidad típica = moda de cantidad y unidad, multiplicada por esa frecuencia.
- Precio = último precio unitario.
- En el fixture de 3 meses el total visible fue `$217.643` y entraron productos de un solo mes, como lomo, café y mozzarella.

## Línea base de interacción

Medición automática en viewport de 375 px, no cronometrada con personas:

| Tarea | Tiempo observado | Interacciones observadas |
|---|---|---|
| Añadir un producto | `460` ms | Abrir la barra, escribir la frase y confirmar |
| Corregir una cantidad | `769` ms | Abrir el producto, cambiar cantidad y pulsar Listo |
| Consultar el presupuesto | Visible en Mercado, sin otra pantalla | El disponible se lee en la tarjeta |
| Finalizar una compra | `879` ms | Cerrar compra, escribir el ticket y guardar |
| Consultar el gasto de un mes anterior | `410` ms hasta Estadísticas | No se puede elegir el mes; la consulta pedida no se completa |

A 320 px el alta tardó `451` ms y la corrección `792` ms. A 430 px, `443` ms y `823` ms.

## Comandos ejecutados

```bash
cd demeter
node scripts/e2e-acceptance.mjs
node scripts/e2e-followup.mjs
node scripts/e2e-finish.mjs
node scripts/e2e-rest.mjs
node scripts/e2e-19-rerun.mjs
```

`e2e-acceptance.mjs` terminó la lectura de suites A-E y se detuvo en la navegación de la suite F porque buscó el rol `button` en pestañas que son `tab`. `e2e-followup.mjs` completó precios, canasta y una exclusión parcial, y se detuvo al buscar `producto 50` en una lista virtualizada. `e2e-finish.mjs` dejó la evidencia de fechas y se detuvo en el carrito de 50 por el mismo nombre colapsado. `e2e-rest.mjs` completó el carrito, la suite F y la suite G. `e2e-19-rerun.mjs` repitió E2E-19 con la compra abierta, la de prueba y la anulada al mismo tiempo.

El primer intento de E2E-19 en `results.json` no se usa como resultado: ese script cerró la compra abierta y el gasto válido subió a `$396.776`. La repetición limpia es la que sostiene el PASS.

## Bugs

| Severidad | Bug | Escenario |
|---|---|---|
| Crítica | Las frases con números en palabras se guardan sin precio, y `$32.000/kg` por 750 g se guarda como total `$32.000`. El carrito queda con un total que no es el de la compra. | E2E-06 |
| Crítica | No se puede elegir el mes. En marzo, diciembre, enero y febrero no muestran compras, gasto, disponible ni porcentaje. Tras anular, enero `$92.700` y disponible `$57.300` no aparecen. | E2E-12, E2E-13, E2E-14, E2E-20 |
| Alta | Una frase ambigua se guarda sin pedir aclaración. | E2E-07 |
| Alta | La cantidad `-3` se convierte en `3` y multiplica el precio. El precio `0` borra el importe y deja el carrito en `$0`. | E2E-G8 |
| Alta | El historial fecha la compra con `createdAt`. La compra cerrada el `2027-01-01T05:00:00Z` aparece como `31 de dic de 2026`. En el fixture de tres meses, `$92.700` de enero aparece el `10 de dic de 2026` y `$106.000` de febrero aparece el `20 de ene de 2027`. | E2E-22, historial |
| Alta | El historial de precios no muestra la serie mensual ni los porcentajes pedidos. `5,6%` y `-4,2%` quedan fuera de la tolerancia de `0,01` puntos frente a `5,56%` y `-4,17%`. | E2E-15 |
| Media | El porcentaje de presupuesto se redondea a entero: `98%` y `104%` en lugar de `97,925%` y `103,525%`. El disponible y el exceso en pesos sí son correctos. | E2E-01, E2E-02 |
| Media | La gráfica mensual redondea a miles y no muestra las variaciones de `$25.424` / `23,61%` ni `$27.100` / `20,36%`. | E2E-13 |
| Media | La canasta de 3 meses no identifica recurrencia 3/3 y 2/3; incluye productos de un solo mes. | E2E-17 |
| Media | Un mes vacío y en curso muestra `-$4.000 · -100%` frente al mes anterior. | E2E-22 |
| Media | Con la barra de escritura abierta no se ve `Cerrar compra`. A 320 px el aviso superior se recorta y la barra inferior tapa contenido. | E2E-F1 |
| Baja | La búsqueda exacta `Cubeta de huevos x30` no encuentra el producto guardado como `huevos x`. | E2E-15 |

No se observó pérdida de datos al recargar, al cerrar la app, al quedarse sin red ni al rechazar un respaldo corrupto. El cierre de una compra no duplicó el historial en E2E-05 ni en la doble pulsación.

## Revisión independiente

Un revisor aparte contrastó `results.json`, `followup.json`, `finish.json` y las capturas. Señaló que E2E-19 no podía pasar con la repetición anterior, porque esa repetición no dejó al mismo tiempo la compra abierta, la de prueba y la anulada. Esa observación se aceptó y E2E-19 se volvió a ejecutar. El resultado limpio está en `e2e-19-rerun.json`.

El mismo revisor sostuvo el FAIL de E2E-01, E2E-02, E2E-06, E2E-07, E2E-12 a E2E-17, E2E-20 y E2E-22, y la recomendación de no lanzar.

## Recomendación de lanzamiento

**No aprobar el lanzamiento.**

Hay fallos críticos de cálculo monetario en la captura por frase y de estadísticas mensuales que una persona no puede consultar ni conciliar con los valores pedidos. Además siguen bloqueados el dictado, la app nativa y la restauración del respaldo real. Mientras esos puntos sigan abiertos, MercApp no está lista para uso por personas reales en las condiciones de este plan.
