# Informe de aceptación: evolución funcional de MercApp

Fecha: 27 de diciembre de 2026.

## Recomendación: NO-GO para el lanzamiento completo

Las cinco funciones están integradas y las pruebas web no muestran fallos pendientes. Antes de un lanzamiento completo falta verificar el reconocimiento de fotografías reales con un proveedor LLM y las notificaciones nativas en Android o iOS. Los escenarios bloqueados no se cuentan como aprobados. La versión puede revisarse en un entorno web controlado.

## Resultados

Un agente de QA independiente escribió y ejecutó E01–E29 en Chrome sobre la compilación web del commit `911630c`: **29 PASS, 0 FAIL, 0 BLOCKED**. Los cambios posteriores de esta rama solo agregan pruebas, documentación y evidencia.

`npm run check` terminó correctamente: verificación de TypeScript, pruebas de dominio, integración, persistencia y contratos LLM. La compilación `expo export --platform web` también terminó correctamente.

| ID | Escenario | Estado | Evidencia |
| --- | --- | --- | --- |
| E01 | Onboarding personalizado para dos personas y una semana | **PASS** | [Captura](e2e-acceptance/evolution/E01.jpg) |
| E02 | Alergia al maní y advertencia sobre etiquetas | **PASS** | [Captura](e2e-acceptance/evolution/E02.jpg) |
| E03 | Omitir preferencias opcionales | **PASS** | [Captura](e2e-acceptance/evolution/E03.jpg) |
| E04 | Agregar exactamente tres productos recomendados | **PASS** | [Captura](e2e-acceptance/evolution/E04.jpg) |
| E05 | Recuperar y modificar preferencias | **PASS** | [Captura](e2e-acceptance/evolution/E05.jpg) |
| E06 | LLM no disponible y alternativa local | **PASS** | [Captura](e2e-acceptance/evolution/E06.jpg) |
| E07 | Comparar fotografías de cafés | **PASS** | [Captura](e2e-acceptance/evolution/E07.jpg) |
| E08 | Fotografía sin precio visible | **PASS** | [Captura](e2e-acceptance/evolution/E08.jpg) |
| E09 | Comparar 500 g con 1 kg | **PASS** | [Captura](e2e-acceptance/evolution/E09.jpg) |
| E10 | Impedir comparación entre kilogramos y litros | **PASS** | [Captura](e2e-acceptance/evolution/E10.jpg) |
| E11 | Inflación personal en Estadísticas | **PASS** | [Captura](e2e-acceptance/evolution/E11.jpg) |
| E12 | Más cantidades al mismo precio | **PASS** | [Captura](e2e-acceptance/evolution/E12.jpg) |
| E13 | Excluir productos sin precio comparable | **PASS** | [Captura](e2e-acceptance/evolution/E13.jpg) |
| E14 | Historial insuficiente para calcular tendencia | **PASS** | [Captura](e2e-acceptance/evolution/E14-empty.jpg) |
| E15 | Duplicar una receta de dos a cuatro porciones | **PASS** | [Captura](e2e-acceptance/evolution/E15.jpg) |
| E16 | Consolidar arroz de dos recetas | **PASS** | [Captura](e2e-acceptance/evolution/E16.jpg) |
| E17 | Sumar energía estimada de tres comidas con datos USDA | **PASS** | [Captura](e2e-acceptance/evolution/E17.jpg) |
| E18 | Indicar cálculo parcial sin información energética | **PASS** | [Captura](e2e-acceptance/evolution/E18.jpg) |
| E19 | Comprar un producto sin fecha de vencimiento | **PASS** | [Captura](e2e-acceptance/evolution/E19.jpg) |
| E20 | Vencimiento en tres días en America/Bogota | **PASS** | [Captura](e2e-acceptance/evolution/E20.jpg) |
| E21 | Dos lotes con fechas y recordatorios independientes | **PASS** | [Captura](e2e-acceptance/evolution/E21.jpg) |
| E22 | Consumir alimento y cancelar su recordatorio | **PASS** | [Captura](e2e-acceptance/evolution/E22.jpg) |
| E23 | Cambiar vencimiento y reprogramar sin duplicados | **PASS** | [Captura](e2e-acceptance/evolution/E23.jpg) |
| E24 | Denegar notificaciones y conservar avisos internos | **PASS** | [Captura](e2e-acceptance/evolution/E24.jpg) |
| E25 | Persistencia tras recargar y cerrar inesperadamente | **PASS** | [Captura](e2e-acceptance/evolution/E25.jpg) |
| E26 | Funciones locales sin conexión | **PASS** | [Captura](e2e-acceptance/evolution/E26-ia.jpg) |
| E27 | Preservar compras históricas anteriores a la actualización | **PASS** | [Captura](e2e-acceptance/evolution/E27.jpg) |
| E28 | Resoluciones móviles y escritorio, accesibilidad y teclado | **PASS** | [Captura](e2e-acceptance/evolution/E28-320-onboarding.jpg) |
| E29 | Respuesta inválida y timeout del LLM | **PASS** | [Captura](e2e-acceptance/evolution/E29-propuesta.jpg) |
| E30 | Suite E2E histórica | **PASS** en web | 32 PASS, 0 FAIL y 2 escenarios históricos BLOCKED, detallados abajo |

Detalles: [resultados E01–E29](e2e-acceptance/evolution/results.json) y [resultados históricos](e2e-acceptance/evolution/historical-results.json).

## Verificaciones complementarias

| Verificación | Estado | Detalle |
| --- | --- | --- |
| Extracción con respuestas LLM simuladas | **PASS** | E07 y E08 cargaron imágenes sintéticas desde la interfaz y comprobaron precio, contenido, correcciones y datos faltantes. |
| Carga de fotografías reales con extracción simulada | **PASS** | E08 cargó fotografías de Open Food Facts: Colcafé, 170 g, y Juan Valdez, 95 g. Se comprobó visualmente que ninguno de los dos empaques muestra precio. La respuesta del proveedor fue simulada. |
| Reconocimiento de fotografías reales por un LLM | **BLOCKED** | El entorno no tiene credenciales de proveedores LLM ni un modelo local disponible. |
| Recordatorios web y cancelación | **PASS** | E20–E24 comprobaron la interfaz y la programación con notificaciones del navegador simuladas. |
| Notificaciones nativas | **BLOCKED** | No hay dispositivo ni emulador Android o iOS. Las pruebas automatizadas del servicio de recordatorios sí se ejecutaron. |
| E2E-21, respaldo histórico real | **BLOCKED** | No está disponible `mercapp-backup-2026-12-05.json`. E27 y las pruebas de integración verificaron la migración con datos históricos de prueba. |
| E2E-F2, suite histórica en aplicación nativa | **BLOCKED** | No hay dispositivo ni emulador nativo. |

## Evidencia de cálculos

| Caso | Cálculo | Resultado verificado |
| --- | --- | --- |
| Café A | $22.400 / 0,425 kg | $52.705,88 por kg |
| Café B | $24.000 / 0,500 kg | $48.000 por kg |
| Diferencia entre cafés | (52.705,882… − 48.000) / 52.705,882… × 100 | B es 8,93 % más económico por kg; cuesta $1.600 más y contiene 75 g adicionales. A tiene el menor precio total. |
| Conversión | 500 g = 0,5 kg; $3.000 / 0,5 kg | $6.000 por kg |
| Unidades incompatibles | kg frente a litros | La aplicación impide la comparación directa. |
| Canasta anterior | 2 × $18.000 + 1,5 × $22.000 | $69.000 |
| Canasta actual | 2 × $19.500 + 1,5 × $24.000 | $75.000 |
| Inflación personal | ($75.000 − $69.000) / $69.000 × 100 | $6.000; 8,70 % |
| Mayor cantidad al mismo precio | Mismos precios unitarios | 0 % |
| Receta de 2 a 4 porciones | Multiplicar cada ingrediente por 2 | 600 g de pollo, 400 g de arroz y 200 g de verduras |
| Consolidación | 200 g + 300 g de arroz | 500 g de arroz |
| Energía planificada | 450 + 650 + 500 | 1.600 kcal estimadas por persona; parcial si falta información de algún ingrediente |
| Vencimiento | 10/01/2027 → 13/01/2027, America/Bogota | Vence en tres días |

## Defectos corregidos

- Las restricciones alimentarias se unificaron para propuestas, sugerencias y recetas existentes.
- El precio estimado no se ajustaba al cambiar la cantidad o la unidad de un producto del carrito.
- Las fechas de las comidas ahora usan la fecha local del usuario.
- Se eliminaron propiedades duplicadas y una variable duplicada introducidas durante la integración.
- Los radios y checkboxes no se podían seleccionar con la barra espaciadora.
- Las opciones y los campos de restricciones tenían etiquetas accesibles duplicadas.
- El panel de vencimientos se cerraba al agregar el primer producto sin una compra activa.
- Los lotes con la misma fecha eran difíciles de distinguir; ahora muestran su número de lote.
- Tras un error al leer una fotografía aparecían dos acciones idénticas para escribir el producto.
- En pantallas móviles, el resumen del presupuesto de la propuesta cortaba palabras.
- Con precios pendientes, la propuesta podía indicar que estaba dentro del presupuesto.
- Las solicitudes a proveedores en la nube ahora detectan de inmediato la falta de conexión.
- La prueba histórica de precios seleccionaba el nuevo acceso de inflación; se precisó su selector.

Durante la primera ejecución de QA también se corrigieron selectores y supuestos de las pruebas, conservando los resultados esperados de los cálculos.

## Pendientes y limitaciones

- Completar las verificaciones BLOCKED de este informe.
- En web no se garantizan notificaciones con la aplicación cerrada. MercApp informa esta limitación y muestra recordatorios dentro de la aplicación.
- E26 desconectó la red después de cargar la aplicación; no se comprobó la apertura inicial de la web sin conexión.
- La aplicación no puede garantizar la ausencia de trazas de alérgenos. Los datos nutricionales cubren un subconjunto de USDA FoodData Central; los alimentos sin datos se indican como desconocidos.

## Ejecutar las pruebas

Desde `demeter/`:

```bash
npm run check
npm run check:evolution

npm install --no-save playwright-core
npx expo start --web --port 8081

# En otra terminal
npm run e2e:evolution
E2E_ONLY=E01,E07 npm run e2e:evolution
node scripts/e2e-remediation.mjs
```

Las opciones de la suite están en [e2e-acceptance/evolution/README.md](e2e-acceptance/evolution/README.md). Los fixtures están en `demeter/fixtures/evolution/`. La arquitectura está documentada en [PLANIFICACION.md](PLANIFICACION.md) y los contratos de IA en [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md).
