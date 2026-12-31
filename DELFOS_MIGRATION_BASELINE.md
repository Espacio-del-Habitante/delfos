# Delfos — línea base para una evolución móvil

Esta línea base dice qué quedó certificado de Delfos Desktop el 31 de diciembre de 2026 y si se puede empezar Delfos Mobile.

No inicia la migración. No rediseña la aplicación. No modifica MercApp.

## Dictamen

**NO-GO.**

No se debe empezar la migración móvil mientras sigan abiertos los fallos de la sección siguiente. El núcleo de saldos, perfil, distribución e inversiones tiene partes sólidas, pero la línea base no está cerrada: hay un defecto crítico de montos, una cifra de inversiones engañosa, la suite unitaria no está verde y el copiloto no se pudo ejecutar.

## Fallos que deben corregirse antes de empezar

Solo estos bloquean el inicio. El resto puede seguir en el backlog.

| ID | Por qué bloquea el inicio |
|----|---------------------------|
| BUG-01 | Un monto negativo altera el saldo al revés. Cualquier cliente nuevo heredaría un libro inconsistente. |
| BUG-02 | La cifra “Inversiones” del inicio no es el valor del portafolio ni el capital aportado. Migrar esa etiqueta copiaría un número incorrecto. |
| BUG-06 | La distribución fecha los gastos fijos el día de la confirmación. Los indicadores del mes pueden quedar mal. |
| BUG-07 | La prueba golden de allocation falla. La línea base de regresión no está verde. |
| BUG-05 | Un reintento duplica gastos. Un cliente móvil o el sync de MercApp reintentan. |
| BUG-03 | La API no autentica. No puede ser el backend de una app que salga del equipo local. |
| BUG-04 | Los 40 escenarios del copiloto no se ejecutaron. No hay certificación conversacional que migrar. |

## Qué sí quedó verificado

- Crear, editar y borrar cuentas, gastos e ingresos.
- El saldo se recalcula al editar o borrar.
- Un gasto en otra moneda no mueve la cuenta.
- Monto cero rechazado. Decimal 10.55 conservó dos decimales.
- Escrituras concurrentes en un solo proceso no perdieron movimientos.
- El libro persistió tras reiniciar la API.
- Paginación, búsqueda y filtro de fechas.
- Perfil, metas enlazadas, KPI de ahorro 80% con el caso controlado, distribución suficiente, parcial, quincenal y semanal.
- Ingreso insuficiente: la propuesta capa los fijos y deshabilita el resto, con aviso en `summary.warning`.
- Confirmar solo fijos bajó el ahorro; rechazar líneas no movió el libro.
- Portafolio: promedio 110, venta parcial, realizado 100, efectivo −585, aportes netos 950, cierre de posición y aviso de venta sin compra.
- Cotización yfinance disponible y marcada como retrasada.
- Export CSV/XLSX.
- Preview y confirmación de CSV.
- Respaldo sin API keys, restore corrupto rechazado, reset protegido por palabra.
- Sin IA, el análisis y el chat fallan de forma controlada y no guardan movimientos propuestos.
- Las cinco pantallas cargan en escritorio cuando la API es alcanzable.
- Delfos acepta el gasto consolidado que MercApp enviaría.

## Qué no quedó certificado

- Diálogo real con un modelo.
- Dictado.
- OCR de capturas.
- Restore completo y respaldos viejos.
- Sync visual de MercApp, apagado y no modificado.
- Onboarding en navegador desde un libro vacío.
- Uso sin internet.

## Condición para pasar a GO

1. Cerrar BUG-01, BUG-02, BUG-05, BUG-06 y BUG-07, y repetir los escenarios fallidos.
2. Repetir la suite unitaria hasta 146/146.
3. Ejecutar IA-01 a IA-40 con un modelo autorizado y comparar cifras.
4. Definir que el cliente móvil no hablará con la API anónima actual. Si va a hablar con un servidor, BUG-03 tiene que estar resuelto antes del primer cliente remoto.

Hasta entonces, la línea base sirve para no perder las reglas que sí pasaron: confirmación previa, saldo por moneda, metas por cuentas enlazadas, distribución determinista y cálculo de portafolio.
