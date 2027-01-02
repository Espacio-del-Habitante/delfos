# Modelo de producto y registro en lenguaje natural

## Dónde vive cada parte

| Archivo | Responsabilidad |
| --- | --- |
| `src/domain/parseUtterance.ts` | Parser determinista único. Recibe texto y vocabulario; devuelve intención, producto y dudas. |
| `src/domain/spokenExpiry.ts` | Extrae la fecha de vencimiento dicha en la misma frase. |
| `src/domain/productModel.ts` | Vista explícita de una línea de compra. |
| `src/domain/productIdentity.ts` | Normalización, marcas, variantes, alias confirmados y sugerencias. |
| `src/domain/productEntry.ts` | Reglas puras para llevar la frase al carrito. |
| `src/services/productEntry.ts` | Punto de entrada para las pantallas: `submitEntry`, `resolvePending`, `interpret`. |

Una pantalla nueva debe llamar a `submitEntry` o `interpret` y no duplicar reglas.

## Campos del modelo

`describeProduct(line)` deriva estos campos de los que ya guarda `CartItem`, así que los respaldos anteriores siguen cargando.

| Concepto | Campo | Origen |
| --- | --- | --- |
| Nombre normalizado | `normalizedName` | `name` sin tildes, mayúsculas ni espacios sobrantes |
| Marca y variante | `brand`, `variant` | `CartItem.brand`, `CartItem.variant` |
| Empaques comprados | `packages` | `qty`; en venta a granel vale 1 |
| Unidad de compra | `purchaseUnit` | `unit` |
| Contenido neto por empaque | `netContent` | `packQty`, o `qty` a granel |
| Unidad de contenido | `contentUnit` | `packUnit`, o `unit` a granel |
| Contenido total | `totalContent` | empaques × contenido, en kg, lt o und |
| Precio por empaque | `pricePerPackage` | `amount` / empaques |
| Precio total | `totalPrice` | `amount` |
| Precio comparable | `comparablePrice`, `comparableUnit` | `amount` / contenido total |
| Origen del precio | `priceSource` | `dictado`, `manual`, `historial`, `factura`, `foto`, `ia` |
| Estado del precio | `priceStatus` | `confirmado`, `estimado` (solo `estimatedAmount`) o `pendiente` |

Si el usuario no dijo el peso, `netContent` y `totalContent` quedan en `null`.

## Vocabulario colombiano

Las palabras de empaque se guardan en las unidades existentes:

- **bolsa**: chuspa, chuspita, bolsita, talego, costal, bulto, saco, malla, doypack, sobre.
- **paq**: empaque, paca, paquetico, caja, sixpack, atado, manojo, bandeja, tarro, frasco, pote, rollo, bloque, canasta, barra, tableta, tubo.
- **botella**: garrafa, garrafón, botellón, tetrapak.
- **lata**: latica.
- **cubeta**: panal, cartón, canasta o bandeja cuando se habla de huevos. "Panal" sin huevos se deja como está porque puede ser "pañal".
- **und**: tajada, loncha, presa, pieza, gajo, racimo, mata, astilla.

"Huevo de ajo", "cabeza de ajo" y "diente de ajo" se registran como ajo. "Un par" son 2, "media docena" 6 y "docena" 12.

Los números en palabras admiten "veintiún mil cero cincuenta y tres" (21053), "por ciento veinte mil" (120000) y "uno coma cinco". El punto separa miles y la coma separa decimales. "c/u" equivale a "cada uno".

## Convención de libras y otras medidas

MercApp usa la **libra internacional**:

- `src/domain/units.ts`: 1 lb = 0,453592 kg, con redondeo a tres decimales. La usan el parser, las estadísticas y la canasta.
- `src/domain/food.ts`: 1 lb = 0,45359237 kg. La usan planificación, comparación, inflación personal y `describeProduct`.

En el comercio colombiano la "libra" suele equivaler a 500 g. Con la convención actual, 2 lb son 0,907 kg y el precio por kilo calculado desde una compra en libras queda cerca de 10 % por encima del que daría la libra de 500 g. Se conservó la convención existente porque cambiarla alteraría el historial, la variación de canasta y la inflación de compras ya guardadas. Adoptar 500 g requiere una decisión de producto y una migración explícita.

Otras conversiones del parser: 1 arroba = 25 lb, 1 onza = 28,35 g (redondeada al gramo), 1 cc = 1 ml, "un cuarto de libra" = 0,25 lb. Cuando el precio dicho es "por unidad" sobre gramos o mililitros, se interpreta por kilo o por litro.

## Confirmaciones y borradores

El registro se detiene y pide confirmación cuando:

- el precio puede ser total o unitario;
- aparece un número en medio del nombre;
- se compran más de 24 unidades (salvo huevos);
- hay 10 o más unidades y cada una cuesta menos de $500;
- el precio es menos de la mitad o más del doble del último precio comparable;
- una palabra desconocida se parece a una marca.

Mientras tanto la entrada se guarda como borrador local (`draft` en el estado) y reaparece al reabrir la app. «Cancelar» descarta el borrador sin cambiar el carrito. El borrador no viaja en el respaldo exportado. El catálogo definitivo solo se escribe al cerrar la compra.

La IA es opcional. El botón "Preguntar a la IA" aparece solo en entradas dudosas, con la IA en la nube activada y conexión disponible. Su respuesta se valida y vuelve a revisión.

## Identidad

Solo se corrigen automáticamente los alias confirmados en la prueba de campo, variantes ortográficas conocidas y los alias que el usuario enseñó. La similitud fonética únicamente sugiere. Dos líneas se suman en el carrito solo si coinciden nombre, unidad, presentación, marca y variante.

El vocabulario aprendido vive en `settings.vocabulary` y se edita en Ajustes. En el dictado nativo se envía como `contextualStrings`.

## Vencimiento e identificador

- "leche 4500 vence el 15 de enero", "vence en diez días", "fecha de vencimiento 20/02/2027".
- Cada línea muestra un número corto (`#3`). Sirve para "cambia el número 3 a 2", "#3 a 8000" o "quita el 3". Las compras antiguas usan la posición en el carrito.
