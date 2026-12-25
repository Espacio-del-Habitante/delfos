# Arquitectura de IA

Ninguna pantalla llama a un modelo. El único cliente HTTP de LLM es `services/aiComplete.ts`.

## Proveedores

`services/aiSettings.ts` describe local (Ollama), Gemini y compatible (OpenAI, OpenRouter, Groq). Ajustes elige proveedor, URL y modelo. `completeJson` arma la petición.

- Timeout: 45 s.
- Un reintento si falla la red o el tiempo. No reintenta una clave faltante ni un HTTP 4xx.
- La clave va en SecureStore. Gemini la manda en `x-goog-api-key`, no en la URL.
- Si la IA falla, recetas y búsqueda siguen con el resultado local o crudo.

## Prompts

Registro: `domain/aiPrompts.ts`.

| Id | Versión | Uso | Validación |
| --- | --- | --- | --- |
| `recipes` | 1 | Recetas del carrito | `parseRecipesJson` |
| `price-cards` | 1 | Tarjetas de precio | `parseSearchCardsJson` |

La interpretación de productos es local (`parseUtterance`). No hay prompt de carrito. El OCR de factura no está en esta versión.

Los totales, el presupuesto y el redondeo a peso se calculan en `domain/money.ts` y `domain/stats.ts`. El modelo no escribe esos números en la compra.

## Cómo agregar un proveedor

1. Sumar el proveedor en `aiSettings.ts`.
2. Enseñar a `completeJson` a llamarlo y a devolver solo el texto JSON.
3. No cambiar pantallas ni prompts.
4. La clave sigue entrando por Ajustes y SecureStore.
