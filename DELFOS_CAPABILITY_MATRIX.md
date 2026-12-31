# Delfos — matriz de capacidades

Complemento de `DELFOS_PRODUCT_KNOWLEDGE.md`. Cada fila dice qué puede hacer hoy la persona, en qué estado está y qué evidencia lo sostiene.

**Fecha:** 31 de diciembre de 2026 (America/Bogota).  
**Código:** `main` en `e4c77d5`.  
**Verificación de esta lectura:** API y pantallas con el fixture ficticio de QA; `python3 -m unittest discover -s tests` → 146 pruebas, 1 fallo (`test_allocation_fixed_expense_lowers_savings`).

Estados:

- **Verificada:** vista en ejecución o cubierta por prueba que pasó en esta lectura.
- **Implementada, no verificada aquí:** el código y la pantalla existen; el flujo completo no se ejecutó, casi siempre porque faltaba el motor de IA.
- **Parcial:** una parte existe y otra no.
- **Desactivada:** código presente, interruptor apagado.
- **Planificada:** documentada como futuro, sin función usable.
- **No existe:** no hay que tratarla como capacidad del producto.

---

## Núcleo de finanzas

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Ver balance por moneda | Ver saldos COP y USD por separado, sin conversión | Verificada | Pantalla: `$8.500.000 COP` y `$0 USD` con el fixture |
| Ver gastos e ingresos del mes | Ver el total del mes en curso | Verificada | Gastos `$1.000.000`; ingreso del fixture 5.000.000 |
| Ver total de inversiones en Inicio | Ver la suma de montos del libro, no el valor de mercado | Verificada | Pantalla `$2,275 USD` = 1000+1000+260+15 |
| Contar movimientos | Ver cuántos registros hay | Verificada | 27 en el fixture |
| Crear, editar y borrar cuenta | Nombre, tipo, moneda, saldo inicial, emoji, rol y meta | Verificada en pantalla y API; el alta no se rehízo clic a clic | Panel de cuentas; borrar desvincula movimientos |
| Roles de cuenta | Marcar operativa, de meta o general | Verificada | Fixture: Nómina operativa, Fondo emergencia de meta |
| Crear gasto | Monto obligatorio, cuenta, categoría, descripción, medio, fecha | Verificada | Sin monto: HTTP 400 “Monto obligatorio”. Modal visto en captura |
| Crear ingreso | Igual, y puede abrir la distribución | Verificada | Flujo de ingreso en código; propuesta ejercitada por API |
| Ajuste de saldo | Gasto resta, ingreso suma, compra resta, solo si la moneda coincide | Verificada | Regla en el almacén; pruebas de API de la suite |
| Notas | Guardar texto libre; también como salida si la IA no clasifica | Implementada, no verificada aquí | Control “Guardar nota” en Inicio; fixture sin notas |
| Listar y filtrar movimientos | Buscar, filtrar por tipo y fechas, paginar de a 25 | Verificada | `GET /api/movements` devolvió total 22 gastos en la primera consulta de gastos |
| Editar o borrar un movimiento | Corregir y recalcular saldo | Implementada | Acciones en la lista; no se borró nada en la sesión de capturas |
| Transferencia entre cuentas propias | Mover saldo sin crear gasto ni ingreso | Parcial | Se crea al confirmar distribución. No hay formulario manual |
| Categorías | Usar las de fábrica; crear, editar y borrar | Verificada | Pantalla de configuración |
| Presupuesto por categoría | Poner un tope mensual a “Comida”, etc. | No existe | No hay módulo de presupuesto en Delfos |
| Gráficos de gasto por categoría y evolución | Ver en qué se fue el dinero y cómo evolucionó | Parcial | La API devolvió Mercado 800.000 y Transporte 200.000. La pantalla actual no los dibuja |
| Gráficos de saldos por cuenta | Ver saldos en un gráfico del inicio | Parcial | El cálculo existe en la API. La pantalla actual no lo muestra |

---

## Captura

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Registro rápido por texto | Escribir varios movimientos y pedir análisis | Implementada, no verificada aquí | Caja y botón visibles. Sin Ollama no se obtuvo vista previa |
| Confirmar vista previa de IA | Corregir, quitar filas y guardar | Implementada, no verificada aquí | Pantalla de vista previa en código. No se llegó a ella sin modelo |
| Guardar como nota si la IA falla | Conservar el texto sin clasificar | Implementada, no verificada aquí | Flujo de respaldo en código |
| Dictado | Hablar, soltar y pasar el texto al análisis | Implementada, no verificada aquí | Botón visible. Micrófono no probado |
| Dictado local Whisper | Transcribir sin nube en escritorio | Implementada, no verificada aquí | Configuración avisó que faltaba preparar Whisper |
| Importar CSV de gastos, ingresos, notas o cuentas | Revisar antes de guardar | Implementada | Acción “Importar” en Inicio. No se subió archivo en esta sesión |
| Rechazar monto vacío | No guardar un movimiento sin monto | Verificada | HTTP 400 |

---

## Inversiones

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Ver el libro | Ver compras, ventas, depósitos, retiros y dividendos en 10 columnas | Verificada | 4 filas del fixture |
| Agregar, editar o borrar una fila | Mantener el libro a mano | Implementada | Acción “nueva fila” en la pantalla |
| Filtrar por activo desde el gráfico | Tocar un activo y ver solo esas filas | Implementada | Código de la pantalla de inversiones |
| Exportar CSV y XLSX | Llevarse el libro | Implementada | Acciones de exportación en código |
| Descargar plantilla CSV | Empezar un archivo con las columnas correctas | Implementada | Ruta de plantilla en la API |
| Importar CSV del libro | Vista previa y confirmación | Implementada | Modal de importación |
| OCR de captura | Subir imagen, revisar filas, confirmar | Implementada, no verificada aquí | Selector de archivo, máximo 5 MB. Sin modelo de visión en esta sesión |
| Ver portafolio | Valor, realizado, no realizado, dividendos, efectivo | Verificada | Valor `$3,242.39`, realizado `+$60`, dividendos `+$15` |
| Ver posiciones | Cantidad, costo, precio, valor y confianza | Verificada | AAPL 8 uds, MSFT 5 uds, confianza “Confiable” |
| Aviso de efectivo negativo | Entender que el libro no cuadra | Verificada | Efectivo `−$1,725.00` y aviso en pantalla |
| Cotización sin keys | Usar Yahoo Finance si no hay Twelve Data ni Alpha Vantage | Verificada | Portafolio cargó con yfinance |
| Cotización con keys propias | Preferir Twelve Data o Alpha Vantage | Implementada, no verificada aquí | Campos en configuración; no se cargaron keys |
| Comparar con total del broker | Guardar un total de referencia en USD | Implementada, no verificada aquí | Campo opcional en configuración |
| Gráficos de inversión | Asignación, P&L, depósitos y retiros | Implementada | Componente en la pantalla; queda debajo del primer pantallazo de la captura |

---

## Perfil, metas y salario

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Onboarding en 3 pasos | Cargar contexto, metas, riesgo y horizonte | Implementada | Asistente en código. El fixture ya tenía el perfil completo, así que la captura muestra el resumen, no el paso 1 |
| Editar perfil | Cambiar ingresos, fijos, porcentajes, pago, riesgo | Verificada | Pantalla de perfil con los datos del fixture |
| Desglosar gastos fijos | Guardar Arriendo y Servicios además del total | Verificada | Fixture: 1.200.000 + 300.000 |
| Frecuencia de pago | Mensual, quincenal o semanal | Verificada | Perfil del fixture en mensual; la regla de las otras frecuencias está en código |
| Crear y borrar metas | Emergencia, ahorro, inversión, deuda u otra | Verificada | Meta “Fondo de emergencia” visible, avance 3.000.000 |
| Avance de meta por saldos | Ver progreso solo con cuentas enlazadas | Verificada | API de contexto: Fondo de emergencia 3.000.000 |
| KPI de ahorro | Ver % real solo si hay ingreso del mes | Verificada | 80% frente a meta 20% |
| KPI de emergencia | Ver meses cubiertos | Verificada | 2 meses frente a meta 6 |
| Aviso de día de pago | Que le pregunten si ya cobró | Implementada | No salió en la captura porque el salario del mes ya estaba registrado |
| Proponer distribución | Ver fijos, emergencia, inversión y colchón | Verificada | 1.500.000 / 1.000.000 / 500.000 / 500.000 |
| Distribución de ingreso parcial | Escalar fijos al tamaño del ingreso | Verificada | 600.000 → fijos 180.000, sin aviso de faltante |
| Confirmar, editar o rechazar líneas | Decidir qué se mueve | Implementada | Pantalla de propuesta. La confirmación tiene pruebas; una prueba de su efecto en el ahorro falló en esta fecha |
| Dejar el colchón quieto | No transferir el colchón salvo que lo pida | Verificada | La propuesta dijo que 500.000 quedan en Nómina |
| Reservar inversión sin cuenta broker en COP | Ver la línea aunque no haya a dónde transferir | Verificada | “Sin cuenta broker: puedes reservar sin mover” |

---

## Copiloto

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Abrir el chat | Ver sugerencias y escribir | Verificada | Captura del chat vacío |
| Varios hilos | Crear otra conversación y volver a una anterior | Implementada | Botón “Nuevo” y menú de conversaciones |
| Memoria compartida | Ver, desactivar o borrar hechos | Implementada | Menú de memoria en código |
| Resumir un hilo largo | Usar `/sumarize` o el resumen automático | Implementada, no verificada aquí | Código del asistente |
| Buscar en el historial | Preguntar por Uber, un ticker o una cuenta | Implementada, no verificada aquí | Búsqueda local en código; sin modelo no se disparó desde el chat |
| Consultar saldo, meta o portafolio | Recibir el número calculado, no uno inventado | Implementada, no verificada aquí | Consultas de cuentas, metas y portafolio en código |
| Proponer movimientos desde el chat | Revisar y confirmar | Implementada, no verificada aquí | Tarjetas de confirmación en la pantalla |
| Proponer una cuenta nueva | Confirmar el alta | Implementada, no verificada aquí | Sugerencia “Crea una cuenta Nequi en COP” |
| Proponer un cambio de perfil | Confirmar antes de guardar | Implementada, no verificada aquí | Tarjeta de perfil en la pantalla |
| Rechazar temas ajenos | Que el asistente vuelva a finanzas | Implementada, no verificada aquí | Regla del prompt; no se envió un mensaje fuera de tema |
| Seguir sin IA | Usar el libro aunque el chat no responda | Verificada | Las pantallas de finanzas cargaron con Ollama caído |

---

## Configuración, datos y distribución

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Elegir motor de IA | Local, Gemini o compatible | Verificada en pantalla | Nube apagada, modelo local `llama 3.2` |
| Guardar key sin mostrarla entera | Pegar key y ver solo el final | Implementada | La API pública devolvió `has_api_key: false` en esta sesión |
| Probar conexión | Saber si el motor responde | Verificada | Salud de IA respondió no disponible |
| Configurar cotizaciones | Keys opcionales y prueba | Verificada en pantalla | Campos visibles, vacíos |
| Exportar respaldo | Descargar JSON sin API keys | Implementada; la exclusión de keys tiene prueba que pasó | Acción en configuración |
| Restaurar respaldo | Reemplazar datos escribiendo `RESTAURAR` | Implementada | No se ejecutó en esta sesión |
| Restablecer | Borrar el libro escribiendo `RESTABLECER` | Implementada | No se ejecutó. No borra las API keys |
| Usar sin cuenta | Abrir la app sin login | Verificada | Perfil: “Sin cuenta ni login” |
| App Windows | Abrir Delfos como ejecutable local | Implementada en el repo | No se reinstaló aquí |
| Electron Linux/Mac | Usar el shell de escritorio | Implementada como prueba de concepto | No se ejecutó aquí |
| Docker | Levantar la app en el puerto 8080 | Implementada en el repo | Esta sesión usó API + frontend de desarrollo |

---

## MercApp y pendientes

| Capacidad | Qué puede hacer la persona | Estado | Evidencia |
|-----------|----------------------------|--------|-----------|
| Usar MercApp sola | Armar y cerrar una compra de mercado | Implementada en `demeter/` | Producto hermano, no es pantalla de Delfos |
| Enviar un mercado cerrado a Delfos | Crear un gasto “Mercado” con el total | Desactivada | `delfosSync: false` |
| Ver en Delfos el detalle de productos | Abrir ítems, unidades y precios de la compra | No existe | El envío previsto manda un solo gasto |
| Alertas por reglas | Recibir aviso de gasto, liquidez o concentración | Planificada | El contexto devuelve alertas vacías |
| Reporte anual | Armar un resumen del año | Planificada | Sin pantalla ni cálculo |
| Login y varios dispositivos | Entrar con cuenta y ver el mismo libro | No existe | Un JSON por instalación |

---

## Lectura corta

Lo verificado en esta lectura es el libro, los saldos del fixture, los KPIs, la lista de movimientos, el portafolio con cotización, el perfil, la propuesta de salario y las pantallas. Lo implementado pero no ejercitado es todo lo que necesita un modelo: análisis, dictado, OCR y respuestas del chat. Lo parcial es la estadística de gasto en la pantalla actual, y las transferencias, que existen solo dentro de la distribución. Lo apagado es el puente con MercApp. Lo planificado son alertas y reporte anual.
