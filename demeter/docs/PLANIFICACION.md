# Planificación, comparación y aprovechamiento de alimentos

Estas funciones amplían las capas existentes de MercApp sin agregar pestañas principales.

| Función | Presentación | Servicios | Dominio |
| --- | --- | --- | --- |
| Proponer mi mercado | `features/mercado/components/MarketProposal.tsx` | `services/marketProposal.ts` | `domain/marketProposal.ts`, `domain/planning.ts` |
| Comparar productos | `features/mercado/components/CompareProducts.tsx` | `services/compareProducts.ts`, `services/pickPhoto.ts` | `domain/compareProducts.ts` |
| Inflación personal | `features/stats/components/PersonalInflation.tsx` | `services/store.ts` | `domain/personalInflation.ts` |
| Recetas y comidas | `features/recipes/components/MealPlanning.tsx` | `services/meals.ts` | `domain/meals.ts`, `domain/nutritionData.ts` |
| Vencimientos | `features/mercado/components/ExpiryPanel.tsx`, `ExpiryItemEditor.tsx` | `services/expiryReminders.ts` | `domain/expiry.ts` |

Las rutas son relativas a `demeter/src/`. Los componentes compartidos están en `shared/planningUi.tsx` y `shared/ui.tsx`. Los textos están en `shared/uiCopy.ts` y `shared/copy/`.

## Persistencia

`demeter_mercado_v1` y el backup versión 1 conservan su formato y agregan `planning`, con versión propia 1: perfil alimentario, propuesta, recetas guardadas, comidas y recordatorios. Los datos anteriores sin este campo se cargan con una planificación vacía. Las compras históricas no se reescriben.

`CartItem` agrega campos opcionales: `estimatedAmount`, `brand` y `expiryBatches`. Una estimación histórica se guarda en `estimatedAmount`; `amount` sigue siendo el precio real. Los lotes de vencimiento permanecen en el producto después de cerrar la compra.

## Reglas de cálculo

- `domain/food.ts` convierte masa (g, kg, lb) y volumen (ml, lt). No convierte masa a volumen sin una equivalencia verificada.
- La comparación distingue el menor precio total del menor precio por unidad comparable.
- La inflación personal usa compras cerradas reales y una canasta mensual fija. Excluye de ambos costos los productos sin precio comparable e informa la cobertura. Es una medición personal.
- Las recetas se escalan desde sus cantidades originales. Las calorías provienen de USDA FoodData Central SR Legacy 2018 y se marcan como parciales si falta algún dato.
- Las alergias, intolerancias y dietas se validan en `foodConflict` para propuestas, sugerencias y recetas.
- Los vencimientos usan la zona horaria del dispositivo. Las notificaciones locales nativas usan `expo-notifications`. En web, los avisos del navegador solo funcionan con la aplicación abierta; los recordatorios visibles dentro de MercApp se mantienen.

## Pruebas

Desde `demeter/`:

```bash
npm run check
npm run check:evolution
```

Para E2E, instala Playwright sin guardarlo como dependencia y levanta la web:

```bash
npm install --no-save playwright-core
npx expo start --web --port 8081
# en otra terminal
npm run e2e:evolution
E2E_ONLY=E01,E07 npm run e2e:evolution
```

Los fixtures están en `demeter/fixtures/evolution/`. Las etiquetas sintéticas se regeneran con `node scripts/make-evolution-labels.mjs`.

Los resultados y la evidencia están en [INFORME_EVOLUCION.md](INFORME_EVOLUCION.md).
