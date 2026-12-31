# Delfos — backlog de hallazgos

Hallazgos de la certificación del 31 de diciembre de 2026. No se corrigieron durante la ejecución.

Severidad: crítica, alta, media, baja.

## Abiertos

### BUG-01 — Un gasto negativo se guarda y aumenta el saldo

- **Severidad:** crítica
- **Tipo:** API
- **Escenario:** FIN-10
- **Entrada:** gasto de −25000 COP en una cuenta con saldo.
- **Esperado:** rechazo.
- **Real:** HTTP 200. El saldo subió 25000.
- **Evidencia:** `docs/qa-evidence/api_results.json`
- **Recomendación:** rechazar montos menores o iguales a cero en gasto, ingreso e inversión, en la API y en el servicio. No empezar un cliente nuevo que reutilice esta validación.

### BUG-02 — La tarjeta Inversiones del inicio suma operaciones que no son capital invertido

- **Severidad:** alta
- **Tipo:** UI + API
- **Escenario:** INV-11
- **Real:** el inicio mostró 5695 USD. Esa cifra es la suma de montos del libro: depósitos, compras, ventas, dividendo y retiro. El portafolio, en la misma sesión, valía 1332.24 USD.
- **Esperado:** la etiqueta debe decir qué concepto muestra, y no mezclar entradas y salidas como si fueran inversión vigente.
- **Evidencia:** pantalla de inicio de QA; `GET /api/finance` → `investments_total`.
- **Recomendación:** separar valor de mercado, aportes y suma bruta del libro. No llevar esta cifra a móvil con la etiqueta actual.

### BUG-03 — La API entrega el libro sin autenticación

- **Severidad:** alta
- **Tipo:** API
- **Escenario:** SEC-01
- **Real:** `GET /api/finance` responde 200 sin credencial.
- **Esperado:** aceptable solo mientras el proceso escuche en localhost de un único usuario. Un cliente móvil que salga de ese equipo no puede usar este contrato.
- **Recomendación:** no exponer la API actual. Cualquier cliente remoto necesita identidad y aislamiento antes de leer finanzas.

### BUG-04 — El copiloto no pudo certificarse

- **Severidad:** alta
- **Tipo:** E2E
- **Escenarios:** IA-01 a IA-40
- **Real:** no había Ollama ni API key. Los 40 escenarios quedaron BLOCKED.
- **Esperado:** ejecutarlos contra un modelo y comparar cada cifra con el cálculo del sistema.
- **Recomendación:** no dar por certificado el copiloto. Repetir la batería cuando haya un motor autorizado.

### BUG-05 — Reimportar o reintentar duplica movimientos

- **Severidad:** alta
- **Tipo:** API
- **Escenarios:** IMP-05, MRC-02, FIN-23
- **Real:** el mismo CSV confirmado dos veces dejó dos gastos “CSV QA”. El mismo POST de gasto estilo MercApp creó un segundo id.
- **Esperado:** un reintento no debe duplicar el movimiento.
- **Recomendación:** idempotencia antes de sync, importación repetible o cliente móvil con reintentos.

### BUG-06 — El gasto de fijos de la distribución se fecha el día de la confirmación

- **Severidad:** alta
- **Tipo:** integración
- **Escenario:** PLN-17
- **Real:** al confirmar, el gasto nace con `_today()` en UTC, no con la fecha del ingreso.
- **Efecto:** un salario de julio confirmado en diciembre mueve el gasto a diciembre. El KPI del mes del ingreso no lo ve.
- **Evidencia:** reproducción aislada; gasto `2026-12-31`, source `allocation`.
- **Recomendación:** fechar el gasto y la transferencia con la fecha del ingreso, o documentar y probar el mes de confirmación. Corregir la prueba golden para que no dependa del calendario.

### BUG-07 — La suite unitaria no está verde

- **Severidad:** alta
- **Tipo:** unitaria
- **Real:** 145 de 146. Falla `test_allocation_fixed_expense_lowers_savings`.
- **Recomendación:** dejar la suite verde antes de usar esa prueba como red de la migración.

### BUG-08 — En 320 px la pantalla de inversiones no se lee bien

- **Severidad:** media
- **Tipo:** UI
- **Real:** el aviso de efectivo queda cortado, la tabla se comprime y la barra inferior tapa contenido.
- **Evidencia:** `docs/qa-evidence/mobile_320_inversiones.png`
- **Recomendación:** no tomar esta vista web como baseline visual de móvil. El cliente nuevo necesita lista, no tabla de 10 columnas.

### BUG-09 — Un CSV inválido responde como importación vacía

- **Severidad:** media
- **Tipo:** API
- **Escenario:** IMP-03
- **Real:** HTTP 200, 0 filas, sin error.
- **Recomendación:** distinguir archivo ilegible de archivo sin filas válidas.

### BUG-10 — No hay transferencia manual

- **Severidad:** media
- **Tipo:** API
- **Escenario:** FIN-19
- **Real:** `POST /api/transfers` responde 405. Las transferencias solo nacen al confirmar una distribución.
- **Recomendación:** si el producto promete mover dinero entre cuentas propias, hace falta un flujo explícito. Hoy no está.

### BUG-11 — El chat sin IA muestra el error técnico crudo

- **Severidad:** baja
- **Tipo:** UI
- **Real:** el mensaje incluye `urlopen`, la URL de Ollama y `Connection refused`.
- **Evidencia:** `docs/qa-evidence/chat_sin_ia.png`
- **Recomendación:** mensaje de persona, sin detalle de red.

### BUG-12 — No hay tope para un monto extremo

- **Severidad:** baja
- **Tipo:** API
- **Escenario:** FIN-12
- **Real:** un gasto de 1e15 se guardó.
- **Recomendación:** definir un máximo razonable y rechazar el resto.

## No son defectos de producto

- El primer pase de UI falló por CORS del arnés: el origen 4322 no estaba permitido. Se repitió con el origen autorizado y las pantallas cargaron.
- PLN-03 respondió 201, que es el contrato de creación de meta.
- PLN-09 sí avisa el ingreso insuficiente en `summary.warning`.
- FIN-13, en retest, no movió la cuenta COP con un gasto USD.

## Bloqueados, no cerrados

- 40 diálogos con modelo.
- Dictado real.
- OCR con imagen de operación.
- Restore completo del archivo exportado.
- Respaldo de una versión anterior.
- Disco de datos inaccesible.
- Corte real de internet.
- UI de sync de MercApp.
- Onboarding visual desde cero.
- Comisión de compra en el costo.

## Orden sugerido antes de migrar

1. BUG-01
2. BUG-02
3. BUG-06 y BUG-07
4. BUG-05
5. BUG-03, antes de cualquier cliente fuera de localhost
6. BUG-04, antes de certificar el copiloto móvil
