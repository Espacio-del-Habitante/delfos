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
| `receipt` | 1 | Lectura de factura para conciliar la compra | `parseReceipt` |

La interpretación de productos es local (`parseUtterance`). No hay prompt de carrito. La lectura de factura (`receipt`, espera de 45 s) es opcional al cerrar: `domain/receiptReconciliation.ts` valida y compara, y cada corrección requiere aceptación del usuario.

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
