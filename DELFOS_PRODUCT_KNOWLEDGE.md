# Delfos — transferencia de conocimiento de producto

Este documento explica qué es Delfos, qué puede hacer hoy una persona con la aplicación y cuál es su madurez real. Está escrito para alguien que no ha visto el repositorio.

No es una auditoría de migración. No propone cambiar la arquitectura. Describe el producto construido.

**Fecha de la lectura:** 31 de diciembre de 2026 (America/Bogota).  
**Código leído:** rama `main` en `e4c77d5`.  
**Cómo se verificó:** lectura de código y documentación; ejecución de la API y de la interfaz con datos ficticios; suite `python3 -m unittest discover -s tests` (146 pruebas, 1 fallo). Las capturas están en `docs/delfos-screenshots/`.

La matriz corta de cada capacidad está en `DELFOS_CAPABILITY_MATRIX.md`.

---

## 1. Identidad del producto

### 1.1 Qué es

Delfos es un copiloto personal de finanzas. Sirve para registrar gastos, ingresos, inversiones y notas; ver saldos y el mes en curso; y usar IA como acelerador, nunca como quien guarda solo.

El nombre evoca el oráculo de Delfos: la aplicación observa y propone. La persona confirma.

No es un banco, no mueve dinero real, no se conecta a cuentas bancarias y no es asesoría financiera ni fiscal. Eso está escrito en `README.md` y en `docs/00_vision.md`.

### 1.2 Visión original

La visión, en `docs/00_vision.md`, es reemplazar la hoja de cálculo manual por un flujo digital rápido, privado y propio:

- Un tablero único de cuentas, gastos, ingresos, inversiones, notas y categorías.
- Captura sin fricción: formulario, voz, texto libre, CSV y foto de broker.
- IA que convierte “45 mil en almuerzo y 18 mil en taxi” en movimientos que la persona revisa.
- Un libro de inversiones de 10 columnas, alineado con una hoja tipo `Inversiones 2025.xlsx`, más portafolio con cotización.
- IA intercambiable: local (Ollama) o nube (Gemini, OpenRouter, Groq) con la API key de la persona.
- Datos en archivos JSON del usuario. Sin cuenta. Sin base de datos en la nube.
- Un ejecutable de escritorio que no exige Docker ni Node.

La frase de producto del README es: “Tus finanzas, tus datos, tu copiloto.”

### 1.3 Problemas que resuelve

Según la visión, y según lo que el código realmente hace:

1. Anotar cada gasto a mano (fecha, cuenta, categoría, monto) desincentiva el registro. Delfos ofrece texto, voz y formulario.
2. Juntar gastos, ingresos e inversiones en una vista exige fórmulas. Delfos calcula resumen del mes, saldos y movimientos.
3. Pasar operaciones de un broker a una tabla es trabajo repetitivo. Delfos tiene libro, importación CSV y lectura de capturas.
4. Sacar estadísticas a mano es lento. El backend calcula gasto por categoría y evolución del gasto. **La interfaz Astro actual no dibuja esos gráficos** (ver sección 6). Los gráficos que sí se ven hoy son los de inversiones.
5. Las apps de finanzas en la nube piden ceder los datos. Delfos guarda el libro en el equipo.

### 1.4 Propuesta de valor

Para la persona que lleva sus finanzas:

- Registrar en segundos, a mano o dictando.
- Ver cuánto gastó, en qué, y con qué saldo quedó cada cuenta.
- Recibir una propuesta cuando llega el salario, y confirmarla antes de mover saldos.
- Preguntarle al asistente por metas, saldos, historial y portafolio, con números calculados por el sistema.

Para quien invierte:

- Llevar compras, ventas, depósitos, retiros y dividendos.
- Ver posición, costo, valor de mercado y ganancia o pérdida.
- Exportar o importar el libro, y leer una captura si hay un modelo de visión.

Para quien cuida la privacidad:

- El libro vive en JSON local.
- La IA es opcional. El registro manual funciona sin modelo.
- Si usa nube, usa su propia API key. La key no se muestra completa en la interfaz.

### 1.5 Evolución

El changelog (`CHANGELOG.md`) cuenta esta secuencia. Las fechas del changelog son de julio de 2026; el código actual en `main` ya incluye el asistente.

| Versión | Qué se consolidó |
|---------|------------------|
| Anterior a 1.0 | Interfaz legacy en `legacy/` (HTML, JS, gráficos de gasto). Esa UI ya no es la aplicación actual. |
| 1.0.0 (2026-07-25) | Primera versión pública: núcleo, captura, inversiones, IA, Astro/Svelte. |
| 1.1.0 | Empaquetado Windows con Electron y backend embebido. |
| 1.1.1 | Isotipo, micrófono en Electron, respaldo y restauración. |
| 1.2.0 | Frecuencia de pago, recordatorio de cobro, distribución proporcional, gastos fijos desglosados, colchón, lista paginada de movimientos, fixture de QA. |
| 1.3.0 | El chat consulta metas y cuentas con números del backend. La isla muestra KPIs. |
| 1.3.1 | Whisper en el instalador de Windows. Dictado local en el build de escritorio. |

Después de Delfos, el mismo repositorio incorporó **MercApp** (`demeter/`): una app hermana de lista de mercado, en Expo. No es una pantalla de Delfos. Su sincronización hacia Delfos existe en código y está apagada.

Hay deriva de versión visible: el README anuncia `v1.1.0`; el frontend y el escritorio dicen `1.3.1`; el backend declara `1.1.0`. El producto usable es el de las pantallas actuales, no el número del README.

### 1.6 Principios de privacidad, autonomía y funcionamiento local

Estos principios están en la visión y se cumplen en el código actual, con límites:

| Principio | Cómo se cumple hoy | Límite real |
|-----------|--------------------|-------------|
| Local-first | El libro es `delfos_data.json`. En el `.exe`, vive en `%LOCALAPPDATA%\Delfos\data`. En Electron, en la carpeta de datos de la app. | No hay sincronización entre equipos. |
| Sin cuenta | No hay login, usuario ni contraseña. El perfil es financiero, no una identidad. La pantalla de perfil lo dice: “Sin cuenta ni login.” | Quien abre la app en ese equipo ve todos los datos. |
| IA opcional | Si el modelo no responde, el registro manual, el CSV y los saldos siguen. El análisis puede ofrecer guardar el texto como nota. | Chat, OCR y análisis de texto sí necesitan un modelo. En la sesión de capturas, Ollama no estaba disponible. |
| La IA no guarda sola | Análisis, OCR, chat, alta de cuenta propuesta y cambio de perfil esperan confirmación. | El turno de conversación sí se guarda en el historial del chat. Eso no mueve saldos. |
| Secreto solo en el servidor local | La interfaz recibe la key enmascarada (`****` y los últimos 4 caracteres). El respaldo no incluye API keys. | Las keys se guardan en JSON local sin cifrado. |
| Autonomía de motor | La persona elige Ollama, Gemini o un proveedor compatible. Si apaga “Usar nube”, el motor efectivo vuelve a local. | En la práctica, Ollama tiene que estar instalado y encendido en ese equipo. |
| No es asesoría | Los prompts prohíben recomendar comprar o vender, y el chat no debe dar asesoría fiscal definitiva. | El chat sí conversa sobre hábitos, metas y preparación tributaria básica, con ese descargo. |

MercApp repite el mismo espíritu local-first, con su propio archivo y su propia key en el almacén seguro del teléfono. Son dos productos, no una sola cuenta.

---

## 2. Cómo está armado, en lenguaje de producto

Una persona usa cinco pantallas web:

| Ruta | Nombre en la app | Para qué entra |
|------|------------------|----------------|
| `/` | Inicio | Ver el mes, capturar, revisar movimientos y cuentas |
| `/inversiones` | Inversiones | Libro, portafolio, OCR, importar y exportar |
| `/perfil` | Perfil financiero | Contexto, colchón, metas. “Sin cuenta ni login.” |
| `/asistente` | Delfos / Conversación | Hablar con el copiloto |
| `/configuracion` | Configuración | Categorías, motor de IA, cotizaciones, respaldo, borrado |

La interfaz habla con una API local. En desarrollo, la pantalla corre en el puerto 4321 y la API en el 5000. En el ejecutable, un solo proceso sirve ambas y abre el navegador.

Los datos de finanzas viven en un JSON. La configuración de IA y las keys de cotización viven en otros dos JSON, fuera de git.

No hay modo sin conexión de la interfaz: si la API no responde, el inicio muestra “No se pudieron cargar los datos” y un botón Reintentar.

### 2.1 Cómo correrlo para verlo

Requisitos del README: Python 3.10+, Node, y Ollama solo si se quiere IA local.

```text
Backend:  cd backend && python3 app.py     # API en http://127.0.0.1:5000
Frontend: cd frontend && npm run dev       # UI en http://127.0.0.1:4321
```

Otras formas ya construidas: Docker en el puerto 8080; `Delfos.exe` en Windows; Electron como prueba de concepto en Linux y Mac.

Para mirar un libro de ejemplo sin tocar datos reales, el repo trae `backend/scripts/seed_qa_fixture.py`. Ese fixture es el que se usó para las capturas de este informe: ingreso de 5.000.000, gastos del mes de 1.000.000, fondo de emergencia de 3.000.000 y un libro corto de AAPL y MSFT.

---

## 3. Inventario de capacidades

En cada módulo: qué puede hacer la persona, qué regla aplica y qué no existe.

### 3.1 Dashboard y estadísticas

**Qué ve al abrir Inicio** (captura `01-dashboard-desktop.png`):

- Una isla superior con ahorro del mes, meses de emergencia, P&L del portafolio y el activo más fuerte, cuando hay datos.
- Balance por moneda, gastos del mes, total de inversiones, número de movimientos y última nota.
- Un bloque “Tu copiloto / Perfil y metas” con ahorro, colchón, emergencia y metas activas.
- Cuentas, registro rápido, dictado, alta manual, lista de movimientos.

Con el fixture de QA, la sesión en vivo mostró:

- Balance COP `$8.500.000` (Nómina 5.500.000 + Fondo emergencia 3.000.000) y USD `$0`.
- Gastos del mes `$1.000.000`.
- Ahorro `80%`, meta `20%`, diferencia `+60`.
- Emergencia `2` meses, meta `6`.
- 27 movimientos (22 gastos + 1 ingreso + 4 inversiones).

**Reglas de los indicadores**

- Ahorro del mes = (ingresos del mes − gastos del mes) / ingresos del mes. Solo cuenta si hay ingreso registrado en el libro ese mes. El ingreso del perfil no inventa el porcentaje. Si no hay ingreso, la tarjeta dice “Registra el ingreso del mes”.
- Emergencia = saldo de las cuentas enlazadas a una meta `emergency_fund`, dividido por los gastos fijos del perfil (si no hay fijos, por el gasto del mes o el ingreso). Si ninguna cuenta está enlazada, el saldo de emergencia es 0 aunque haya ahorros.
- El mes de los KPIs usa hora de Bogotá (UTC−5 fijo).
- La tarjeta “Inversiones” del inicio **suma los montos del libro**, no el valor de mercado. En el fixture: compras 1.000 + 1.000, venta 260 y dividendo 15 = **2.275 USD**. El portafolio, en otra pantalla, valoró el mercado en **3.242,39 USD**. Son dos números distintos y ambos son reales.

**Gráficos de gasto**

El backend calcula, y lo devolvió en esta sesión:

- Gasto del mes por categoría: Mercado 800.000, Transporte 200.000.
- Evolución del gasto y saldos por cuenta.

La interfaz legacy los dibujaba (`legacy/static/js/charts.js`). La interfaz actual **no los muestra**. En Inicio no hay un panel de “gasto por categoría” ni de “evolución”. `docs/02_funcionalidades.md` todavía los da por hechos. Para el producto real, hoy no están en pantalla.

Los gráficos que la persona sí puede usar están en Inversiones: asignación por activo, asignación por tipo, P&L por activo, depósitos y retiros.

### 3.2 Cuentas

La persona puede crear una cuenta desde el panel de Inicio con:

- Nombre, tipo, moneda (COP o USD), saldo inicial, emoji.
- Rol: General, Operativa o De meta.
- Enlace opcional a una meta.

Tipos: efectivo, banco, tarjeta crédito, tarjeta débito, billetera, broker, cripto, ahorros, otro.

Qué puede hacer después:

- Ver el saldo actual, que se mueve solo cuando registra un gasto, un ingreso o una compra en esa cuenta y en la misma moneda.
- Editar la cuenta.
- Borrarla. El aviso lo dice: “Los movimientos asociados quedarán sin cuenta.” No se borran los movimientos.

No hay jerarquía de cuentas. Un bolsillo del banco es otra cuenta plana. Varias cuentas pueden apuntar a la misma meta.

El progreso de una meta es la suma de saldos de las cuentas enlazadas a esa meta.

### 3.3 Gastos, ingresos, notas y transferencias

**Gasto.** Monto obligatorio. Si falta, la API responde “Monto obligatorio” (comprobado en esta sesión). Lleva cuenta opcional, moneda (COP por defecto), categoría, descripción, método de pago y fecha. Al guardarlo, si la moneda coincide con la de la cuenta, el saldo baja.

**Ingreso.** Igual, y el saldo sube. El alta de ingreso es un flujo de pasos: datos, luego distribución, luego propuesta. Si el ingreso parece salario, Delfos propone cómo repartirlo. La persona puede marcar si el ingreso es el cheque completo del periodo o un parcial.

**Nota.** Texto libre con fecha, cuenta opcional y etiquetas. Sirve de recordatorio y de salida cuando la IA no entiende el texto. En el fixture no había notas: la tarjeta decía “Sin notas todavía”.

**Transferencia.** Mueve saldo entre dos cuentas propias. No es gasto ni ingreso. **No hay una pantalla para crear una transferencia a mano.** Se crean al confirmar una distribución de salario (por ejemplo, pasar el aporte de emergencia desde la cuenta operativa hacia la cuenta enlazada a esa meta). El colchón, por defecto, no se transfiere: la propuesta dice que se queda en la cuenta operativa, salvo que la persona pida crear una cuenta Colchón.

**Editar y borrar.** Desde la lista o el panel se edita un movimiento y se recalcula el saldo. Borrar pide confirmación en el navegador.

**Monedas.** No hay conversión automática. Un gasto en USD no mueve una cuenta en COP.

### 3.4 Categorías y “presupuestos”

Delfos **no tiene presupuestos por categoría** (un tope mensual de “Comida”, por ejemplo). Esa palabra no aparece en el código de Delfos. MercApp sí tiene presupuesto, pero es el tope de una compra de mercado, no de Delfos.

Lo que Delfos sí tiene, y a veces se confunde con presupuesto:

- Categorías con emoji y tipo: gasto, ingreso, inversión, general, nota.
- Categorías de fábrica: Comida, Transporte, Mercado, Café, Salud, Educación, Entretenimiento, Servicios, Salario, Freelance, Otros, Inversión, General, Nota.
- En Configuración la persona crea, edita y borra categorías.
- En el perfil: gastos fijos mensuales (un total, y un desglose opcional como Arriendo y Servicios), porcentaje de ahorro, de inversión y de colchón, y meses de fondo de emergencia.
- En cada meta: monto objetivo, fecha y aporte mensual opcionales.

La IA puede sugerir una categoría nueva. No se crea hasta que la persona acepta la sugerencia en la vista previa.

### 3.5 Movimientos

La lista de Inicio muestra un adelanto. La lista completa se pide paginada al servidor: 25 por página, con búsqueda, tipo y rango de fechas. El filtro de fechas no se limita a los 12 movimientos del adelanto; eso se corrigió en la versión 1.2.0.

Cada fila es un gasto, ingreso, inversión o nota, con fecha y monto. Desde ahí se edita o se borra.

### 3.6 Inversiones y portafolio

**Libro.** Cada fila tiene tipo de operación, fecha, activo, cantidad, monto USD, monto COP, precio unitario, costo de cierre, ganancia/pérdida USD y total. Operaciones: compra, venta, depósito, retiro, dividendo.

La persona puede:

- Agregar una fila a mano.
- Editarla o borrarla.
- Buscar, ordenar y paginar la tabla.
- Filtrar el libro tocando un activo en los gráficos.

Reglas:

- Moneda por defecto USD.
- En compras y depósitos, la ganancia/pérdida queda vacía.
- Una compra, si tiene cuenta y la moneda coincide, resta del saldo. Una venta, un dividendo o un depósito no usan esa misma resta automática de “compra”.
- Si la moneda del movimiento no coincide con la de la cuenta, el saldo no cambia.

**Portafolio.** No se guarda. Se calcula desde el libro cada vez que se abre Inversiones.

En la sesión con el fixture y cotizaciones reales de Yahoo Finance, la pantalla mostró:

- Valor total del portafolio `$3,242.39`.
- Aportes netos `$0.00`, porque el fixture tiene compras y no tiene depósitos.
- Rentabilidad neta `+$3,242.39`.
- Realizada `+$60.00` (venta de 2 AAPL).
- No realizada `+$3,167.39`.
- Dividendos `+$15.00`.
- Efectivo disponible `−$1,725.00`, con el aviso: el efectivo calculado es negativo; puede faltar un depósito, haber una compra duplicada o un error de importación.
- AAPL: 8 unidades, precio usado 336.53, valor 2.692,24, confianza “Confiable”.
- MSFT: 5 unidades, precio usado 455.03, valor 2.275,15.

Ese efectivo negativo es coherente con el fixture, no un fallo de pantalla. El producto avisa en lugar de ocultarlo.

**Cotizaciones.** Orden: Twelve Data si hay key, luego Alpha Vantage si hay key, luego Yahoo Finance, y si nada responde, el último precio importado. Caché de 15 minutos. Sin keys, la pantalla de configuración dice que Delfos usa yfinance automáticamente. En esta sesión el portafolio cargó con yfinance y marcó los precios como retrasados en el dato interno (`delayed`).

En Configuración se puede guardar un “total de referencia del broker” en USD para comparar. En el fixture no estaba configurado.

### 3.7 Importación, exportación y OCR

**CSV de finanzas.** Desde Inicio, “Importar” abre la carga de gastos, ingresos, notas o cuentas. Primero hay vista previa; nada se guarda hasta confirmar.

**Libro de inversiones.** Se exporta a CSV y a XLSX. Hay una plantilla CSV. La importación CSV también es vista previa y luego confirmación. El parser acepta fechas y números con heurística de español y de pesos.

**OCR.** En Inversiones, la persona sube un pantallazo del broker (PNG, JPG o WEBP, máximo 5 MB). No hay un botón de cámara nativa: es un selector de archivo. Un modelo de visión propone filas. La persona las revisa, corrige y confirma. El sistema intenta no inventar: si la operación es compra, borra una ganancia que el modelo haya puesto; recalcula totales dudosos; marca filas que necesitan revisión.

Si el motor efectivo es local y no hay modelo de visión en Ollama, el OCR responde que hay que instalarlo. Sin IA, el libro manual y el CSV siguen disponibles.

Esta sesión no ejecutó un OCR real, porque no había modelo de visión.

### 3.8 Captura por texto y por voz

**Texto.** En “Registro rápido” la persona escribe, por ejemplo, el placeholder de la captura: “Me gasté 45 mil en comida y compré 100 dólares de VOO.” Pulsa “Analizar con IA”. Ve una vista previa, puede corregir y confirma. También puede “Guardar nota” o “Limpiar”.

Reglas de interpretación: “mil” multiplica por 1000; un texto con varios gastos debe partirse en varios movimientos; la IA no debe dar consejo de inversión.

**Voz.** “Dictar movimiento”: habla y suelta. En el navegador, si existe reconocimiento de voz, se usa ese dictado. En Electron, o si el navegador no trae dictado, se graba audio y se envía a la API (Whisper local o nube). Tras transcribir, el texto pasa al mismo análisis con IA.

En esta sesión no se probó el micrófono ni el análisis, porque Ollama no estaba conectado. Los controles sí están en la pantalla.

### 3.9 Perfil financiero

El perfil no es una cuenta de usuario. Es el contexto que usa el asistente.

Campos que la persona define:

- País fiscal (por defecto CO).
- Ingreso fijo mensual e ingreso variable promedio. Aunque cobre quincenal o semanal, estos montos se guardan como totales del mes.
- Gastos fijos mensuales y desglose.
- Frecuencia de pago: mensual, quincenal o semanal.
- Día de pago del mes (1 a 28) o día de la semana.
- Porcentaje de ahorro, de inversión y de colchón.
- Meses de fondo de emergencia.
- Riesgo: conservador, moderado, agresivo.
- Horizonte: corto (menos de 2 años), medio (2 a 5), largo (más de 5).
- Prioridades en texto libre.

En la captura de perfil del fixture: país CO, ingreso fijo `$5.000.000`, ingreso variable `$0`, gastos fijos `$1.500.000`, frecuencia mensual, día de pago 1, inversión 10%. Riesgo y horizonte aparecían en “—” porque el fixture no los llenó. También se veía “Concentración: MSFT (55.6% del costo)”.

### 3.10 Metas y planificación

Tipos de meta: fondo de emergencia, ahorro, inversión, pagar deuda, otra.

Cada meta tiene título, monto objetivo opcional, estado (activa, pausada, hecha, cancelada) y prioridad.

La persona crea y borra metas en Perfil. El onboarding también permite crear metas en el paso 2.

El avance no se escribe a mano: sale de los saldos de las cuentas enlazadas. En el fixture, la meta “Fondo de emergencia” mostraba 3.000.000 porque la cuenta “Fondo emergencia” está enlazada y tiene ese saldo.

La planificación operativa del mes no es un calendario de sobres. Es:

1. El perfil dice qué porcentaje quiere ahorrar, invertir y dejar de colchón.
2. El día de pago, si aún no hay ingreso del periodo, Inicio pregunta “¿Ya te pagaron?”.
3. Al registrar el ingreso, Delfos propone el reparto.
4. Los KPIs comparan el ahorro real del libro con la meta de porcentaje.

No hay alertas automáticas cuando el gasto se pasa. El contexto del asistente trae `alerts_open` siempre vacío.

### 3.11 Distribución de salario

Es determinista. No usa el modelo de IA.

Entrada: monto del ingreso, cuenta de origen, moneda, y si el ingreso es el cheque completo del periodo.

Con el fixture, un ingreso completo de 5.000.000 COP desde Nómina produjo esta propuesta real:

| Línea | Monto | Qué significa |
|-------|------:|---------------|
| Gastos fijos del mes | 1.500.000 | Reserva de fijos. La persona puede ver el total o el desglose. |
| Aporte a emergencia | 1.000.000 | 20% de ahorro = 1.000.000, acotado a lo que falta para 6 meses. Faltan unos 4 meses: el fondo tiene 3.000.000 y la meta es 6 × 1.500.000 = 9.000.000. |
| Inversión (reserva) | 500.000 | 10%. No había cuenta broker en COP, así que se puede reservar sin mover saldo. |
| Colchón 10% | 500.000 | Se queda en Nómina. Marcar la línea permite crear cuenta Colchón y transferir. |

Un ingreso parcial de 600.000, marcado como no completo, propuso fijos de **180.000** y no mostró aviso de faltante. 180.000 es 1.500.000 × (600.000 / 5.000.000).

Otras reglas:

- Mensual divide los fijos entre 1; quincenal entre 2; semanal entre 4.
- Si el cheque completo no alcanza para los fijos del periodo, la propuesta avisa y no reparte ahorro ni inversión.
- Si ahorro e inversión no caben después de fijos y colchón, se recortan en proporción.
- Nada se mueve hasta confirmar. La persona puede aceptar, rechazar o editar cada línea.
- Al confirmar, los fijos aceptados se vuelven gastos y los aportes a metas se vuelven transferencias.

El recordatorio de cobro:

- Mensual: aparece cuando ya pasó el día de pago y no hay ingreso ese mes.
- Quincenal: mira la quincena en curso (días 1–14 o 15–fin).
- Semanal: solo el día de la semana configurado, y mira si hubo ingreso en los últimos 7 días.
- “Ahora no” oculta el aviso para ese periodo.
- El botón “Registrar ingreso” precarga monto del periodo, categoría Salario y la cuenta operativa.

En el fixture el día de pago es 1 y ya había salario el día 1 del mes, así que el aviso no salió en la captura. Eso es el comportamiento correcto, no una ausencia de la función.

### 3.12 Configuración y respaldo

Configuración permite:

- Ir al perfil financiero.
- Administrar categorías.
- Elegir motor de IA, modelos, URL y API key; probar conexión; listar modelos.
- Dejar la nube apagada. Así estaba en la captura: “Usar nube” apagado, modelos Ollama `llama 3.2`.
- Preparar dictado local. La captura avisaba que Whisper local hacía falta y que el dictado mejorado usaría la nube.
- Guardar keys opcionales de Twelve Data y Alpha Vantage, probarlas, y un total de referencia del broker.
- Exportar un respaldo JSON.
- Restaurar un respaldo escribiendo `RESTAURAR`.
- Borrar el libro escribiendo `RESTABLECER`.

El respaldo incluye finanzas y la configuración pública. No incluye API keys. Al restaurar, si el archivo no trae keys, se conservan las que ya estaban en el equipo. Hay prueba automática de que el export no contiene las keys de prueba.

Restablecer borra cuentas, movimientos, notas, metas y el perfil vuelve al vacío. **No borra las API keys.** El texto de la zona de riesgo habla de cuentas, movimientos y notas.

### 3.13 Otras capacidades encontradas

- Varios hilos de chat. “Nuevo” crea otra conversación. La memoria es compartida entre hilos.
- Comandos de chat: `/buscar` y `/sumarize` (también `/resumir`).
- La persona puede apagar o borrar un hecho de memoria.
- Salud de Ollama y del motor activo, visible como estado. En las capturas: IA local no conectada.
- Empaquetado de escritorio y un aviso de privacidad en el README.
- MercApp, descrita en la sección 5.

### 3.14 Lo que la documentación promete y el código no entrega

| Promesa | Estado real |
|---------|-------------|
| Gráficos de gasto por categoría, evolución y saldos por cuenta | El cálculo existe. La pantalla actual no los dibuja. |
| Alertas por reglas | Planificadas. El campo existe y llega vacío. |
| Reportes anuales para el contador | Planificados. No hay pantalla ni cálculo anual. |
| Sync MercApp → Delfos | Código escrito. Apagado. |
| Presupuestos por categoría | No existen en Delfos. |

---

## 4. Copiloto financiero

### 4.1 Qué es y qué no es

El copiloto es la pantalla `/asistente` más los indicadores del inicio y del perfil. Conversa en español colombiano, con tono cercano. Solo debe hablar de finanzas personales. Si le piden código, un chiste o política, el prompt le ordena rechazar y volver a las finanzas.

No es la fuente de verdad. Los saldos, metas y portafolio salen del libro. El modelo recibe un paquete resumido, no el JSON entero.

Sin modelo, la pantalla igual abre. En la captura se ve el chat vacío, el título “¿En qué te ayudo?” y cuatro sugerencias. Esta sesión no envió un mensaje, porque Ollama no estaba disponible. Lo que el copiloto *puede* hacer está en el código; la calidad de cada respuesta depende del modelo que la persona tenga configurado.

### 4.2 Contexto que recibe

Antes de llamar al modelo, el servidor arma:

- Perfil: país, ingresos, fijos, porcentajes, emergencia, riesgo, horizonte, prioridades.
- KPIs: ahorro, emergencia, liquidez, concentración del portafolio por costo.
- Cuentas: nombre, saldo, moneda, rol y meta enlazada.
- Metas activas o pausadas, con avance y lo que falta.
- Hasta 8 hechos de memoria y un resumen.
- Los últimos 10 mensajes del hilo.
- Alertas abiertas: hoy, ninguna.

No envía el historial completo de movimientos. Si hace falta un movimiento, el modelo pide una búsqueda y el servidor la ejecuta.

### 4.3 Memoria y personalización

Hay dos capas:

- **Hechos.** Frases estables: preferencia, meta, hábito, restricción o general. Ejemplo: “Prefiere no tocar el fondo de emergencia para gastos del mes.” La persona puede desactivarlos o borrarlos en “Memoria compartida”.
- **Resumen.** Texto corto que condensa conversaciones viejas, para no mandar el hilo entero.

Cuando un hilo llega a 22 mensajes, el sistema intenta resumir solo. También existe `/sumarize`. La memoria es global: cambiar de conversación no borra los hechos.

El perfil se personaliza en el onboarding y se puede corregir después. Si en el chat la persona dice “quiero ahorrar 30%” o “el arriendo es 1.200.000”, el modelo puede proponer un cambio de perfil. No se guarda hasta que ella confirma la tarjeta.

Riesgo y horizonte cambian el tono que el prompt pide. No disparan recomendaciones de compra.

### 4.4 Acciones que puede proponer

| Acción | Qué ve la persona | Qué pasa al confirmar |
|--------|-------------------|------------------------|
| Registrar movimientos | Tarjeta con gastos, ingresos, inversiones o notas detectados. Puede quitar ítems. | Se crean en el libro y se mueven saldos, con las mismas reglas que el alta manual. |
| Crear una cuenta | Borrador con nombre, tipo, moneda, saldo inicial. | Se crea la cuenta. |
| Actualizar el perfil | Lista de campos propuestos. | Se actualiza el perfil. |
| Buscar historial | El servidor calcula conteo y total. El modelo no debe inventar la cifra. | No guarda nada. |
| Consultar portafolio, metas o cuentas | El servidor reemplaza la respuesta con el número real. | No guarda nada. |
| Seguir la conversación | Hasta 3 sugerencias tocables. | Solo envía otro mensaje. |

El chat no ejecuta la distribución de salario. Esa propuesta nace al registrar el ingreso en Inicio.

Prioridad si el mensaje es ambiguo, según el prompt: primero registrar, luego consultar, luego crear cuenta.

### 4.5 Consultas que puede responder

Con datos en el libro y un modelo que respete el formato, el copiloto puede:

- Decir el ahorro del mes y compararlo con la meta, si ya hay ingreso registrado.
- Decir cuántos meses de emergencia hay, si hay cuenta enlazada.
- Listar saldos o el saldo de una cuenta por nombre.
- Decir el líquido en COP (efectivo, banco, billetera, ahorros, débito).
- Decir el avance de una meta o listar las metas.
- Resumir el portafolio, la posición más grande, la de mayor ganancia, la de mejor rendimiento, o el detalle de un ticker.
- Buscar “Uber”, “AAPL” o “Nequi” en el mes, el año o todo el historial, y devolver el total real.
- Explicar el colchón, los fijos y el perfil, sin inventar un saldo que no esté en el paquete.

No puede, hoy:

- Crear una alerta ni avisar solo.
- Hacer un reporte anual.
- Convertir monedas.
- Operar en el broker.
- Garantizar un dato de mercado: la cotización puede faltar o venir retrasada, y en ese caso el portafolio lo marca.

### 4.6 Cómo analiza y cómo confirma

Flujo del chat:

1. La persona escribe o toca una sugerencia.
2. El mensaje se guarda en el hilo.
3. El servidor arma el contexto y llama al modelo.
4. El modelo devuelve JSON: respuesta, y si aplica un borrador, una búsqueda o una consulta.
5. Si pidió búsqueda o consulta, el servidor calcula el número y arma la respuesta factual.
6. La pantalla muestra el texto y, si hay borrador, una tarjeta de confirmación.
7. Solo el botón de confirmar escribe movimientos, cuenta o perfil.

El análisis rápido de Inicio es el mismo contrato, sin memoria de chat: texto → vista previa → confirmar.

Si el modelo falla o devuelve algo que no es JSON, el chat guarda un mensaje de error en el hilo y no inventa movimientos. El análisis rápido puede ofrecer guardar el texto como nota.

### 4.7 Proveedores

| Motor | Cuándo se usa | Qué cubre |
|-------|---------------|-----------|
| Ollama en el equipo | Por defecto, y siempre que “Usar nube” esté apagado | Texto y visión. El OCR local pide un modelo de visión, por ejemplo `llava`. |
| Google Gemini | Nube encendida, key de la persona | Texto, visión y dictado. |
| Compatible (OpenRouter, Groq u otro) | Nube encendida, URL y key | Texto, visión y dictado. El dictado suele ir mejor en Groq, según el propio código. |

La persona prueba la conexión desde Configuración. Puede escribir un modelo que no esté en la lista.

Sin key y con nube encendida, el motor de nube falla y la app lo dice. Con nube apagada, ni siquiera intenta la nube.

### 4.8 Limitaciones actuales del copiloto

- Depende de un modelo externo al código de Delfos. En un equipo sin Ollama y sin key, el chat no responde.
- No hay tope de uso ni registro de tokens en Delfos.
- Las cifras conversacionales son tan buenas como el paquete y como la obediencia del modelo. El servidor corrige búsquedas y consultas de portafolio, metas y cuentas; no reescribe cualquier frase libre del modelo.
- La memoria puede guardar un hecho equivocado si el modelo lo propone y nadie lo borra. Por eso la pantalla de memoria importa.
- No hay herramientas de verdad en el sentido de un agente que llame APIs por su cuenta. El modelo rellena campos; el servidor decide.
- El chat no sustituye el libro. Si el contexto no trae un dato, el prompt le pide decir que falta y preguntar.
- Esta transferencia no midió la calidad de respuestas de un modelo concreto.

### 4.9 Veinte solicitudes que el producto puede atender hoy

Estas solicitudes corresponden a flujos que existen en código. Las que mueven datos requieren confirmación. Las conversacionales requieren un modelo disponible. Los números de ejemplo salen del fixture de QA, no de una persona real.

1. “Gasté 12 mil en café, 45 mil en almuerzo y 18 mil en Uber.” → vista previa de tres gastos; al confirmar, bajan de la cuenta elegida.
2. “Me pagaron 2 millones de freelance.” → borrador de ingreso; al confirmar, sube el saldo.
3. “Compré 1 acción de AAPL.” → borrador de inversión; al confirmar, entra al libro.
4. “¿Cuánto gasté en Uber este mes?” → búsqueda en el libro; el total lo calcula el servidor.
5. “Busca AAPL.” → movimientos de ese activo.
6. “¿Cuál es el saldo de Nómina?” → consulta de cuenta; respuesta con el saldo guardado.
7. “¿Cuánto tengo líquido?” → total líquido en COP.
8. “¿Cómo van mis metas?” → lista de metas con avance.
9. “¿Cuánto me falta para el fondo de emergencia?” → avance 3.000.000 y la meta de meses, si el perfil la tiene.
10. “Resume mi portafolio.” → valor, P&L y número de posiciones, con cotización del momento.
11. “¿Cuál es mi posición más grande?” → en la sesión de capturas, AAPL por valor de mercado.
12. “¿Cómo va MSFT?” → detalle de esa posición.
13. “Crea una cuenta Nequi en COP.” → borrador de cuenta tipo billetera; se crea al confirmar.
14. “Quiero ahorrar el 30%.” → propuesta de cambio de perfil; se guarda al confirmar.
15. “Mi arriendo es 1.200.000 y los servicios 300.000.” → propuesta de gastos fijos del perfil, distinta de registrar el pago de hoy.
16. “Hoy pagué el arriendo, 1.200.000.” → borrador de gasto, no un cambio silencioso del perfil.
17. Registrar el salario del mes desde el aviso “¿Ya te pagaron?” → propuesta de fijos, emergencia, inversión y colchón.
18. Registrar un ingreso parcial de 600.000 → propuesta con fijos escalados a 180.000 en el fixture.
19. “Anota que debo revisar la comisión del broker.” → se puede guardar como nota, a mano o si la IA no clasifica un texto.
20. “¿Cómo va mi ahorro frente a la meta?” → 80% frente a 20% en el fixture, porque hubo ingreso de 5.000.000 y gastos de 1.000.000.
21. “Muéstrame los gastos de mayo.” → la lista de movimientos filtra por fechas en el servidor.
22. “Exporta mi libro de inversiones.” → CSV o XLSX desde Inversiones, sin pasar por el chat.
23. Subir el pantallazo de una compra del broker → filas propuestas para revisar, si hay modelo de visión.
24. “Olvida que prefiero no usar la tarjeta.” → borrar o desactivar ese hecho en Memoria.

Las primeras cuatro sugerencias de la pantalla vacía coinciden con 1, 2, 4 y 13.

---

## 5. Experiencia de usuario

### 5.1 Pantallas

Cinco rutas. No hay login, ni registro, ni pantalla de bienvenida de cuenta.

**Inicio.** Isla de estado, resumen, copiloto, cuentas, captura y movimientos. En escritorio, dos columnas. En un ancho de teléfono, una columna y una barra inferior.

**Inversiones.** Título, tarjetas de portafolio, aviso si el efectivo es negativo, tabla de activos, gráficos y libro.

**Perfil.** Indicadores, contexto editable, metas y gastos fijos. Si el onboarding no está hecho, esta ruta muestra el asistente de tres pasos en lugar del resumen.

**Asistente.** Conversación, botón Nuevo, menú Más (hilos y memoria), sugerencias y campo de texto.

**Configuración.** Perfil, categorías, IA, cotizaciones, respaldo y zona de riesgo.

### 5.2 Navegación

En escritorio, cada pantalla interna tiene una flecha para volver. La isla superior no es un menú: muestra estado.

En viewport estrecho aparece una barra inferior fija con cinco iconos: inicio, asistente, perfil, inversiones y configuración. Se vio en la captura móvil `02-dashboard-mobile.png`.

Atajos dentro de Inicio: “Perfil”, “Hablar”, “Inversiones” en la grilla de acciones.

### 5.3 Onboarding

Si el perfil no está completado, Inicio muestra “Configura tu perfil financiero” con el botón Empezar.

El asistente tiene tres pasos:

1. **Contexto.** Ingresos, gastos fijos, frecuencia y día de pago. El texto aclara que los montos son mensuales.
2. **Metas y colchón.** Porcentajes de ahorro, inversión y colchón; meses de emergencia; alta de metas. El texto dice que el colchón no se mueve y que la emergencia solo cuenta si hay una cuenta enlazada.
3. **Riesgo y prioridades.** Riesgo, horizonte y prioridades. El texto dice que se pueden cambiar después y que no son asesoría.

Valores iniciales del formulario cuando no hay perfil: ahorro 20%, inversión 10%, colchón 10%, emergencia 6 meses, riesgo moderado, horizonte medio, país CO. Son sugerencias de pantalla, no datos ya guardados.

Al terminar, `onboarding_completed` queda verdadero y el inicio deja de mostrar el banner de alta.

### 5.4 Interacciones principales

- Escribir un texto y analizarlo.
- Dictar y soltar.
- Abrir Gasto o Ingreso, llenar el modal y guardar. El modal de gasto pide cuenta, monto, moneda, categoría, descripción y método de pago opcional (`07-modal-gasto.png`).
- Confirmar o editar la vista previa de IA.
- Registrar el ingreso del día de pago y revisar la propuesta línea por línea.
- Crear y enlazar cuentas.
- Filtrar movimientos.
- En inversiones: nueva fila, CSV, foto, exportar, tocar un gráfico para filtrar.
- Hablar con el asistente y confirmar las tarjetas.
- Exportar respaldo o restablecer con la palabra de confirmación.

Los avisos usan toasts. Borrar pide confirmación del navegador.

### 5.5 Capturas

Las capturas son de la aplicación real, servida en modo desarrollo, con el fixture de QA. No son mockups.

| Archivo | Qué muestra |
|---------|-------------|
| `docs/delfos-screenshots/01-dashboard-desktop.png` | Inicio en escritorio con los números del fixture |
| `docs/delfos-screenshots/02-dashboard-mobile.png` | Inicio en 390×844 y la barra inferior |
| `docs/delfos-screenshots/03-inversiones.png` | Portafolio con cotizaciones reales de ese día |
| `docs/delfos-screenshots/04-perfil.png` | Perfil financiero sin login |
| `docs/delfos-screenshots/05-asistente.png` | Chat vacío y sugerencias |
| `docs/delfos-screenshots/06-configuracion.png` | Categorías, IA local y cotizaciones |
| `docs/delfos-screenshots/07-modal-gasto.png` | Alta manual de gasto |

Límites de esas capturas:

- Abajo se ve una barra oscura del entorno de desarrollo de Astro. No es parte del producto.
- La isla muestra la IA local desconectada, porque en este entorno no había Ollama.
- No hay captura de una respuesta del chat, de un OCR ni de un dictado.
- El portafolio de la captura usa precios de mercado del 31 de diciembre de 2026; esos precios cambian.

### 5.6 Sistema visual

- Fondo gris muy claro, tarjetas blancas, acento violeta.
- La tarjeta de balance es un bloque violeta con texto blanco.
- Tipografía Inter, cargada desde Google Fonts.
- Iconos propios en SVG, más emojis de categorías.
- Botón principal violeta, “Guardar nota” en tono suave, acciones destructivas diferenciadas en configuración.
- Modales centrados, con fondo oscurecido.
- La isla superior es oscura, tipo píldora, con indicadores en verde o neutro.
- Hay estilos para reducir movimiento y para pantallas de menos de 860 px y de menos de 520 px.
- En Electron, la ventana no tiene marco del sistema: hay una barra propia para arrastrar y cerrar.

Componentes que se repiten: modal, campo de monto, selector, selector de categoría, selector de emoji, campo de fecha, avisos, esqueletos de carga, paginación, barra de búsqueda, zona de soltar archivo, barra inferior.

No hay un sistema de diseño publicado aparte del CSS global y de esos componentes. MercApp tiene su propio sistema visual; no es el de Delfos.

---

## 6. Ecosistema MercApp y Delfos

### 6.1 Qué es cada uno

**Delfos** es el libro de finanzas personales y el copiloto. Hoy es una app de escritorio/web local.

**MercApp** (`demeter/`) es la lista de mercado. La persona arma una compra, dicta productos (“papa 8 mil”), cierra el mercado y ve historial. Es una app Expo para Android e iOS, con vista web. Tiene su propio README: “hermana móvil de Delfos”.

MercApp resuelve el detalle de la compra: producto, cantidad, unidad, precio, vencimiento, presupuesto de esa compra. Delfos resuelve el gasto ya consolidado: “Mercado, tanto, tal día”.

### 6.2 Integración que existe

La única integración escrita es de un sentido: un mercado **cerrado** de MercApp se envía a Delfos como **un solo gasto**.

El envío, si estuviera encendido, haría esto:

1. La persona configura en MercApp la URL de Delfos y, si quiere, la cuenta de Delfos.
2. Al cerrar un mercado con productos y total mayor que cero, o desde el historial, MercApp llama `POST /api/expenses` de Delfos.
3. El gasto llega con monto igual al total del ticket si existe, o si no a la suma de ítems; moneda de MercApp (COP por defecto); descripción `MercApp · {supermercado} · {n} ítems`; categoría `Mercado`; fecha del cierre.
4. Delfos crea el gasto y, si hay cuenta y la moneda coincide, baja el saldo.
5. MercApp marca ese mercado como sincronizado o fallido. Si un envío falla, sigue con los demás.

Delfos ya permite en su API local los orígenes extra que MercApp necesite (`DELFOS_CORS_ORIGINS`). Eso solo importa si las dos apps no comparten origen.

### 6.3 Qué está apagado

`demeter/src/shared/featureFlags.ts` tiene `delfosSync: false`. El comentario dice que en la v1 de tienda el sync queda apagado hasta probarlo bien.

Con el flag apagado:

- El servicio se niega: “El sync con Delfos viene en una próxima versión.”
- La interfaz de historial y ajustes no muestra el envío.
- No hay llamadas a Delfos.

No hay integración en el otro sentido: Delfos no lee el detalle de productos de MercApp. No hay cuenta compartida, ni el mismo archivo, ni la misma key de IA.

### 6.4 Qué está pendiente

- Encender y probar el sync con una API de Delfos alcanzable desde el teléfono. Hoy Delfos escucha en el equipo local; un teléfono no llega a `127.0.0.1` de ese equipo sin un puente.
- Autenticación. El `POST /api/expenses` de Delfos no pide identidad. Encender el sync contra una API expuesta, tal como está, dejaría crear gastos sin control.
- Llevar a Delfos el detalle de ítems, no solo el total.
- Identidad, sincronización y suscripción comunes. No existen.

### 6.5 Cómo podrían convivir sin perder autonomía

Esto es una lectura de producto, no un plan de implementación.

Cada app ya tiene un trabajo distinto y un almacén distinto. Esa separación conviene conservarla:

- MercApp sigue siendo dueña del carrito, del parser de productos y del presupuesto de la compra.
- Delfos sigue siendo dueño del libro, los saldos, las metas y el copiloto de finanzas.
- El único contrato necesario entre ambas es el gasto consolidado, y solo cuando la persona lo pide.

Si más adelante comparten algo, lo que puede compartirse sin fusionar los productos es:

- **Identidad.** Una misma persona, dos apps. Cada una seguiría pudiendo usarse sola y sin cuenta, como hoy.
- **Sincronización.** MercApp enviaría el cierre; Delfos no tendría que entender kilos, marcas ni vencimientos.
- **Proveedor de IA.** Las dos ya hablan con Ollama, Gemini o un compatible, y las dos usan la key de la persona. Pueden seguir configurándose por separado. Unificar la key es comodidad, no un requisito para que cada una funcione.
- **Suscripción.** No hay cobro en ninguna de las dos. Si un día existe, puede ser por producto o un paquete, sin mezclar los datos del mercado con el libro.

Lo que no deberían compartir es la fuente de verdad: el carrito no debe vivir dentro del JSON de Delfos, y el libro de Delfos no debe vivir dentro del almacenamiento de MercApp.

---

## 7. Estado real del producto

Madurez, dicha sin adorno:

Delfos es un producto personal **usable en un equipo**, con el núcleo de finanzas, el libro de inversiones, el perfil, la distribución de salario y el copiloto ya construidos. No es un servicio multiusuario. La IA funciona solo si hay un motor. Algunas frases de la documentación van por delante de la pantalla actual. La suite de backend no quedó completamente verde en esta lectura: 145 pruebas pasaron y 1 falló.

El fallo fue `test_allocation_fixed_expense_lowers_savings`. La prueba fija el mes de los KPIs en julio de 2026, confirma una distribución y espera gastos del mes por 1.500.000. El resultado fue 0. El resto de la suite, incluidas allocation, paginación, portafolio, cotizaciones y dictado, pasó. Eso no se corrigió aquí: este trabajo no cambia el producto. Para un director de producto, significa que la distribución y los KPIs tienen pruebas, y que al menos una prueba de su cruce no es estable con la fecha de hoy.

### 7.1 Clasificación

Las definiciones:

- **Implementada y verificada:** está en código y en pantalla, y en esta sesión se vio el resultado o hay prueba automática que pasó.
- **Implementada, pero no verificada:** el código y la pantalla existen; esta sesión no ejecutó el flujo completo, o depende de un motor que no estaba disponible.
- **Parcialmente implementada:** una parte existe y otra no, o la documentación describe más de lo que la pantalla hace.
- **Desactivada:** el código existe y un interruptor lo deja fuera.
- **Planificada:** está en documentos como futuro y no hay función usable.

| Capacidad | Estado |
|-----------|--------|
| Resumen del mes, saldos, conteo de movimientos | Implementada y verificada |
| KPIs de ahorro y emergencia | Implementada y verificada |
| CRUD de cuentas, con rol y enlace a meta | Implementada y verificada en API y pantalla; el alta manual no se re-ejecutó clic a clic en esta sesión |
| Alta, edición y borrado de gastos e ingresos | Implementada y verificada en regla de monto; el guardado manual se vio en pantalla |
| Ajuste de saldo por moneda | Implementada y verificada por pruebas de API |
| Notas | Implementada; la pantalla las contempla. No se creó una nota en esta sesión |
| Transferencias manuales desde la UI | Parcialmente implementada: existen como efecto de la distribución, no como formulario propio |
| Lista paginada y filtros de movimientos | Implementada y verificada |
| Categorías | Implementada y verificada en pantalla |
| Presupuestos por categoría | No existe. No clasificar como planificada: no está en el plan de Delfos como módulo propio |
| Libro de inversiones | Implementada y verificada en pantalla |
| Portafolio y cotizaciones | Implementada y verificada en esta sesión con yfinance |
| Gráficos de inversiones | Implementada; la pantalla de inversiones los incluye debajo del primer viewport de la captura |
| Gráficos de gasto del dashboard | Parcialmente implementada: cálculo sí, pantalla actual no |
| Análisis de texto con IA | Implementada, pero no verificada aquí (sin modelo) |
| Dictado | Implementada, pero no verificada aquí |
| OCR de broker | Implementada, pero no verificada aquí |
| Importación y exportación CSV/XLSX | Implementada; cubierta en código y pruebas de API en el repo. No se subió un archivo en esta sesión |
| Perfil y onboarding | Implementada y verificada en pantalla con perfil ya completo. El asistente de tres pasos no se recorrió porque el fixture ya tenía onboarding hecho |
| Metas | Implementada y verificada |
| Recordatorio de día de pago | Implementada; no apareció en la captura porque el salario del mes ya estaba registrado |
| Distribución de salario | Implementada y verificada con la API del fixture |
| Chat, hilos y memoria | Pantalla verificada. Respuestas del modelo no verificadas en esta sesión |
| Confirmación de borradores del chat | Implementada en código y pantalla; no se ejercitó un borrador real sin modelo |
| Configuración de IA y cotizaciones | Implementada y verificada en pantalla |
| Respaldo y restauración | Implementada; la exportación sin keys tiene prueba automática |
| Restablecer datos | Implementada en código; no se ejecutó, a propósito |
| Alertas por reglas | Planificada |
| Reporte anual | Planificada |
| Sync MercApp → Delfos | Desactivada |
| Login, sync entre dispositivos, app de tienda de Delfos | No existen |
| App de escritorio Windows y Electron | Implementadas en el repo como distribución. No se reinstalaron en esta sesión |

### 7.2 Madurez por área

| Área | Madurez |
|------|---------|
| Libro personal y saldos | Alta para un usuario local |
| Captura manual | Alta |
| Captura con IA, voz y OCR | Media: el flujo está hecho; depende del motor y no se revalidó aquí |
| Inversiones | Alta en cálculo y pantalla; el fixture muestra que un libro sin depósitos produce efectivo negativo, y el producto lo advierte |
| Copiloto | Media: contexto, memoria y confirmación están hechos; la utilidad diaria depende del modelo |
| Planificación | Media-alta: perfil, metas, día de pago y reparto existen; no hay alertas ni presupuestos por categoría |
| Estadísticas de gasto en pantalla | Baja en la UI actual, aunque el cálculo sigue vivo |
| Privacidad local | Alta dentro del supuesto de un solo equipo |
| Producto comercial multiusuario | No empezado |
| Ecosistema con MercApp | Diseñado y apagado |

---

## 8. Evidencia funcional con datos ficticios

Todos estos números salieron del fixture de QA y de la API en ejecución el 31 de diciembre de 2026. No son datos de una persona real.

### 8.1 El mes

Entrada ya cargada:

- Ingreso: 5.000.000 COP, categoría Salario, cuenta Nómina, día 1 del mes.
- Gastos del mes: Mercado 800.000 y Transporte 200.000.
- Perfil: meta de ahorro 20%, fijos 1.500.000, emergencia 6 meses.
- Cuenta de emergencia: 3.000.000, enlazada a la meta.

Proceso: el servidor suma ingresos y gastos del mes, y divide el saldo enlazado por los fijos.

Resultado visto en pantalla y en la API:

- Ahorro 80%. Frente a la meta de 20%, la isla muestra +60.
- Emergencia 2,0 meses frente a meta de 6.
- Gastos del mes `$1.000.000 COP`.

### 8.2 Un gasto sin monto

Entrada: crear un gasto con descripción y sin monto.  
Proceso: la API valida antes de guardar.  
Resultado: HTTP 400, “Monto obligatorio”. No se creó el gasto.

### 8.3 Reparto del salario

Entrada: proponer distribución de 5.000.000, ingreso completo, cuenta Nómina.  
Resultado: fijos 1.500.000, emergencia 1.000.000, inversión 500.000, colchón 500.000. Nada se guardó solo por proponer.

Entrada: 600.000, marcado como ingreso no completo.  
Resultado: fijos propuestos 180.000, sin aviso de faltante.

### 8.4 Portafolio

Entrada del libro:

- Compra 10 AAPL por 1.000 USD.
- Compra 5 MSFT por 1.000 USD.
- Venta 2 AAPL por 260 USD.
- Dividendo AAPL 15 USD.
- Sin depósitos.

Proceso: el portafolio deja 8 AAPL y 5 MSFT, pide precio, suma dividendos y calcula efectivo.

Resultado del día: valor 3.242,39 USD, realizado +60, dividendos +15, efectivo −1.725, con aviso. La tarjeta de Inicio, en cambio, mostró inversiones 2.275 USD porque suma los montos de las cuatro filas.

### 8.5 Lo que un modelo recibiría, sin haberlo llamado

Si la persona pregunta “¿cómo va mi ahorro?”, el paquete de contexto ya contiene ahorro 80%, meta 20% y el perfil. El chat vacío de la captura todavía no había hecho esa pregunta.

### 8.6 Capacidades que diferencian a Delfos

Estas son las que hacen que Delfos no sea solo una libreta de gastos:

1. **Confirmar antes de guardar.** Texto, OCR, chat y reparto de salario proponen; la persona decide.
2. **Entender español de montos.** “45 mil” y “2 millones” forman parte del contrato de captura.
3. **Reparto del salario ligado al perfil.** Fijos, emergencia, inversión y colchón, con cheque completo o parcial, y con frecuencia mensual, quincenal o semanal.
4. **Metas que avanzan con saldos reales**, no con un número escrito a mano, y solo si la cuenta está enlazada.
5. **KPIs honestos.** El porcentaje de ahorro no se inventa con el ingreso del perfil.
6. **Libro de inversiones de 10 columnas** más portafolio con aviso cuando el efectivo no cuadra.
7. **Copiloto que consulta el libro** en lugar de pedir que el modelo recuerde los saldos.
8. **Motor de IA cambiable**, incluido un modo local, y registro manual cuando no hay IA.
9. **Datos en un archivo de la persona**, con respaldo que no se lleva las API keys.

### 8.7 Qué no debería perderse

Si el producto cambia de forma más adelante, estas reglas son el producto, no un detalle de pantalla:

- Nada que mueva saldos se guarda sin confirmación cuando el origen es IA, OCR o una propuesta.
- El saldo solo cambia si la moneda coincide.
- Borrar una cuenta desvincula; no borra la historia.
- “mil” = ×1000.
- El ahorro del mes exige ingreso registrado en el libro.
- La emergencia solo cuenta cuentas enlazadas a esa meta.
- El colchón no se mueve salvo decisión explícita.
- Los aportes a metas son transferencias, no gastos. Un gasto de fijos sí baja el ahorro del mes.
- Compras y depósitos no llevan ganancia/pérdida inventada.
- La API key no viaja completa a la interfaz ni al respaldo.
- Restablecer y restaurar exigen la palabra de confirmación.
- Delfos no se presenta como asesor.
- MercApp, si se reconecta, envía un gasto consolidado y no reemplaza el libro.

---

## 9. Mapa rápido para el siguiente responsable

Delfos hoy es un copiloto local, de un solo libro, con cinco pantallas y un asistente que propone y espera confirmación. La persona puede llevar el mes, las cuentas, las metas y las inversiones sin IA. Con IA, puede registrar hablando o escribiendo, leer una captura de broker y preguntar por sus números.

Lo más sólido es el núcleo: saldos, libro, portafolio, perfil, metas y reparto del salario. Lo más dependiente del entorno es la IA. Lo más incompleto frente a su propia documentación son los gráficos de gasto en la pantalla actual, las alertas y el reporte anual. MercApp es un producto hermano, con un puente hacia Delfos ya escrito y apagado.

La matriz capacidad por capacidad está en `DELFOS_CAPABILITY_MATRIX.md`.
