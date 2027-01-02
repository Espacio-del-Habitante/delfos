# Arquitectura de IA

Ninguna pantalla llama a un modelo. El único cliente HTTP de LLM es `services/aiComplete.ts`.

## Proveedores

`services/aiSettings.ts` describe local (Ollama), Gemini y compatible (OpenAI, OpenRouter, Groq). Ajustes elige proveedor, URL y modelo. `completeJson` arma la petición.

- Timeout: 8 s para texto y 20 s para imágenes. La propuesta de mercado limita además la espera a 10 s.
- Un reintento si falla la red o el servidor. No reintenta una clave faltante, un HTTP 4xx ni un timeout.
- Las imágenes JPEG, PNG y WebP se envían en el formato de cada proveedor.
- La clave va en SecureStore. Gemini la manda en `x-goog-api-key`, no en la URL.
- Si la IA falla, recetas y búsqueda siguen con el resultado local o crudo.

## Prompts

Registro: `domain/aiPrompts.ts`.

| Id | Versión | Uso | Validación |
| --- | --- | --- | --- |
| `recipes` | 1 | Recetas del carrito | `parseRecipesJson` |
| `price-cards` | 1 | Tarjetas de precio | `parseSearchCardsJson` |
| `market-proposal` | 2 | Elección o propuesta de comidas para el mercado | `parseMarketProposal` |
| `product-photo` | 2 | Lectura de producto, presentación y precio | `parseProductExtraction` |
| `structured-recipes` | 1 | Recetas con porciones e ingredientes exactos | `parseStructuredRecipes` |
| `product-entry` | 1 | Respaldo opcional para una frase de producto dudosa | `parseEntryJson` |
| `receipt` | 1 | Lectura de factura para conciliar la compra | `parseReceipt` |

La interpretación de productos es local (`parseUtterance`). Solo en entradas dudosas, y a pedido del usuario, `product-entry` propone otra lectura que vuelve a revisión. La lectura de factura (`receipt`, espera de 45 s) es opcional al cerrar: `domain/receiptReconciliation.ts` valida y compara, y cada corrección requiere aceptación del usuario.

Los totales, el presupuesto y el redondeo a peso se calculan en `domain/money.ts` y `domain/stats.ts`. El modelo no escribe esos números en la compra.

## Contratos de planificación

- **Propuesta:** entrada con el perfil alimentario reducido por `profileForAi`, los momentos del día, cuántas comidas elegir por momento, comidas e ingredientes compatibles, despensa y nombres de compras habituales. Salida: `meals`, cada una con `slot` y el `id` de una comida conocida, o con `slot`, `title` e `ingredients` (solo nombres). El dominio excluye comidas incompatibles, rechaza duplicados, ingredientes desconocidos y respuestas que dejen un momento sin cubrir, y completa con comidas locales hasta la variedad elegida. Ignora cantidades y precios del modelo: las cantidades salen de las porciones y los precios de compras cerradas.
- **Foto:** entrada con una imagen. Salida: `name`, `brand`, `price`, `content`, `unit`, `contentBasis`, `packCount` y `ambiguousPromotion`. Un dato no visible debe ser `null`. El usuario revisa y completa los campos antes de comparar. Las promociones ambiguas requieren confirmación.
- **Recetas:** entrada con perfil, alimentos disponibles, porciones y alimento opcional. Salida con nombre, porciones, minutos, ingredientes con cantidad, unidad y estado, pasos y momentos de comida. Las calorías se calculan con `domain/nutritionData.ts`.

Si la respuesta es inválida o el proveedor falla, no se guarda esa respuesta. La interfaz informa el error y ofrece una alternativa local o manual. Al proveedor solo se envían las preferencias alimentarias necesarias para la consulta, sin identificadores del usuario.

Pruebas: `src/services/aiComplete.contract.check.mjs` y los checks de `marketProposal`, `compareProducts` y `meals`.

## Cómo agregar un proveedor

1. Sumar el proveedor en `aiSettings.ts`.
2. Enseñar a `completeJson` a llamarlo y a devolver solo el texto JSON.
3. No cambiar pantallas ni prompts.
4. La clave sigue entrando por Ajustes y SecureStore.

## Observabilidad de uso

`completeJson` registra cada llamada en `services/aiUsage.ts`. Las reglas de cálculo están en `domain/aiUsage.ts`. Quien llama indica la función con `{ feature }`; sin ella queda como `otra`.

Cada registro guarda hora, función, proveedor, modelo, id de la compra abierta, solicitudes HTTP enviadas, reintentos, latencia total, tokens de entrada y salida, costo estimado y códigos de error (`http_503`, `timeout`, `offline`, `sin_clave`, `imagen_invalida`, `respuesta_invalida`, `red`, `desconocido`). Una llamada rechazada antes de enviarse cuenta cero solicitudes. Los errores que detecta después cada servicio, como un JSON sin recetas válidas, no aparecen aquí.

- Tokens: Gemini `usageMetadata` (los tokens de razonamiento se suman a la salida), compatible `usage`, Ollama `prompt_eval_count` y `eval_count`.
- Privacidad: solo se copian campos permitidos. No se guardan claves, URL, prompts, respuestas, fotos ni mensajes de error. Si el nombre del modelo parece una clave, se guarda `desconocido`.
- Persistencia: AsyncStorage `demeter_ai_usage_v1`, últimas 300 llamadas. No entra en el respaldo y se elimina al borrar todos los datos. Un fallo al registrar no afecta la llamada.
- Ajustes muestra el resumen total, por función, por modelo y de la compra en curso.

### Tarifas de referencia

USD por millón de tokens, tomadas del informe de la prueba de campo del 29/12/2026. Cambio fijo: $3.416 COP por dólar.

| Modelo | Entrada | Salida |
| --- | --- | --- |
| `gemini-2.5-flash-lite` | 0,10 | 0,40 |
| `gemini-3.5-flash-lite` | 0,30 | 2,50 |

El costo es desconocido si el modelo no está en la tabla o faltan tokens. La estimación ignora niveles gratuitos, caché y descuentos. Para actualizarla se edita `AI_RATES`; los registros anteriores conservan el costo calculado en su momento.

Prueba: `src/services/aiUsage.check.mjs`.

## Evolución: clave propia y suscripción con IA administrada

Esta sección describe un camino posible. MercApp no tiene pagos, cuentas ni suscripciones.

Las pantallas y los servicios solo conocen `completeJson(ai, prompt, image, { feature })`. Esa frontera permite dos modalidades sin tocar pantallas, prompts ni validaciones:

- **Clave propia (BYOK).** Es el modo actual. La persona elige proveedor y modelo, y su clave vive en SecureStore. El registro de uso le da visibilidad del gasto.
- **Suscripción con IA administrada.** Se agregaría un proveedor en `aiSettings.ts` y su rama en `completeJson`, apuntando a un backend de MercApp. Ese backend guarda la clave del proveedor real, autentica al usuario, verifica el plan y aplica cuotas. La clave del proveedor nunca llega al dispositivo.

El mismo formato de registro sirve en ambos modos. En el administrado, el backend llevaría el conteo autoritativo por función y usuario para cuotas y facturación, y el registro local seguiría siendo informativo. Los límites de cuota llegarían como un código de error nuevo y cada función conservaría su alternativa local o manual.
