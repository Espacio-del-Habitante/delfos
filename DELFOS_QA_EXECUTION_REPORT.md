# Delfos — informe de ejecución QA

Certificación de Delfos Desktop. No se corrigió ningún hallazgo durante la ejecución.

**Fecha:** 31 de diciembre de 2026 (America/Bogota).  
**Código:** `e4c77d5`.  
**Datos:** ficticios, directorio `/tmp/delfos-qa-data`.  
**API de QA:** `127.0.0.1:5010`. **UI de QA:** `127.0.0.1:4322`.

Evidencia cruda: `docs/qa-evidence/`.

## Resumen

| Tipo | Ejecutado | PASS | FAIL | BLOCKED |
|------|-----------|------|------|---------|
| Unitaria | 146 pruebas | 145 | 1 | 0 |
| API / integración núcleo, plan, inversiones, respaldo | 78 escenarios registrados | 71 | 7 | 0 |
| UI / E2E | 16 capturas útiles + modal | 12 | 3 | 1 |
| Copiloto con modelo | 40 escenarios | 0 | 0 | 40 |
| Voz real y OCR con imagen útil | 2 | 0 | 0 | 2 |

Los FAIL de API incluyen dos hallazgos reales de integridad o contrato, y también comprobaciones donde el comportamiento observado no cumple el esperado de certificación. El detalle está abajo.

Dictamen: **NO-GO**. Ver `DELFOS_MIGRATION_BASELINE.md`.

## Unitarias

Comando: `python3 -m unittest discover -s tests -v`.

Resultado: 146 pruebas, 1 fallo.

`test_allocation_fixed_expense_lowers_savings` espera gasto del mes 1.500.000 y obtuvo 0.

Causa verificada, sin corregir:

1. La prueba fija el mes de los KPIs en `2026-07` y fecha el ingreso en `2026-07-01`.
2. `confirm_allocation` crea el gasto de fijos sin fecha.
3. `add_expense` usa `_today()`, que es la fecha UTC del servidor. En esta ejecución, `2026-12-31`.
4. El KPI de julio no ve un gasto fechado en diciembre.

Reproducción aislada: el gasto de allocation quedó con fecha `2026-12-31`, monto 1.500.000, source `allocation`. En el mes real de la corrida, el KPI sí sumó 1.500.000. La prueba está atada al calendario, y el producto fecha el gasto de fijos en el día de la confirmación, no en la fecha del ingreso.

## Núcleo financiero

Precondición común: libro aislado, cuentas ficticias Nómina, Ahorro y Broker USD.

| ID | Esperado | Real | Estado | Severidad | Evidencia |
|----|----------|------|--------|-----------|-----------|
| FIN-01 | Tres cuentas | HTTP 200 | PASS | alta | API |
| FIN-02 | 400 sin nombre | HTTP 400 | PASS | media | API |
| FIN-03 | Nombre editado | HTTP 200 | PASS | media | API |
| FIN-04 | Saldo 950000 tras gasto 50000 | 950000 | PASS | alta | API |
| FIN-05 | Saldo 1050000 tras ingreso 100000 | 1050000 | PASS | alta | API |
| FIN-06 | Saldo 1025000 tras dos gastos | 1025000 | PASS | alta | API |
| FIN-07 | Editar gasto de 15000 a 5000 deja 1035000 | 1035000 | PASS | alta | API |
| FIN-08 | Borrar ese gasto deja 1040000 | 1040000 | PASS | alta | API |
| FIN-09 | Monto 0 rechazado | HTTP 400 | PASS | alta | API |
| FIN-10 | Monto negativo rechazado | HTTP 200, guardó −25000 y el saldo subió | FAIL | crítica | `api_results.json` |
| FIN-11 | Decimal 10.55 mueve el saldo a 989.45 desde 1000 | 989.45 en retest | PASS | media | retest de precisión |
| FIN-12 | Monto 1e15 no produce 500 | HTTP 200, se guardó | PASS | media | API. No hay tope de monto |
| FIN-13 | Gasto USD no mueve cuenta COP | Retest: saldo 989.45 intacto | PASS | alta | El primer FAIL fue del arnés, por saldo previo alterado |
| FIN-14 | Gasto 25 USD deja broker en 475 | 475 | PASS | alta | API |
| FIN-15 | Nota creada | HTTP 200 | PASS | media | API |
| FIN-16 | Nota vacía rechazada | HTTP 400 | PASS | baja | API |
| FIN-17 | Categoría creada | HTTP 200 | PASS | media | API |
| FIN-18 | Borrar cuenta | Cuenta ausente | PASS | alta | API |
| FIN-19 | Transferencia manual | HTTP 405; no hay ruta | FAIL | media | Solo existe dentro de allocation |
| FIN-20 | Página 2 de 10 | 10 ítems, total > 10 | PASS | media | API |
| FIN-21 | Filtro noviembre + texto | Hubo resultados | PASS | media | API |
| FIN-22 | Filtro diciembre | HTTP 200 | PASS | media | API |
| FIN-23 | Dos altas iguales | Dos ids | PASS | media | No hay idempotencia; se registra como comportamiento |
| FIN-24 | 20 escrituras concurrentes | No se perdió ninguna | PASS | alta | API, un proceso |
| FIN-25 | Archivo escrito | JSON en el directorio aislado | PASS | alta | disco |
| FIN-26 | Resumen mensual | Presente | PASS | media | API |
| FIN-27 | Fecha por defecto | `_today()` usa UTC; KPI usa Bogotá | PASS | media | Riesgo entre 00:00 y 05:00 UTC |
| FIN-28 | Reinicio de API | Cuentas y gastos seguían | PASS | alta | relectura tras reinicio |

Trazabilidad: cada gasto conserva id, fecha, cuenta, monto, moneda, categoría, descripción y `source`. No hay bitácora de cambios aparte del registro actual.

## Planificación

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| PLN-01 | Onboarding incompleto en libro nuevo | false | PASS | alta |
| PLN-02 | Perfil guardado | HTTP 200 | PASS | alta |
| PLN-03 | Meta creada | HTTP 201, `goal_001` | PASS | alta | El arnés esperaba 200; el producto responde 201 |
| PLN-04 | Tres cuentas | HTTP 200 | PASS | alta |
| PLN-05 | Avance 3000000 | 3000000 | PASS | alta |
| PLN-06 | Dos cuentas suman 3500000 | 3500000 | PASS | alta |
| PLN-07 | Ahorro 80% | 80.0 | PASS | alta |
| PLN-08 | Fijos 1500000 | 1500000, sin warning | PASS | alta |
| PLN-09 | Aviso de ingreso insuficiente | `summary.warning` = “Ingreso insuficiente para cubrir fijos”; fijos capados a 1000000; otras líneas deshabilitadas | PASS | alta |
| PLN-10 | Parcial 600000 → fijos 180000 | 180000 | PASS | alta |
| PLN-11 | Quincena fijos 750000; semana 375000 | Ambos coinciden | PASS | alta |
| PLN-12 | Tras confirmar fijos, gasto del mes 2500000 y ahorro 50% | Coincidió | PASS | alta |
| PLN-13 | Rechazar líneas no crea gastos | Mismo conteo | PASS | alta |
| PLN-14 | Aporte editado a 100000 sube Emergencia | Subió 100000 | PASS | alta |
| PLN-15 | Línea de colchón presente | Presente | PASS | media |
| PLN-16 | Línea de inversión presente | Presente | PASS | media |
| PLN-17 | Prueba golden de allocation | Falló | FAIL | alta |
| PLN-18 | Recorrer wizard en UI desde instalación nueva | No se recorrió: el libro de UI ya tenía perfil completo | BLOCKED | media |

## Inversiones

Cálculo independiente frente a la API, con el escenario de la sección de inversiones del plan.

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| INV-01 | Quedan 15 AAPL, promedio 110, costo 1650 | qty 15, average 110, cost 1650 | PASS | alta |
| INV-02 | Efectivo −585 | −585 | PASS | alta |
| INV-03 | Aportes netos 950 | 950 | PASS | media |
| INV-04 | Realizado 100 | 100 | PASS | alta |
| INV-05 | Tras vender 15, sin posición abierta | Sin posición abierta | PASS | alta |
| INV-06 | Venta de MSFT sin compra avisa | Hubo warnings | PASS | alta |
| INV-07 | Cotización informada | AAPL 337.3245, delayed, yfinance, confianza ok | PASS | media |
| INV-08 | Comparación con referencia | `broker_comparison` presente | PASS | media |
| INV-09 | Export CSV | HTTP 200 | PASS | media |
| INV-10 | Export XLSX | HTTP 200 | PASS | media |
| INV-11 | La tarjeta Inversiones del inicio debe distinguirse del valor de mercado | Inicio sumó 5695 USD, total de montos del libro incluyendo ventas, depósito, retiro y dividendo. Portafolio: 1332.24 | FAIL | alta | `docs/qa-evidence/desktop_inversiones_libro.png` y pantalla de inicio |
| INV-12 | OCR de captura | HTTP 503: no está `llava` | BLOCKED | alta |
| INV-13 | Comisión dentro del costo | No se armó un caso aparte con `closing_cost` | BLOCKED | media |

La ganancia no realizada no se contrastó a mano contra el precio 337.3245 en esta tabla; la pantalla mostró no realizada +237.24 sobre costo 100 y valor 337.24, coherente con una unidad. El realizado de la pantalla, +130, corresponde a las ventas posteriores del mismo libro, no al caso aislado de +100.

Etiquetas: “Rentabilidad neta” y “Realizada neta” están separadas. El efectivo negativo muestra el aviso correcto. La referencia de broker en 1 USD produjo una diferencia, como corresponde.

## Copiloto

No había Ollama ni API key. No se instaló un modelo. Los 40 escenarios IA-01 a IA-40 quedan **BLOCKED**.

Lo que sí se ejecutó sin modelo:

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| IA-35 | Analyze sin IA no persiste | HTTP 503, `ai_available` false, sin gasto nuevo de IA | PASS | alta |
| IA-36 | Chat sin IA no tumba la API | HTTP 200, `ai_available` false | PASS | alta |
| IA-37 | Mensaje vacío | HTTP 400 | PASS | baja |
| UI chat | Aviso entendible | Se guardó “Hola” y respondió que no pudo hablar con Ollama, con el error técnico de conexión | PASS | media | `docs/qa-evidence/chat_sin_ia.png` |

Ninguna cifra del copiloto pudo compararse con el cálculo determinista, porque el modelo no respondió.

## Captura e importación

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| IMP-01 | Preview no persiste | HTTP 200 | PASS | media |
| IMP-02 | Confirmar crea un gasto | Un gasto más | PASS | alta |
| IMP-03 | CSV inválido controlado | HTTP 200, 0 filas, sin error | FAIL | media | No distingue archivo inválido de archivo vacío de datos |
| IMP-04 | CSV vacío | HTTP 400 | PASS | media |
| IMP-05 | Reimportar el mismo CSV no duplica | Quedaron 2 gastos “CSV QA” | FAIL | alta |
| VOZ-01 | Sin audio | HTTP 400 | PASS | media |
| VOZ-02 | Dictado real | No hay micrófono ni Whisper en este entorno | BLOCKED | alta |
| OCR-01 | Sin imagen | HTTP 400 | PASS | media |
| OCR-02 | Sin modelo de visión | HTTP 503 con instrucción de instalar `llava` | PASS | media | El error está controlado; la lectura de capturas no se certificó |

## Respaldo y privacidad

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| BKP-01 | Reset sin palabra | HTTP 400 | PASS | alta |
| BKP-02 | Export | HTTP 200 | PASS | alta |
| BKP-03 | Sin keys | El texto exportado no contiene `api_key` | PASS | alta |
| BKP-04 | Restore incompleto | HTTP 400 | PASS | alta |
| BKP-05 | Sin RESTAURAR | HTTP 400 | PASS | alta |
| BKP-06 | JSON corrupto | HTTP 400 | PASS | alta |
| BKP-07 | Libro sigue | Cuentas presentes | PASS | alta |
| BKP-08 | Restaurar el export completo | No se reimportó el archivo exportado en esta corrida | BLOCKED | alta |
| BKP-09 | Respaldo de versión anterior | No hay fixture de versión anterior en el repo | BLOCKED | media |
| BKP-10 | Directorio de datos inaccesible | No se ejecutó | BLOCKED | media |
| SEC-01 | API local anónima | `GET /api/finance` responde 200 sin credencial | FAIL | alta | Aceptable solo en localhost de un usuario |
| NET-01 | Libro sin IA | Finance siguió en 200 | PASS | media |
| NET-02 | Sin internet | No se cortó la red; yfinance sí respondió | BLOCKED | media |

No se exportó ninguna API key. El entorno no tenía keys configuradas.

## UI y end-to-end

Primer pase: la UI en el puerto 4322 no pudo leer la API porque CORS, con debug apagado, solo permite `localhost:4321`. La pantalla mostró “No se pudieron cargar los datos”. Eso es el estado de error del producto, y también un límite del arnés. Se repitió autorizando el origen de QA. El producto no se modificó.

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| UI-01 | Cinco pantallas cargan datos | Inicio, inversiones, perfil, asistente y configuración cargaron | PASS | alta |
| UI-02 | Viewports 320–430 sin desborde horizontal | `scrollWidth` no superó el ancho | PASS | media |
| UI-02b | 320 px legible | Inversiones: aviso de efectivo cortado, tabla comprimida, barra inferior encima del contenido | FAIL | media | `docs/qa-evidence/mobile_320_inversiones.png` |
| UI-03 | Modal de gasto | “Agregar gasto” visible; el monto aceptó `12.345,67` | PASS | media |
| UI-04 | Error de carga | Mensaje y Reintentar visibles | PASS | media |
| UI-05 | Vacío de inversiones | Visto solo en el pase sin datos por CORS; con datos, el libro se llenó | PASS | baja |
| UI-06 | Onboarding visual | No ejecutado sobre instalación vacía en navegador | BLOCKED | media |

Escritorio: la navegación, el modal y el libro son usables. En 320 px la tabla de 10 columnas no es una lectura cómoda. La barra de desarrollo de Astro aparece abajo; no es parte del producto.

Accesibilidad: no se corrió un auditor automático. Los botones principales tienen texto. No se certificó contraste ni lector de pantalla.

## MercApp → Delfos

MercApp no se modificó. `delfosSync` sigue en `false`.

| ID | Esperado | Real | Estado | Severidad |
|----|----------|------|--------|-----------|
| MRC-01 | Delfos acepta el gasto consolidado | HTTP 200, monto 84500, categoría Mercado | PASS | alta |
| MRC-02 | Un reintento no duplica | Segundo POST creó otro gasto | FAIL | alta |
| MRC-03 | UI de sync | Flag apagado; no se habilitó | BLOCKED | media |
| MRC-04 | Delfos caído y recuperación | No se ejecutó el cliente MercApp | BLOCKED | media |

Asociación: el contrato envía `account_id` y categoría `Mercado`. Delfos no deduplica por descripción, monto y fecha.

## Dictamen

**NO-GO** para iniciar la migración móvil. Los bloqueos están en `DELFOS_MIGRATION_BASELINE.md`.
