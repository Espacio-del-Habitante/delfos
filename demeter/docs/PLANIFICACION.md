# Planificación, comparación y aprovechamiento de alimentos

Estas funciones amplían las capas existentes de MercApp sin agregar pestañas principales.

| Función | Presentación | Servicios | Dominio |
| --- | --- | --- | --- |
| Proponer mi mercado | `features/mercado/components/MarketProposal.tsx`, `MarketProposalPlan.tsx` | `services/marketProposal.ts` | `domain/marketProposal.ts`, `domain/proposalCatalog.ts`, `domain/proposalPlan.ts`, `domain/planning.ts` |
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
- Las cantidades de los lotes se guardan siempre en la unidad de compra. Si cada empaque trae varias unidades (`packQty`/`packUnit`), la interfaz las muestra y edita en unidades de contenido. Al cambiar de unidad se convierten directamente o a través del contenido del empaque; sin equivalencia, el formulario pide decidir y el store conserva la proporción de la compra.

### Proponer mi mercado

- Hay dos modalidades. El mercado planificado parte de comidas: personas, días, momentos del día (desayuno, almuerzo, cena, adicional), preferencias, variedad (2, 4 o 6 almuerzos y cenas distintos) y despensa opcional, que puede tomar lotes vigentes de vencimientos. El mercado habitual parte de productos comprados en al menos dos mercados cerrados; si el historial no alcanza, usa el plan de comidas y marca las cantidades como estimación.
- Las comidas combinan el catálogo de `proposalCatalog.ts`, `LOCAL_RECIPES` de `meals.ts` y recetas guardadas cuyos ingredientes se reconocen. La necesidad de cada ingrediente es porción × personas × veces, menos la despensa, y se convierte a una presentación comercial.
- La variedad fija cuántas comidas distintas se eligen al inicio. Si el periodo pasa de 7 días, ninguna comida ni el mismo alimento principal se repite más de `ceil(días / 7)` veces cuando hay otra comida compatible. El exceso se mueve a otra comida, aunque eso sume comidas por encima de la variedad elegida, y las cantidades se recalculan desde ese plan. Con historial recurrente, si un empaque supera en 25 % la cantidad habitual del horizonte, también se replanifican las comidas de origen.
- El hábito de compra registra frecuencia, cantidad mediana, intervalo, último precio, rango de cantidades y precios, y confianza. Una compra atípica no mueve la mediana. La frecuencia no se trata como consumo. Sin dos mercados y tres productos recurrentes, no se inventan precios y no se exigen tres meses de historial.
- Si el periodo supera 7 días, los perecederos se agrupan aparte y se puede llevar al carrito solo lo de la primera semana.
- Precios: histórico (misma presentación, hasta 90 días), estimado (antiguo, otra presentación, producto parecido o equivalencia, con rango cuando hay varios) o pendiente. El total estimado y la confirmación de presupuesto exigen precio en todos los productos.
- El presupuesto es solo un techo. Si el perfil no trae presupuesto y el periodo es de 28 días o más, se usa el presupuesto mensual prorrateado. Si se supera, se sugieren cambios de ingrediente o presentación con precio conocido. El subtotal conocido se separa de los productos sin precio. No se quitan productos ni se cambian cantidades en silencio.
- Se guardan los campos opcionales `proposal.plan` y `items[].usage`. Las propuestas anteriores cargan sin ellos. Al carrito viajan `estimatedAmount` y, en empaques, `packQty` y `packUnit`.
- Pruebas: `src/domain/proposalScenario.check.mjs`, `src/domain/proposalEngine.check.mjs`, `src/services/proposalScenario.check.mjs` y `node scripts/e2e-field-proposal.mjs`.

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
