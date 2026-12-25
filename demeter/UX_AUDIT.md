# Auditoría de experiencia de MercApp

Fecha: 24 de diciembre de 2026 (hora Colombia).

Esta revisión la hicieron agentes de UX/UI, redacción y QA sobre la app web en `http://127.0.0.1:8081`, viewport 390×844. **No hubo pruebas con personas.** Los tiempos y el número de toques salen de una simulación automática. Sirven para comparar el flujo, no para afirmar cómo se comporta un comprador real en el supermercado.

La renovación Bento Verde conserva el verde de MercApp. Mercado muestra el logo compacto, el resumen en tarjetas y el carrito en una superficie compartida. La barra inferior ahora lleva etiqueta.

La revisión visual usó la app web en 390×844 y en 320×568. No hubo pruebas con personas.

## Definition of Done

Una función de MercApp no queda terminada solo porque calcula bien o guarda el dato. También tiene que:

- Decirse en español colombiano claro, sin abreviaturas ni inglés innecesario.
- Poder completarse con una mano, en pocos pasos, con áreas táctiles de al menos 44 px en las acciones principales.
- Mostrar qué pasó y qué puede hacer la persona cuando está vacía, cargando, con error, sin conexión, cerca del presupuesto, pasada del presupuesto o al cerrar la compra.
- Pedir confirmación antes de quitar un producto o anular una compra.
- Dejar el contenido usable por encima de la barra inferior y de los botones flotantes.

## Lenguaje

Se revisaron etiquetas, botones, formularios, errores, avisos, estados vacíos, confirmaciones, números, ajustes, recorrido inicial, recetas y mensajes de la ayuda automática.

| Antes | Después |
|---|---|
| `qty`, `1 und`, `UND` | Cantidad, `1 unidad` |
| `Ítems` | Productos |
| `cerrada` / `abierta` | finalizada / en curso |
| `unitPrice` en pantalla | Precio unitario, kilo, libra, litro |
| `Donut · categorías` | ¿En qué gastaste? |
| `Barras · categorías` | Gasto por categoría |
| `Gadgets` | Personalizar |
| `Precios que se mueven` | Cambios de precio |
| `Mercado ideal mensual` | Tu mercado habitual |
| `Repetir` | Volver a comprar |
| `$12.500 COP` | `$12.500` |
| `Fitness` / `Divertido` / `Excéntrico` | Saludable / Antojos / Para probar |
| `Backup`, `API key`, `Base URL`, `mood`, `IA` | Copia de seguridad, clave de acceso, dirección del servicio, tipo de compra, ayuda automática |
| `Aún no hay cosechas` | Todavía no hay compras guardadas |
| `sin conciliar`, `hueco` | diferencia entre la factura y lo detallado |

También se cambiaron frases del recorrido (`mic`, `el total se mueve solito`), avisos del micrófono y textos de recetas (`bowl`, `express`, `mood`, `Umami`).

Los nombres de producto `Ollama`, `Gemini`, `OpenRouter` y `Groq` se dejaron porque identifican el servicio. La pantalla de ayuda automática sigue siendo técnica: ver propuestas.

## Hallazgos e implementación

Severidad: P0 impide comprar o hace perder plata o datos. P1 confunde o frena una acción frecuente. P2 molesta, pero se puede seguir.

| Pantalla o flujo | Problema | Impacto | Severidad | Solución | Evidencia |
|---|---|---|---|---|---|
| Mercado | Textos en inglés o abreviados: `Ítems`, `und`, `Repetir`, `COP` en cada monto | Quien hace mercado no sabe qué unidad o estado está viendo | P1 | Unidades completas, “Productos”, “Volver a comprar”, montos como `$12.500` | Antes `docs/ux-audit/antes/mercado.png`. Después `docs/ux-audit/despues/mercado.png` |
| Mercado | El dinero restante no se leía de frente. El exceso se mezclaba con el porcentaje | Con una mano y prisa no se sabe si alcanza | P1 | “Te quedan $X”, “Te queda poco: $X” desde 80%, “Te pasaste $X”. El porcentaje queda en entero | `docs/ux-audit/despues/presupuesto-excedido.png` |
| Mercado | Quitar con el gesto lateral borraba sin preguntar. Quitar desde la ficha tampoco confirmaba | Se pierde un producto por un roce | P1 | Confirmación “¿Quitar … del carrito?” en la ficha y en el gesto | La simulación aceptó el diálogo. No quedó captura del diálogo del navegador |
| Mercado | `???` se guardaba como producto | El carrito se ensucia y el total queda incompleto | P1 | Si el nombre no tiene letras, no se agrega y se pide un ejemplo | `docs/ux-audit/despues/error-frase.png` |
| Mercado | “otra vez papa” creaba el producto “vez papa” | Volver a comprar fallaba justo con la frase natural | P1 | “otra vez” repite el producto y recupera cantidad y precio | Comprobado en `parseUtterance.check.mjs` |
| Mercado | El aviso tapaba perfiles, total o la barra de escritura | El aviso ocultaba la acción que acababa de ocurrir | P2 | El aviso queda encima de la barra inferior y debajo del total | `docs/ux-audit/despues/toast-inicio.png` |
| Mercado | Presupuesto de la compra en un área pequeña | Cuesta corregir el tope con el pulgar | P2 | El toque del presupuesto tiene al menos 44 px de alto | Medido en la simulación posterior |
| Cerrar compra | El texto pedía “Cerrar de todas formas” cuando el botón aún decía “Listo, cerrar compra” | En el segundo toque la persona busca un botón que no existe | P1 | El aviso nombra el botón que sí está en pantalla | `docs/ux-audit/despues/cerrar-compra.png` |
| Historial | “ítems”, “cerrada”, “cosechas” | No se entiende que la compra ya quedó guardada | P1 | “productos”, “finalizada”, “Todavía no hay compras guardadas” | Antes `antes/historial.png`. Después `despues/historial.png` |
| Historial | Anular o reactivar no pedía confirmación | Se saca una compra de los números por error | P1 | Confirmación que dice qué deja de contar y que se puede reactivar | Implementado. La simulación no recorrió anular en esta pasada |
| Números | `Gadgets`, `Donut`, `53k`, “sin conciliar”, “igualito” | Las estadísticas no se pueden interpretar | P1 | Títulos en pregunta o frase simple, montos en “mil”, explicación de la diferencia | Antes `antes/numeros.png`. Después `despues/numeros.png` y `despues/numeros-abajo.png` |
| Números | La última tarjeta quedaba bajo la píldora | No se alcanzaba “Cambios de precio” | P1 | Espacio inferior para que el final de la lista quede encima de la barra | `despues/numeros-abajo.png` |
| Ajustes | Backup, OCR, mood, API key, Base URL, JSON | Un comprador no sabe qué tocar ni qué se guarda | P1 | Copia de seguridad, tipo de compra, clave y dirección. Presupuestos con punto de miles | Antes `antes/ajustes.png`. Después `despues/ajustes.png` y `despues/ajustes-abajo.png` |
| Recetas | “card”, “IA lista”, “1 cosa” | Parece un panel técnico, no una idea para cocinar | P2 | “receta”, “ayuda automática”, “producto” | Antes `antes/recetas.png`. Después `despues/recetas.png` |
| Navegación | Botones de 40 px e iconos sin texto | Con una mano y poca luz cuesta acertar | P1 | Iconos de 44 px y etiqueta accesible “Números”. La píldora sigue siendo solo iconos | Ver propuesta |
| Sin conexión | El registro local no avisaba con claridad | Se duda si el producto quedó | P1 | El carrito sigue guardando en el teléfono. El error de red dice que las compras siguen aquí | Simulación sin red: se agregó tomate |
| Todas | Listas y ajustes podían quedar bajo la píldora | El último control no se tocaba | P1 | Espacio inferior en Mercado, Historial, Números, Recetas y Ajustes | Capturas de después |
| Historial y Números | Si la factura no coincide con lo anotado, el historial muestra lo pagado y la dona suma los productos, sin decirlo en la lista | Parece que faltó plata o que un número está mal | P1 | La tarjeta dice “Pagaste X. Los productos suman Y.” El centro de la dona dice “Detallado”. El mes sigue mostrando lo pagado y la diferencia | `docs/ux-audit/despues/historial-diferencia.png` y `docs/ux-audit/despues/numeros-diferencia.png` |

## Visual

Se revisó jerarquía, color, tipo Inter, contraste del total blanco sobre verde, iconos, navegación y recorte.

- El total de la compra sigue siendo el dato más grande. El presupuesto y lo que queda van debajo.
- Las tarjetas y sombras se mantuvieron. No se rediseñó la apariencia.
- En la dona, el total del centro ya no lleva `COP` y las categorías se leen completas.
- Las barras de categoría usan emoji y “mil”, no etiquetas de tres letras.
- La píldora flota sobre el contenido mientras se desplaza. Al llegar al final, la última tarjeta queda visible. Eso es propio de la barra flotante, no un recorte permanente.
- En Historial, las categorías de una compra se desplazan de lado. El tercer chip puede verse cortado a propósito para indicar que hay más.
- En la ficha de producto, las categorías también se desplazan de lado. Se dejó margen al final de la fila.

## Contexto de uso

El flujo principal cabe en: Empezar, tocar +, escribir “papa 8 mil”, corregir tocando el producto, mirar “Te quedan” y tocar “Cerrar compra”.

- Agregar diez productos seguidos tomó 30 interacciones de la simulación: abrir la barra, escribir y enviar. No hace falta un formulario por producto.
- El peso se ve como `1,055 kilos`.
- Corregir cantidad: tocar el producto, cambiar el número, Listo. Cuatro interacciones.
- Sin red, el producto se agregó igual porque el carrito vive en el teléfono.
- Cámara, dictado real y el diálogo nativo de confirmación no se vieron en un teléfono. Esta VM solo tiene la versión web.

## Estados

| Estado | Qué ve la persona | Qué puede hacer |
|---|---|---|
| Vacío, sin compra | “¿Listos para el mercado?” y Empezar | Empezar |
| Vacío, compra abierta | Ideas para esta compra y “Todavía no hay productos” | Tocar + o una idea |
| Cargando | “Cargando…” en Historial y Números | Esperar |
| Con datos | Total, productos, cantidades y precios | Seguir, editar o cerrar |
| Error de frase | “No entendí ese producto…” | Escribir el nombre y el precio |
| Sin conexión | El producto queda en el carrito | Seguir anotando |
| Presupuesto cerca | “Te queda poco: $5.000” | Seguir o cerrar |
| Presupuesto pasado | “Te pasaste $96.976” y barra en alerta | Quitar algo o subir el tope |
| Compra finalizada | Queda en Historial como finalizada | Abrirla o volver a comprar |
| Acción destructiva | Pregunta antes de quitar o anular | Cancelar o confirmar |

Después de cerrar, la app abre de inmediato una compra nueva en cero y ofrece “Volver a comprar”. El aviso de guardado dura poco. Ver propuesta.

## Pruebas de usabilidad simuladas

Archivo: `docs/ux-audit/despues/usability.json`.

Agente UX y agente QA recorrieron los mismos 11 escenarios en la app web. Cada escenario se marcó según lo que apareció en pantalla. **No participaron usuarios humanos.**

| # | Escenario | Toques de la simulación | Tiempo | Resultado | Confusión vista |
|---|---|---|---|---|---|
| 1 | Registrar un mercado sin instrucciones | 1 | 1,3 s | Pasó. Apareció el total y “Te quedan” | Ninguna en la simulación |
| 2 | Diez productos seguidos | 30 | 6,5 s | Pasó. Los 10 nombres quedaron | Ninguna |
| 3 | Producto por peso | 3 | 1,0 s | Pasó. `1,055 kilos` | Ninguna |
| 4 | Corregir cantidad | 4 | 1,8 s | Pasó. Papa quedó en 3 unidades | Ninguna |
| 5 | Ver cuánto queda | 0 extra | 0,4 s | Pasó. “Te quedan $93.024” | Ninguna |
| 6 | Pasarse del presupuesto | 2 | 0,9 s | Pasó. “Te pasaste $96.976” | Ninguna |
| 7 | Eliminar un producto | 3 | 1,5 s | Pasó, con confirmación aceptada por el script | Ninguna |
| 8 | Finalizar la compra | 2 | 1,9 s | Pasó. La compra quedó en Historial | Tras cerrar, la pantalla vuelve a un carrito en cero |
| 9 | Consultar una compra anterior | 2 | 1,5 s | Pasó. Detalle finalizado | Ninguna |
| 10 | Leer las estadísticas del mes | 1 | 1,5 s | Pasó. “¿En qué gastaste?” y total `$104.976` | Con un solo mes no hay curva ni mercado habitual; el texto lo explica |
| 11 | Volver a comprar | 2 | 1,5 s | Pasó. Papa volvió con 3 unidades y `$12.000` | Ninguna |

Estados extra de la misma simulación: presupuesto casi agotado (“Te queda poco: $5.000”), frase `???` rechazada, y registro sin conexión.

Una pasada anterior marcó fallidos los escenarios 1 y 8 porque el texto en pantalla está en mayúsculas (`VAS LLEVANDO`) y la comprobación buscaba otra capitalización. La pantalla sí mostraba el mercado abierto y la compra guardada. La pasada final, ya sin distinguir mayúsculas, quedó en verde.

`npm run check` pasó, incluido TypeScript.

## Propuestas que no se implementaron

Estos cambios tocan la estructura o el flujo. Quedan propuestos, sin aplicar.

1. **Nombres bajo los iconos de la barra.** Hoy la píldora es solo iconos, como pide la arquitectura, para no ocupar la pantalla mientras se compra. Un comprador nuevo puede no saber qué es el tenedor o la gráfica. Propuesta: un ajuste “Mostrar nombres en la barra”, apagado por defecto. No se cambió sin acuerdo porque altera la navegación documentada.
2. **Ayuda automática detrás de “Opciones avanzadas”.** Modelo, dirección y clave no le dicen nada a quien solo quiere anotar el mercado. Propuesta: dejar visible el presupuesto, el tipo de compra y la copia de seguridad, y plegar proveedor, modelos y clave. No se ocultó ahora porque la arquitectura expone esa configuración en Ajustes.
3. **Pantalla de compra guardada.** Al cerrar, hoy se abre enseguida un mercado vacío. Quien acaba de pagar puede pensar que se borró la compra. Propuesta: una confirmación con “Ver esta compra” y “Empezar otra”. Cambia el flujo de cierre, así que no se hizo en esta pasada.

## Qué sigue abierto

- No hay prueba en teléfono real, ni con una mano, ni caminando, ni con luz de supermercado.
- El dictado y la foto de la factura no se ejercieron en nativo.
- Las estadísticas con un solo mes no pueden mostrar tendencia. El texto lo dice; no se inventó una gráfica.
