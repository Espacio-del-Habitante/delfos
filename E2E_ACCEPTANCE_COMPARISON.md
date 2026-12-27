# Comparación de aceptación de MercApp

Línea base: `E2E_ACCEPTANCE_REPORT.md`, validación del commit `210bcae`, 24 de diciembre de 2026.

Nuevo informe: `E2E_ACCEPTANCE_REPORT_REMEDIATION.md`, reejecución integrada del 25 de diciembre de 2026, hora de America/Bogota.

Los criterios de dinero siguen en `$0`. Los porcentajes visibles siguen la política de presentación del nuevo informe. Un escenario bloqueado sigue sin contar como aprobado. La aprobación se calcula sobre 34 escenarios.

## Resultado

| Métrica | Línea base `210bcae` | Remediación |
|---|---|---|
| Escenarios definidos | 34 | 34 |
| Aprobados | 17 | 32 |
| Fallidos | 14 | 0 |
| Bloqueados | 3 | 2 |
| Aprobación | 50,00% | 94,12% |
| Recomendación | No lanzar | No lanzar |

La aprobación sube de `17 / 34 = 50,00%` a `32 / 34 = 94,12%`.

## Escenarios que cambian de estado

| ID | Antes | Ahora | Qué cambió |
|---|---|---|---|
| E2E-01 | FAIL | PASS | El total `$391.700` ya mostraba bien. El porcentaje visible pasó de `98%` a `97,925%`. |
| E2E-02 | FAIL | PASS | El exceso `$14.100` ya mostraba bien. El porcentaje visible pasó de `104%` a `103,525%`. |
| E2E-06 | FAIL | PASS | Las frases con números en palabras ya dejan precio. `750 g` a `$32.000/kg` guarda `$24.000`. Los 8 deltas coinciden. |
| E2E-06V | BLOCKED | PASS | El entorno de dictado inyecta la transcripción y recorre el botón de voz. Los 8 subtotales coinciden. Queda la limitación de no usar un micrófono real. |
| E2E-07 | FAIL | PASS | Las tres frases ambiguas piden confirmación y no crean el producto. |
| E2E-12 | FAIL | PASS | Hay selector de mes. Diciembre, enero y febrero muestran gasto, disponible, porcentaje y compras. |
| E2E-13 | FAIL | PASS | La lista bajo la gráfica muestra los importes exactos y las variaciones `23,61%` y `20,36%`. |
| E2E-14 | FAIL | PASS | `Todo` y cada mes muestran los importes de categoría del periodo. La suma del historial es `$346.776`. |
| E2E-15 | FAIL | PASS | El nombre conserva `x30`. La serie muestra `$16.500`, `$18.000` y `$19.000`, con `9,09%`, `5,56%` y `15,15%`. Pechuga `−4,17%`. |
| E2E-16 | FAIL | PASS | Se ven `$40.000` y `$38.000` por kilo, y la variación `−5%`. |
| E2E-17 | FAIL | PASS | Con 3 meses la canasta es `$94.500`: huevos `$38.000`, pechuga `$34.500`, arroz `$22.000`. Entran solo productos de al menos 2 meses. |
| E2E-20 | FAIL | PASS | Tras anular, enero muestra `$92.700`, disponible `$57.300`, 1 compra y acumulado `$306.376`. |
| E2E-22 | FAIL | PASS | El historial usa la fecha de cierre. Febrero vacío muestra `$0` y no presenta `−100%`. |
| E2E-F1 | FAIL | PASS | Con la barra abierta, `Cerrar compra` sigue visible. A 320 px el aviso no se recorta. |
| E2E-G8 | FAIL | PASS | `-3` y el precio `0` se rechazan. Papa sigue en `$8.000` y aparece el aviso. |

## Escenarios que conservan el estado

Siguen en PASS: E2E-03, E2E-04, E2E-05, E2E-08, E2E-09, E2E-10, E2E-11, E2E-18, E2E-19, E2E-F3, E2E-G1, E2E-G2, E2E-G3, E2E-G4, E2E-G5, E2E-G6 y E2E-G7.

E2E-G4 ya pasaba. La recuperación bajó de `90.737` ms a `8328` ms, y el carrito siguió en `$15.000`.

Siguen bloqueados:

| ID | Antes | Ahora | Motivo |
|---|---|---|---|
| E2E-21 | BLOCKED | BLOCKED | No está el archivo real `mercapp-backup-2026-12-05.json`. |
| E2E-F2 | BLOCKED | BLOCKED | No hay emulador ni dispositivo nativo en esta máquina. |

## Hallazgos de la línea base

| Hallazgo | Estado ahora |
|---|---|
| Números en palabras sin precio, y `$32.000/kg` guardado como total | Corregido en E2E-06 |
| Precio unitario confundido con total, y frases ambiguas guardadas sin pregunta | Corregido en E2E-06 y E2E-07 |
| Gramos, kilos y presentaciones | E2E-01, E2E-08 y E2E-16 conservan `10 kg`, `500 g`, `600 ml` y el precio por kilo del café |
| Cantidad negativa y precio `0` | Corregido en E2E-G8 |
| Nombres `huevos x30`, `arroz 5 kg` y `queso 500 g` | Visibles en E2E-01 y E2E-15. El parser conserva `cafe 425 g` |
| Selector de mes y fecha de cierre | Corregido en E2E-12 y E2E-22 |
| Estadísticas tras anular | Corregido en E2E-20 |
| Comparar un mes incompleto o vacío como `−100%` | Corregido en E2E-22 |
| Canasta con productos de un solo mes | Corregido en E2E-17 |
| Recortes a 320 px y `Cerrar compra` tapado | Corregido en E2E-F1 |
| Espera larga del LLM | E2E-G4 recupera en `8328` ms y el carrito sigue usable |

## Evidencia

- Línea base: `E2E_ACCEPTANCE_REPORT.md` y `demeter/docs/e2e-acceptance/`.
- Remediación: `demeter/docs/e2e-acceptance/remediation/results.json` y las capturas de esa carpeta.
- Revisión independiente del ciclo de remediación: 32 PASS, 0 FAIL, 2 BLOCKED.

## Lanzamiento

**No aprobar el lanzamiento.** La aprobación de `94,12%` deja fuera E2E-21 y E2E-F2. Hace falta el respaldo real `mercapp-backup-2026-12-05.json` y una pasada en la app nativa antes de cerrar el plan de 34 escenarios.
