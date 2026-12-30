# Changelog MercApp

## Correcciones de la prueba de campo 2026-12-30

- El registro entiende más formas de hablar en Colombia, separa empaques, contenido y precio, y pide confirmación ante dudas, con opción de cancelar. El catálogo solo se escribe al cerrar la compra.
- Marcas y alias aprendidos, categoría Despensa, iconos por producto, vencimiento en la misma frase y número corto por producto.
- Conciliación opcional de la factura al cerrar la compra.
- «Proponer mi mercado» calcula cantidades a partir de comidas y trata el presupuesto como techo.
- Selector de fechas, lotes en unidades de contenido, ajustes de teclado, total fijo en el carrito y supermercado opcional al iniciar.
- Resumen local del uso y costo estimado de la IA en Ajustes.

## Alertas generales y ajustes de arquitectura 2026-12-24

- Hay un solo sistema de alertas para toda la app. El aviso aparece encima de la pantalla, se cierra solo y también con la X.
- Los avisos usan un color sólido, verde o rojo, sin punto ni fondo pastel.
- El total de un mercado y la conciliación de la factura salen de la misma función de dominio. El prompt de precios vive en el registro de prompts, y la respuesta se valida antes de usarla.
- `ProfilePicker` quedó en `shared/`, porque lo usan Mercado y Ajustes.

## Avisos y presupuesto de cada mercado 2026-12-24
- Al empezar un mercado se puede elegir su presupuesto. Ajustes guarda solo el monto sugerido.
- Con el mercado abierto, tocar la tarjeta de presupuesto sigue permitiendo cambiarlo. El cambio se guarda al confirmar o al salir del campo.
- En Mercado, las tarjetas del resumen, la lista del carrito, las ideas y la barra de acciones comparten el mismo margen horizontal.

## Renovación visual Bento Verde 2026-12-24

- Mercado usa el logo compacto, perfiles Fitness, Divertido y Excéntrico, y un resumen en tres tarjetas: total, presupuesto y productos.
- El aviso de presupuesto queda debajo del resumen. El carrito va en una sola superficie. Las ideas del perfil quedan plegadas en «Ideas para tu mercado».
- Colores, radios y sombras salen de `src/shared/theme.ts`. Los textos nuevos de Mercado y de la barra inferior salen de `src/shared/uiCopy.ts`.
- Historial, Estadísticas, Recetas, Ajustes, hojas y avisos usan la misma superficie clara y la barra inferior con etiqueta.

## Experiencia de uso 2026-12-24

- Textos de Mercado, Historial, Números, Recetas y Ajustes en español colombiano: cantidades con unidad completa, compras finalizadas, “Volver a comprar” y montos como `$12.500`.
- El carrito muestra cuánto queda, avisa cuando queda poco y cuando se pasa el presupuesto.
- Quitar un producto o anular una compra pide confirmación.
- Una frase sin nombre de producto ya no se agrega. “otra vez papa” vuelve a comprar papa.
- Los avisos del carrito quedan encima de la barra inferior, sin tapar el total.
- Si la factura no coincide con los productos, Historial lo dice y la dona marca el total como “Detallado”.
- La revisión de lenguaje y usabilidad forma parte de la Definition of Done en `UX_AUDIT.md`.

## Estabilización 2026-12-24

### Correcciones
- El gasto pagado, el detalle del carrito y el hueco de factura se muestran por separado. El hueco no se reparte entre categorías.
- Cantidades con coma decimal y precios “el kilo”, “cada una” y “cada kilo” se interpretan como total de línea.
- En gramos o mililitros, confirmar el precio por kilo o por litro convierte la cantidad antes de multiplicar.
- `1530 kg` se muestra como `1530 kg` y queda marcado para revisión. Aceptar `1,53 kg` conserva el total pagado.
- Frases como `papa 2 8000` ya no guardan precio 0. `8000 papa` vuelve a leerse como precio.
- Frases con `por` en peso o varias unidades piden confirmación.
- Repetir un producto suma cantidades y montos. Unidades distintas no se fusionan.
- Abrir un ítem ya no recalcula el total si no se editó precio ni cantidad.
- Cerrar dos veces no duplica el historial de precios.
- Restore en web pide confirmación. Si falla la lectura local, no se pisa el almacenamiento con datos vacíos.
- Categorías por palabra completa: fresas, aceite y champiñones.
- Fechas de estadísticas en `America/Bogota`.
- Presupuesto de la compra editable. El exceso se muestra en pesos. Presupuesto mensual distinto.
- Compras de prueba o anuladas se conservan y salen de estadísticas, precios y canasta.

### Modelo de datos
Campos opcionales, compatibles con backups versión 1:
- Ítem: `unitPrice`, `packQty`, `packUnit`, `needsReview`.
- Viaje: `excludeFromStats`, `voided`.
- Ajustes: `monthlyBudget`.
- Historial de precio: `packQty`, `packUnit`.

Los viajes históricos no se reescriben. Los campos nuevos solo aplican a capturas nuevas o a marcas explícitas del usuario.

### Estadísticas
- Resumen del mes: pagado, compras, presupuesto, disponible o excedido, mes en curso.
- Diferencia sin conciliar en valor absoluto, visible y sin repartir.
- Un solo gráfico de categorías por defecto.
- Canasta ideal solo con al menos 3 meses.
- Precio comparable usa el contenido del empaque cuando existe.

### Compatibilidad
Backup `version: 1` / `app: mercapp` sigue restaurándose. Los ítems sin los campos nuevos se leen igual. La reconstrucción del 5 de diciembre conserva 1530 kg y las categorías originales.
