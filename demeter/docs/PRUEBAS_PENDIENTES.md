# Pruebas pendientes de certificación manual

Todos los casos de este documento están **pendientes de certificación manual**. Las pruebas automatizadas y las simulaciones del navegador sirven como apoyo; la certificación requiere ejecutar cada caso con los dispositivos y datos indicados.

## Preparación

1. Usa la versión integrada de MercApp que se va a certificar. Anota el commit, la versión, el modelo del dispositivo, el sistema operativo y, en web, el navegador.
2. Exporta una copia de seguridad antes de empezar. Usa un dispositivo o perfil de navegador dedicado a pruebas.
3. En web, revisa los anchos de 320, 375, 390 y 430 px, y al menos un iPhone con Safari y un Android con Chrome. En nativo, instala el APK siguiendo [ANDROID.md](ANDROID.md).
4. Para IA, configura en **Ajustes → Ayuda automática** un proveedor de pruebas con una clave personal. No incluyas claves en capturas ni registros.
5. Prepara compras cerradas de tres meses completos con café, arroz y leche repetidos. Usa precios distintos para producir subidas, bajadas y precios sin cambio. Si no hay historial suficiente, restaura un respaldo ficticio preparado a partir de `demeter/fixtures/evolution/states.json`.
6. Si una etiqueta cambió durante la integración de otros trabajos, busca la acción equivalente y anota la nueva etiqueta en el registro.

## 1. Dictado por voz

### VOZ-01 — Dictar un producto
**Estado:** Pendiente de certificación manual.

1. Abre **Mercado → Agregar producto** y toca **Dictar con la voz**.
2. Concede el permiso del micrófono.
3. Di en español: «dos kilos de papa por ocho mil en total».
4. Espera a que termine el dictado y confirma el producto.

**Resultado esperado:** el texto reconocido corresponde a la frase, sin duplicar palabras. Se agrega un solo producto de 2 kg por $8.000.

### VOZ-02 — Detener, interrumpir y repetir
**Estado:** Pendiente de certificación manual.

1. Inicia el dictado, di una parte de la frase y toca **Detener dictado**.
2. Repite el dictado y envía la aplicación a segundo plano mientras escucha; luego vuelve.
3. Dicta «diez kilos de carne por treinta mil».
4. Inicia otro dictado y permanece en silencio.

**Resultado esperado:** el micrófono deja de escuchar al detener o interrumpir. El precio ambiguo pide aclarar si es total o por kilo. El silencio no agrega productos. Siempre se puede seguir escribiendo.

### VOZ-03 — Permiso denegado y falta de conexión
**Estado:** Pendiente de certificación manual.

1. Revoca el micrófono y vuelve a dictar; deniega el permiso.
2. Concede de nuevo el permiso desde la configuración del sistema.
3. Activa el modo avión e intenta dictar.

**Resultado esperado:** al denegar el permiso aparece un aviso comprensible. Al concederlo, el dictado vuelve a funcionar. Sin conexión, el reconocimiento funciona si el dispositivo lo permite o muestra un aviso; el registro escrito sigue disponible.

## 2. Notificaciones nativas

### NOT-01 — Activar y recibir un recordatorio
**Estado:** Pendiente de certificación manual.

1. En una instalación nueva, abre los vencimientos de Mercado con **Ver y gestionar vencimientos**.
2. Registra un alimento con dos lotes de fechas distintas.
3. En **Recordatorios**, elige **Avisarme antes del vencimiento** y toca **Activar recordatorios**. Concede el permiso.
4. Ajusta la fecha de un lote para que su aviso ocurra a las 9:00 a. m. del día siguiente.
5. Cierra la aplicación, activa el modo avión y espera el aviso.

**Resultado esperado:** el permiso se solicita al activar los recordatorios. Llega una notificación local cerca de las 9:00 a. m. de la zona horaria del dispositivo, con el alimento y su fecha. Android puede retrasarla por ahorro de batería; registra la hora real.

### NOT-02 — Cambiar y cancelar recordatorios
**Estado:** Pendiente de certificación manual.

1. Cambia la fecha de un lote y la anticipación entre 1, 3 y 7 días.
2. Consume o archiva el otro lote.
3. Desactiva las notificaciones de MercApp.
4. Vuelve a activarlas y restaura un respaldo.
5. Comprueba los avisos programados con `adb shell dumpsys alarm` o esperando las horas correspondientes.

**Resultado esperado:** solo quedan los avisos vigentes, sin duplicados. Los lotes consumidos, descartados o de compras anuladas no generan avisos. Desactivar cancela los avisos de MercApp.

### NOT-03 — Denegar, revocar y reiniciar
**Estado:** Pendiente de certificación manual.

1. En otra instalación de prueba, deniega las notificaciones.
2. Permítelas desde los ajustes de Android y usa **Volver a activar notificaciones**.
3. Reinicia el teléfono y espera un aviso programado.
4. Desactiva el canal **Vencimientos de alimentos** y vuelve a MercApp.

**Resultado esperado:** los recordatorios dentro de la aplicación siguen visibles cuando no hay permiso. Tras conceder el permiso y reiniciar, se reciben los avisos programados. Si el canal está desactivado, MercApp informa la situación.

## 3. Cámara y OCR con fotografías reales de supermercado

### OCR-01 — Fotografiar productos y etiquetas
**Estado:** Pendiente de certificación manual.

1. Configura un proveedor con un modelo de visión disponible.
2. En un supermercado, abre **Mercado → Comparar productos → Tomar foto**.
3. Fotografía al menos cinco productos reales con su etiqueta de precio: uno por peso, uno líquido, un paquete de varias unidades, una promoción y uno con fecha visible.
4. Revisa cada lectura antes de guardar.

**Resultado esperado:** aparece **Revisa los datos**. Nombre, precio, contenido y unidad coinciden con el producto o pueden corregirse. Una promoción ambigua pide confirmar el precio. No se agrega nada al carrito antes de confirmar.

### OCR-02 — Galería y fotos difíciles
**Estado:** Pendiente de certificación manual.

1. Usa **Elegir de galería** con fotos reales tomadas con poca luz, reflejos o inclinación.
2. Usa una foto del producto sin precio y complétala con **Tomar otra foto de este producto**.
3. Compara dos presentaciones del mismo tipo y agrega una al carrito.

**Resultado esperado:** los datos ilegibles quedan para completar manualmente. La segunda foto conserva los datos existentes. La comparación normaliza por kilo, litro o unidad, y el producto elegido se agrega una sola vez.

### OCR-03 — Cancelación, permisos y fotos adjuntas
**Estado:** Pendiente de certificación manual.

1. Deniega la cámara e intenta tomar una foto.
2. Concede el permiso, abre la cámara y cancela.
3. Inicia un análisis y toca **Cancelar análisis**.
4. Repite un análisis sin conexión.
5. En Android, adjunta una foto a un producto y otra a la factura al cerrar la compra, usando cámara y galería.

**Resultado esperado:** los errores muestran un aviso y permiten escribir los datos. Cancelar no guarda resultados tardíos. Las fotos adjuntas se ven después de guardar y reabrir la aplicación.

## 4. Proponer mi mercado

### PRO-01 — Crear y seleccionar una propuesta
**Estado:** Pendiente de certificación manual.

1. Abre **Proponer mi mercado** en Mercado.
2. Elige dos personas, una semana y un tipo de alimentación.
3. Declara alergia al maní e intolerancia a la lactosa.
4. Define un presupuesto de $180.000 y toca **Crear propuesta**.
5. Cambia la cantidad de un producto, selecciona dos y agrégalos al carrito.
6. Vuelve a abrir la propuesta e intenta agregar los mismos productos.

**Resultado esperado:** la propuesta respeta las restricciones alimentarias y muestra estimaciones. Solo se agregan los productos seleccionados. Las estimaciones no cuentan como gasto real y los productos no se duplican.

### PRO-02 — Validación y cambios de perfil
**Estado:** Pendiente de certificación manual.

1. Escribe 0 personas y luego 31; prueba también 91 días y un presupuesto de 0.
2. Corrige los datos, vuelve con **Atrás** y avanza de nuevo.
3. Modifica una preferencia y sal sin guardar.
4. Regenera el perfil y cancela antes de terminar.

**Resultado esperado:** los valores inválidos muestran un mensaje. Las respuestas válidas se conservan al navegar. Salir con cambios pide confirmación y el perfil anterior se conserva si no se guarda el nuevo.

### PRO-03 — IA y recomendaciones sin conexión
**Estado:** Pendiente de certificación manual.

1. Genera una propuesta con un proveedor de IA real.
2. Desconecta el dispositivo e intenta crear otra.
3. Usa **Usar recomendaciones locales** si se ofrece.
4. Restablece la conexión y reintenta.

**Resultado esperado:** la propuesta identifica si proviene de IA o de recomendaciones locales. Sin conexión se conservan las respuestas y los datos anteriores. Las recomendaciones locales también respetan las restricciones.

## 5. Generación y personalización de recetas

### REC-01 — Generar recetas
**Estado:** Pendiente de certificación manual.

1. Agrega arroz, huevos y tomate al carrito; registra un vencimiento próximo para uno de ellos.
2. Configura una dieta vegetariana y una alergia.
3. Abre **Recetas** y toca **Generar recetas con IA**.
4. Abre una receta generada y revisa ingredientes y preparación.

**Resultado esperado:** las recetas son coherentes, respetan la dieta y la alergia, e identifican ingredientes disponibles y faltantes. Las calorías se presentan como estimación. Consultar una receta no consume alimentos.

### REC-02 — Personalizar y guardar
**Estado:** Pendiente de certificación manual.

1. Abre una receta de 2 porciones y cámbiala a 4. Si permite editar ingredientes o gramajes, cambia uno.
2. Prueba 0 y 101 porciones.
3. Vuelve a valores válidos y toca **Guardar receta**.
4. Cierra y abre la aplicación, y busca la receta en **Guardadas**.
5. Elimina la receta guardada; cancela la primera confirmación y confirma la segunda.

**Resultado esperado:** al duplicar las porciones se duplican las cantidades originales. Los valores inválidos se rechazan. La receta guardada persiste y solo se elimina después de confirmar.

### REC-03 — Alternativa sin conexión
**Estado:** Pendiente de certificación manual.

1. Desconecta el dispositivo.
2. Intenta generar recetas y abre una receta guardada.
3. Agrega una alergia que afecte a esa receta y vuelve a consultarla.

**Resultado esperado:** aparecen recetas locales o guardadas con un aviso. Las imágenes remotas que no cargan se sustituyen por un recurso local. La receta incompatible se oculta o se marca como incompatible.

## 6. Planificación semanal de comidas

### PLAN-01 — Crear una semana
**Estado:** Pendiente de certificación manual.

1. En Recetas, abre **Planear mis comidas**.
2. Elige **Una semana**, una fecha de inicio y desayuno, almuerzo y cena.
3. Toca **Crear plan**.
4. Navega a la semana siguiente y vuelve.

**Resultado esperado:** el plan contiene las comidas seleccionadas para siete días, con recetas compatibles. La navegación muestra las fechas correctas.

### PLAN-02 — Modificar y conservar el plan
**Estado:** Pendiente de certificación manual.

1. Cambia una comida y cancela el reemplazo; repite y confirma.
2. Quita otra comida y agrega una comida adicional.
3. Cambia las porciones de una comida y guarda.
4. Crea de nuevo el plan para la misma semana.
5. Cierra y vuelve a abrir la aplicación.

**Resultado esperado:** cancelar conserva la comida original. Los cambios confirmados persisten. Crear de nuevo el plan conserva las comidas existentes.

### PLAN-03 — Comprar ingredientes faltantes
**Estado:** Pendiente de certificación manual.

1. Abre los ingredientes faltantes del plan.
2. Selecciona solo algunos y confírmalos.
3. Repite la operación con un ingrediente que ya esté en el carrito.

**Resultado esperado:** solo se agregan los ingredientes confirmados. Si el ingrediente ya existe, se agrega únicamente la cantidad faltante.

## 7. Consumo parcial y reactivación de lotes

### LOTE-01 — Consumir una parte
**Estado:** Pendiente de certificación manual.

1. Registra un producto con lote 1 de 6 unidades y lote 2 de 4 unidades, con fechas distintas.
2. En el lote 1, toca **Consumir una parte**, escribe 2 y guarda.
3. Intenta consumir 0, un valor negativo y una cantidad mayor que la restante.

**Resultado esperado:** el lote 1 queda con 4 unidades y el lote 2 conserva 4. Los valores inválidos se rechazan. El precio y el gasto de la compra no cambian.

### LOTE-02 — Archivar y reactivar
**Estado:** Pendiente de certificación manual.

1. Marca el lote 1 con **Ya lo consumí** y el lote 2 con **Lo descarté**.
2. Abre **Consumidos y archivados**.
3. En el lote 1, toca **Volver a marcar como disponible**.
4. Repite la reactivación con el lote 2.
5. Cierra y abre la aplicación.

**Resultado esperado:** los lotes archivados dejan de generar recordatorios. Al reactivarlos vuelven a estar disponibles con la cantidad que tenían antes de archivarse. Sus recordatorios futuros se restablecen y el estado persiste.

## 8. Filtros y rangos temporales individuales

### FIL-01 — Periodos independientes
**Estado:** Pendiente de certificación manual.

1. Con varios meses de compras, abre **Estadísticas** y elige un mes completo.
2. En **¿Cuánto se ha encarecido tu mercado?**, cambia sucesivamente entre **1 mes**, **3 meses**, **6 meses** y **Todo**.
3. Comprueba el mes seleccionado en las demás secciones después de cada cambio.
4. Cambia el mes general y revisa el periodo de inflación.

**Resultado esperado:** cada filtro modifica únicamente la sección a la que corresponde. Los valores coinciden con las compras del periodo indicado.

### FIL-02 — Cambios de precio
**Estado:** Pendiente de certificación manual.

1. En **Cambios de precio**, aplica **Subieron**, **Bajaron** y **Sin cambios**.
2. Cambia el orden y abre el historial de un producto.
3. Vuelve y prueba con un producto comprado una sola vez.

**Resultado esperado:** cada producto aparece en el filtro correspondiente según sus dos últimas compras comparables. El producto con una sola compra aparece en la lista general. Volver conserva el contexto.

### FIL-03 — Límites y exclusiones
**Estado:** Pendiente de certificación manual.

1. Usa compras del primer y último día de un mes, incluidas compras cercanas a la medianoche de Colombia.
2. Agrega una compra anulada, una de prueba y una abierta.
3. Selecciona un periodo sin compras y luego vuelve a uno con datos.

**Resultado esperado:** las compras se asignan a la fecha local correcta. Las compras anuladas, de prueba y abiertas no suman gasto. El periodo vacío muestra un mensaje y permite elegir otro periodo.

## 9. Personalización de estadísticas

### EST-01 — Elegir secciones
**Estado:** Pendiente de certificación manual.

1. En Estadísticas, toca **Personalizar**.
2. Oculta **Gasto mensual** y activa **Compartir el mercado habitual**.
3. Cierra el panel, cambia de pestaña y vuelve.
4. Reinicia la aplicación.

**Resultado esperado:** solo se muestran las secciones elegidas y la selección persiste. Los cálculos de las secciones visibles no cambian.

### EST-02 — Combinaciones y respaldo
**Estado:** Pendiente de certificación manual.

1. Activa juntas **¿En qué gastaste?** y **Gasto por categoría**.
2. Desactiva todas las secciones y vuelve a activar una.
3. Exporta un respaldo, cambia la selección y restaura el respaldo.

**Resultado esperado:** las dos vistas de categorías se muestran juntas en una sola sección. Se puede recuperar la visualización después de ocultar todo. La restauración recupera la selección guardada.

## 10. Compartir compras y mercado habitual

### COM-01 — Compartir una compra
**Estado:** Pendiente de certificación manual.

1. Abre una compra cerrada en **Historial**.
2. Toca **Compartir** y envía el contenido a una aplicación de notas o mensajería.
3. Repite y cancela el menú de compartir.

**Resultado esperado:** el texto incluye tienda, fecha, productos, cantidades y total, iguales a los de la compra. Cancelar vuelve al detalle sin modificar datos. No se incluyen claves ni otros datos de configuración.

### COM-02 — Compartir el mercado habitual
**Estado:** Pendiente de certificación manual.

1. Activa **Compartir el mercado habitual** en la personalización de Estadísticas.
2. Con menos de tres meses completos, revisa esa sección.
3. Carga tres meses completos con productos repetidos y comparte el mercado habitual.
4. Anula una de esas compras y vuelve a revisar la sección.

**Resultado esperado:** sin historial suficiente se explica qué falta. Con datos suficientes, el texto compartido coincide con la estimación mostrada y se actualiza al anular la compra.

### COM-03 — Navegador sin función de compartir
**Estado:** Pendiente de certificación manual.

1. Abre la web en un navegador que no ofrezca compartir y en otro que sí.
2. Intenta compartir una compra y el mercado habitual en ambos.

**Resultado esperado:** se abre el menú del sistema o se muestra un mensaje comprensible. La aplicación sigue funcionando y conserva los datos.

## 11. Persistencia y permisos en una instalación nativa

### NAT-01 — Instalación e identidad
**Estado:** Pendiente de certificación manual.

1. Instala el APK directamente en un Android de prueba.
2. Revisa el nombre y el icono en el lanzador y en la información de la aplicación.
3. Comprueba que el paquete sea `app.delfos.demeter`.

**Resultado esperado:** se instala y abre como **MercApp**, con el ticket de ojos y esquina doblada sobre fondo verde. No solicita permisos de cámara, micrófono o notificaciones antes de usar las funciones correspondientes.

### NAT-02 — Persistencia y funcionamiento sin conexión
**Estado:** Pendiente de certificación manual.

1. Activa el modo avión antes de abrir MercApp.
2. Crea una compra, agrega productos, una foto y un vencimiento, y cierra la compra.
3. Fuerza la detención de la aplicación, reinicia el teléfono y vuelve a abrirla.
4. Recorre las cinco pestañas.

**Resultado esperado:** la aplicación abre sin conexión y conserva la compra, la foto, el vencimiento y los ajustes. Las funciones que requieren internet informan que no están disponibles.

### NAT-03 — Actualización y respaldo
**Estado:** Pendiente de certificación manual.

1. Exporta una copia desde **Ajustes → Copia de seguridad → Sacar copia de seguridad**.
2. Instala encima un APK posterior firmado con la misma clave.
3. Restaura en Android una copia exportada desde la web pegando su JSON.
4. Intenta restaurar un JSON incompleto.
5. Exporta desde Android y restaura esa copia en la web.

**Resultado esperado:** la actualización conserva los datos. Los respaldos son compatibles en ambos sentidos y no contienen la clave de IA. El JSON incompleto se rechaza sin cambiar los datos.

### NAT-04 — Permisos y teclado
**Estado:** Pendiente de certificación manual.

1. Concede, revoca y vuelve a conceder cámara, micrófono y notificaciones desde Android.
2. Abre el registro de productos, la edición, la comparación, el cierre de compra y Ajustes.
3. En cada uno, enfoca un campo, abre y cierra el teclado y usa el botón Atrás de Android.
4. Escribe rápidamente «Café con azúcar» diez veces, incluso justo después de abrir la comparación manual.

**Resultado esperado:** MercApp respeta el estado actual de cada permiso. El campo, los botones de cierre y las acciones de confirmación quedan visibles o accesibles desplazando el contenido. Atrás cierra el teclado o el modal sin perder datos guardados. El texto escrito se conserva completo.

### NAT-05 — Borrado de datos
**Estado:** Pendiente de certificación manual.

1. Guarda una copia de los datos de prueba.
2. En **Ajustes → Zona de peligro**, toca **Borrar todos los datos** y cancela.
3. Repite y confirma.
4. Reinicia la aplicación.

**Resultado esperado:** cancelar conserva todo. Confirmar elimina compras, ajustes, planificación y clave de IA, y cancela los recordatorios.

## Cómo continuar las pruebas manuales

1. Empieza por **NAT-01** y **NAT-02** en el APK integrado. Después ejecuta los casos que requieren permisos y los que dependen de IA.
2. Copia la siguiente tabla a un registro separado para cada dispositivo y versión. Deja este documento como plantilla o actualiza el estado de cada caso únicamente después de ejecutarlo.
3. Usa **Aprobado** solo si todos los pasos cumplen el resultado esperado. Usa **Fallido** si alguno no lo cumple y **Bloqueado** si falta un dispositivo, permiso, dato o servicio. Los casos no ejecutados siguen **Pendientes de certificación manual**.
4. Para cada fallo, registra los pasos exactos, el resultado obtenido, la severidad y una captura sin datos personales ni credenciales. Puedes continuar con otros casos que no dependan de ese fallo.
5. Después de corregir un fallo, repite el caso completo y los casos relacionados en la nueva versión.
6. Al cambiar de dispositivo, plataforma o versión candidata, abre un registro nuevo. Certifica cada plataforma por separado.
7. Al terminar, restaura o elimina los datos de prueba según lo necesites.

| Caso | Estado | Fecha y hora | Responsable | Commit y versión | Dispositivo y plataforma | Resultado y evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| NAT-01 | Pendiente de certificación manual | | | | | |
