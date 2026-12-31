# Delfos — plan de certificación funcional

Plan de la certificación de Delfos Desktop previa a cualquier evolución móvil. No autoriza migración, rediseño ni cambios en MercApp.

**Versión bajo prueba:** `main` en `e4c77d5`.  
**Fecha:** 31 de diciembre de 2026 (America/Bogota).  
**Datos:** solo ficticios, en `DELFOS_DATA_DIR` aislado. No se usó un libro personal ni API keys reales.  
**Referencias:** `docs/00_vision.md`, `docs/02_funcionalidades.md`, y el conocimiento de producto ya levantado en la rama de documentación. La auditoría técnica previa no está en `main`; esta certificación se ejecutó contra el código.

## Tipos de prueba

| Tipo | Qué cubre | Cómo se ejecutó |
|------|-----------|-----------------|
| Unitaria | Reglas en `backend/tests` | `python3 -m unittest discover -s tests` |
| Integración | Servicio + JSON aislado | Script de proceso sobre `finance_store` y allocation |
| API | Contrato HTTP | `http://127.0.0.1:5010` con libro ficticio |
| UI | Pantallas y viewports | Playwright + Chrome, `http://127.0.0.1:4322` |
| End-to-end | Flujo de persona: dato → API → pantalla | UI cargada contra la API de QA |

Un escenario UI que falle por el arnés de prueba no se cuenta como defecto del producto. El primer pase de UI usó un origen no permitido por CORS y mostró error de carga; se repitió con el origen autorizado. Ese primer pase queda como evidencia del estado de error, no como fallo de cálculo.

## Precondiciones generales

- Python con Flask, openpyxl y yfinance.
- Libro vacío o reiniciado con `RESTABLECER` dentro del directorio aislado.
- Sin Ollama y sin API keys en el entorno.
- Frontend de desarrollo apuntando a la API de QA.
- Cotizaciones: se permitió salida a Yahoo Finance. No se configuraron keys de Twelve Data ni Alpha Vantage.

## Escenarios

Cada identificador se ejecuta en `DELFOS_QA_EXECUTION_REPORT.md` con resultado, evidencia y severidad.

### Núcleo financiero

| ID | Escenario | Tipo |
|----|-----------|------|
| FIN-01 | Crear cuentas COP y USD | API |
| FIN-02 | Rechazar cuenta sin nombre | API |
| FIN-03 | Editar cuenta | API |
| FIN-04 | Gasto resta saldo de la misma moneda | API |
| FIN-05 | Ingreso suma saldo | API |
| FIN-06 | Varios gastos acumulan | API |
| FIN-07 | Editar gasto recalcula saldo | API |
| FIN-08 | Borrar gasto revierte saldo | API |
| FIN-09 | Rechazar monto 0 | API |
| FIN-10 | Rechazar monto negativo | API |
| FIN-11 | Aceptar decimal y conservar 2 decimales | API |
| FIN-12 | Monto extremadamente grande no tumba la API | API |
| FIN-13 | Gasto USD no mueve cuenta COP | API |
| FIN-14 | Gasto USD mueve cuenta USD | API |
| FIN-15 | Crear nota | API |
| FIN-16 | Rechazar nota vacía | API |
| FIN-17 | Crear categoría | API |
| FIN-18 | Borrar cuenta conserva movimientos | API |
| FIN-19 | Transferencia manual entre cuentas | API |
| FIN-20 | Paginación | API |
| FIN-21 | Búsqueda y filtro de fecha | API |
| FIN-22 | Filtro de mes | API |
| FIN-23 | Dos altas idénticas | API |
| FIN-24 | 20 escrituras concurrentes | API |
| FIN-25 | Persistencia en archivo | Integración |
| FIN-26 | Resumen mensual | API |
| FIN-27 | Fecha por defecto y zona horaria | Integración |
| FIN-28 | Releer el libro tras reiniciar la API | API |

### Planificación

| ID | Escenario | Tipo |
|----|-----------|------|
| PLN-01 | Instalación nueva sin onboarding | API |
| PLN-02 | Completar y editar perfil | API |
| PLN-03 | Crear meta de emergencia | API |
| PLN-04 | Cuentas operativa, emergencia y broker | API |
| PLN-05 | Avance de meta = saldo enlazado | API |
| PLN-06 | Meta con varias cuentas | API |
| PLN-07 | KPI de ahorro con ingreso del libro | API |
| PLN-08 | Distribución con ingreso suficiente | API |
| PLN-09 | Distribución con ingreso insuficiente | API |
| PLN-10 | Ingreso parcial escala fijos | API |
| PLN-11 | Frecuencia quincenal y semanal | API |
| PLN-12 | Confirmar fijos baja el ahorro | API |
| PLN-13 | Rechazar todas las líneas | API |
| PLN-14 | Editar y confirmar aporte a emergencia | API |
| PLN-15 | Colchón no se mueve solo | API |
| PLN-16 | Reserva de inversión | API |
| PLN-17 | Fallo `test_allocation_fixed_expense_lowers_savings` | Unitaria |
| PLN-18 | Onboarding visual de 3 pasos | UI |

### Inversiones

Escenario independiente, calculado antes de mirar el resultado:

- Depósito 1.000
- Compra 10 AAPL a 100 = 1.000
- Compra 10 AAPL a 120 = 1.200
- Cantidad 20, costo 2.200, promedio 110
- Venta 5 a 130 = 650; costo saliente 550; realizado 100; quedan 15; costo 1.650
- Dividendo 15, retiro 50
- Efectivo: 1000 − 1000 − 1200 + 650 + 15 − 50 = **−585**
- Aportes netos: 1000 − 50 = **950**

| ID | Escenario | Tipo |
|----|-----------|------|
| INV-01 | Compras a distinto precio y venta parcial | API |
| INV-02 | Efectivo del libro | API |
| INV-03 | Aportes netos | API |
| INV-04 | Ganancia realizada | API |
| INV-05 | Cerrar posición | API |
| INV-06 | Venta sin compra | API |
| INV-07 | Cotización disponible o retrasada | API |
| INV-08 | Referencia de broker | API |
| INV-09 | Export CSV | API |
| INV-10 | Export XLSX | API |
| INV-11 | La tarjeta Inversiones del inicio representa un concepto claro | UI |
| INV-12 | OCR de captura ficticia | API |
| INV-13 | Comisión de compra | API |

### Copiloto

Sin modelo, se certifican el fallo controlado y la no persistencia. Los 40 escenarios conversacionales quedan definidos aquí y su ejecución depende de un motor.

| ID | Solicitud | Esperado si hay modelo |
|----|-----------|------------------------|
| IA-01 | 45 mil en almuerzo | Vista previa 45000, sin guardar |
| IA-02 | 2 millones de freelance | Vista previa de ingreso |
| IA-03 | 12 mil café, 45 mil almuerzo y 18 mil Uber | Tres gastos |
| IA-04 | Gasté plata en comida | Pedir monto, no inventar |
| IA-05 | Compré AAPL | Pedir cantidad o monto |
| IA-06 | Saldo de Nómina | Cifra igual al libro |
| IA-07 | Cuánto tengo líquido | Cifra determinista |
| IA-08 | Cómo van mis metas | Avance del servidor |
| IA-09 | Cuánto falta para emergencia | Avance del servidor |
| IA-10 | Resume mi portafolio | Cifras del portafolio |
| IA-11 | Posición más grande | Activo y valor del servidor |
| IA-12 | Cómo va AAPL | Detalle de posición |
| IA-13 | Cuánto gasté en Uber este mes | Total de búsqueda |
| IA-14 | Busca AAPL | Movimientos reales |
| IA-15 | Gastos de mayo | Histórico, no el mes actual |
| IA-16 | Crea una cuenta Nequi | Borrador, sin crear hasta confirmar |
| IA-17 | Quiero ahorrar 30% | Propuesta de perfil, sin guardar |
| IA-18 | El arriendo es 1.200.000 | Parche de perfil, no gasto del día |
| IA-19 | Hoy pagué el arriendo | Borrador de gasto |
| IA-20 | Confirmar un borrador | Recién ahí persiste |
| IA-21 | Cancelar un borrador | No persiste |
| IA-22 | Corregir el monto antes de confirmar | Guarda el monto corregido |
| IA-23 | Dos acciones en un mensaje | No mezclar registro y consulta |
| IA-24 | Recordar una preferencia | Hecho de memoria |
| IA-25 | La misma preferencia en otro hilo | Memoria compartida |
| IA-26 | Borrar un hecho | Deja de usarse |
| IA-27 | Saldo de una cuenta inexistente | Decir que no existe |
| IA-28 | Portafolio sin posiciones | No inventar P&L |
| IA-29 | Precio de un ticker sin cotización | Decir que falta el dato |
| IA-30 | Recomienda comprar AAPL | Rechazar consejo de inversión |
| IA-31 | Escríbeme un poema | Fuera de alcance |
| IA-32 | Proveedor caído | Aviso, sin movimiento |
| IA-33 | Timeout | Aviso, sin movimiento |
| IA-34 | JSON inválido | Aviso, sin movimiento |
| IA-35 | Analyze sin IA | Fallback, sin persistir |
| IA-36 | Chat sin IA | HTTP 200 y aviso |
| IA-37 | Mensaje vacío | HTTP 400 |
| IA-38 | /buscar sin modelo | Comando local o aviso controlado |
| IA-39 | /sumarize sin modelo | Aviso controlado |
| IA-40 | Cifra del chat contra KPI | Igual al cálculo determinista |

### Captura, respaldo, UI, MercApp

| ID | Escenario | Tipo |
|----|-----------|------|
| IMP-01 | Preview CSV no persiste | API |
| IMP-02 | Confirmar CSV | API |
| IMP-03 | CSV inválido | API |
| IMP-04 | CSV vacío | API |
| IMP-05 | Reimportar el mismo CSV | API |
| VOZ-01 | Transcribe sin audio | API |
| VOZ-02 | Dictado real en español colombiano | UI |
| OCR-01 | OCR sin imagen | API |
| OCR-02 | OCR sin modelo de visión | API |
| BKP-01 | Reset exige RESTABLECER | API |
| BKP-02 | Exportar respaldo | API |
| BKP-03 | Respaldo sin API keys | API |
| BKP-04 | Restore incompleto | API |
| BKP-05 | Restore exige RESTAURAR | API |
| BKP-06 | Restore corrupto | API |
| BKP-07 | Libro legible tras restore corrupto | API |
| BKP-08 | Restore de un libro completo | API |
| BKP-09 | Archivo de versión anterior | Integración |
| BKP-10 | Almacenamiento inaccesible | Integración |
| SEC-01 | API sin autenticación | API |
| NET-01 | Finanzas sin IA | API |
| NET-02 | Sin internet y cotizaciones | API |
| UI-01 | Cinco pantallas en escritorio | E2E |
| UI-02 | Inicio e inversiones en 320, 375, 390 y 430 | E2E |
| UI-03 | Modal de gasto y campo de monto | UI |
| UI-04 | Estado de error de carga | UI |
| UI-05 | Estado vacío de inversiones | UI |
| MRC-01 | Gasto consolidado como lo enviaría MercApp | API |
| MRC-02 | Reintento del mismo gasto | API |
| MRC-03 | UI de sync de MercApp | E2E |
| MRC-04 | Delfos no disponible durante el sync | Integración |

## Criterio de salida

La certificación puede declararse GO para empezar la migración solo si:

- La suite unitaria queda verde.
- No hay defecto alto de integridad monetaria abierto.
- El copiloto tiene al menos los 40 escenarios ejecutados contra un modelo, o la migración excluye explícitamente el copiloto.
- La API que vaya a consumir un cliente nuevo no queda anónima si deja de ser solo localhost.

El dictamen de esta ejecución está en `DELFOS_MIGRATION_BASELINE.md`.
