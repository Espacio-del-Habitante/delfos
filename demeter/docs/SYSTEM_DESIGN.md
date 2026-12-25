# System design de MercApp

## Componentes

```
Pantalla  →  service  →  domain
                │
                ├── AsyncStorage (demeter_mercado_v1)
                ├── SecureStore (clave de IA)
                └── HTTP: Ollama, Gemini, compatible, búsqueda, Delfos
```

`AlertHost` vive en `AppRoot`, encima de las pestañas. Cualquier pantalla llama `showAlert`.

## Flujos

### Agregar un producto

1. Mercado recibe texto o voz.
2. `domain/parseUtterance` interpreta nombre, cantidad y precio. El modelo no calcula el total.
3. `store` guarda la línea y avisa con `showAlert`.

### Cerrar la compra

1. Checkout guarda el mercado. No sincroniza.
2. El total de líneas y el hueco de la factura salen de `domain/stats.tripReconcile`.

### Recetas

1. Recetas llama `services/recipes.proposeRecipes`.
2. Si la IA está lista, el service usa `completeJson` y el prompt `recipes`.
3. `parseRecipesJson` valida la respuesta. Si falla, se usan ideas locales y un aviso.

### Precios

1. La búsqueda junta resultados.
2. Si hay IA, usa el prompt `price-cards`.
3. `parseSearchCardsJson` descarta una respuesta que no sea JSON de tarjetas.

## Integraciones

| Integración | Dónde | Notas |
| --- | --- | --- |
| AsyncStorage | `services/store.ts` | Datos de la compra |
| SecureStore | `services/secureSecrets.ts` | Clave BYOK |
| LLM | `services/aiComplete.ts` | Único cliente HTTP de modelos |
| Búsqueda | `services/webSearch.ts`, `priceSearch.ts` | Sin clave en la pantalla |
| Delfos | `services/syncDelfos.ts` | Apagado en v1 de tienda |
