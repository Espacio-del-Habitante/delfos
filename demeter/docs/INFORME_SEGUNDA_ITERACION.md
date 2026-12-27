# MercApp — Segunda iteración de experiencia de usuario

## Hallazgos y correcciones

| Área | Resultado |
| --- | --- |
| Vencimientos | Selectores de día, mes y año en formato DD/MM/AAAA, varios lotes, rechazo de fechas inexistentes y aviso para fechas pasadas. |
| Cantidades | El editor de lotes no mostraba la unidad ni la cantidad comprada, y ni la interfaz ni el almacenamiento limitaban la suma. No se pudo confirmar la acción exacta que mostró los huevos como «30 botellas». Ahora los lotes heredan la unidad, muestran su unidad y no pueden superar la compra. Se permite consumo parcial y total sin cantidades negativas. |
| Móvil | Adaptación a áreas seguras y teclado, con confirmación del cierre de compra siempre visible. La pérdida de caracteres al escribir rápido se debía a que la comparación movía el foco al título; ahora conserva el campo activo. |
| Lenguaje natural | «papa 2 kg por 8000 en total» separa nombre, cantidad, unidad y precio. Los precios ambiguos siguen pidiendo confirmación. |
| Comparación e iconos | Formulario inicial simplificado, opciones avanzadas, vista previa del precio comparable y corrección de datos detectados en fotos. Se distinguen menor precio unitario y menor precio total. Los productos muestran foto, icono específico, icono de categoría o icono genérico, en ese orden. |
| Cierre y presupuesto | Establecimiento opcional, formato de moneda al escribir y diferencia de factura más clara. Se pide confirmación si la diferencia alcanza $10.000 o el 3 %; las diferencias pequeñas quedan registradas. El presupuesto usa verde, amarillo desde el 80 % y rojo al superarlo. |
| Estadísticas | Escala monetaria, etiquetas corregidas, filtro «Sin datos suficientes», distinción entre meses completos y mes en curso, y metodología plegada. Se conservaron las fórmulas. |

## Verificación

- `npm run check`: correcto, incluidas pruebas unitarias, integración y TypeScript.
- `scripts/e2e-design.mjs`: 31 de 32 correctas en la ejecución completa. La prueba móvil buscaba un campo que ahora está en «Opciones avanzadas»; se actualizó y pasó al repetirla en 320, 375, 390 y 430 px.
- `scripts/e2e-evolution.mjs`: 29 correctas.
- `scripts/e2e-remediation.mjs`: 32 correctas y 2 bloqueadas: falta el respaldo histórico `mercapp-backup-2026-12-05.json` y no hay dispositivo o emulador nativo.
- El respaldo `demeter/fixtures/mercapp-backup-pruebas-sep-dic-2026.json` reproduce los valores de aceptación: 5 compras, $634.600 de gasto, promedio $126.920 e inflación personal de septiembre a diciembre de +15,47 %.

## APK

APK interno `release` para `arm64-v8a`, con todos los cambios integrados y firma de depuración válida. No se instaló en un dispositivo ni se publicó en tiendas. Ver [ANDROID.md](ANDROID.md).

## Pendientes por gravedad

- **Media:** certificar en dispositivos reales el teclado, los permisos, la persistencia, la cámara y las notificaciones.
- **Media:** cambiar un producto a una unidad incompatible todavía cambia la etiqueta de sus lotes; los lotes antiguos inconsistentes requieren corrección manual.
- **Media:** en Android, los respaldos se exportan y restauran como texto, lo que puede limitar respaldos grandes con fotos.
- **Baja:** las fotos nativas no limitan sus dimensiones.
- **Baja:** revisar permisos adicionales de Android, como `SYSTEM_ALERT_WINDOW`, antes de ampliar la distribución.

## Pruebas manuales

Exporta un respaldo antes de restaurar datos de prueba. Para repetir la aceptación, restaura `demeter/fixtures/mercapp-backup-pruebas-sep-dic-2026.json` y consulta Estadísticas. Los 33 casos adicionales siguen pendientes de certificación manual y están en [PRUEBAS_PENDIENTES.md](PRUEBAS_PENDIENTES.md).

## Archivos modificados en esta iteración

- `demeter/.gitignore`
- `demeter/app.json`
- `demeter/docs/ANDROID.md`
- `demeter/docs/PRUEBAS_PENDIENTES.md`
- `demeter/fixtures/mercapp-backup-pruebas-sep-dic-2026.json`
- `demeter/index.ts`
- `demeter/metro.config.js`
- `demeter/scripts/e2e-design.mjs`
- `demeter/scripts/e2e-evolution.mjs`
- `demeter/scripts/e2e-remediation.mjs`
- `demeter/src/app/AppRoot.tsx`
- `demeter/src/domain/cartLine.ts`
- `demeter/src/domain/compareProducts.check.mjs`
- `demeter/src/domain/expiry.check.mjs`
- `demeter/src/domain/expiry.ts`
- `demeter/src/domain/meals.ts`
- `demeter/src/domain/money.ts`
- `demeter/src/domain/parseUtterance.check.mjs`
- `demeter/src/domain/parseUtterance.ts`
- `demeter/src/domain/planning.ts`
- `demeter/src/domain/productIcons.ts`
- `demeter/src/domain/stats.ts`
- `demeter/src/features/history/screens/HistoryScreen.tsx`
- `demeter/src/features/mercado/components/CheckoutSheet.tsx`
- `demeter/src/features/mercado/components/CompareProducts.tsx`
- `demeter/src/features/mercado/components/ExpiryAddProduct.tsx`
- `demeter/src/features/mercado/components/ExpiryItemEditor.tsx`
- `demeter/src/features/mercado/components/ExpiryPanel.tsx`
- `demeter/src/features/mercado/components/InAppBrowser.tsx`
- `demeter/src/features/mercado/components/ItemEditSheet.tsx`
- `demeter/src/features/mercado/components/MarketProposal.tsx`
- `demeter/src/features/mercado/screens/MercadoScreen.tsx`
- `demeter/src/features/recipes/components/MealPlanning.tsx`
- `demeter/src/features/recipes/components/MealRecipeDetail.tsx`
- `demeter/src/features/recipes/components/MealShopping.tsx`
- `demeter/src/features/recipes/components/RecipeDetailSheet.tsx`
- `demeter/src/features/settings/screens/SettingsScreen.tsx`
- `demeter/src/features/stats/components/ChartGadgets.tsx`
- `demeter/src/features/stats/components/PersonalInflation.tsx`
- `demeter/src/features/stats/screens/StatsScreen.tsx`
- `demeter/src/services/aiComplete.contract.check.mjs`
- `demeter/src/services/aiSettings.ts`
- `demeter/src/services/pickPhoto.ts`
- `demeter/src/services/planning.integration.check.mjs`
- `demeter/src/services/store.integration.check.mjs`
- `demeter/src/services/store.ts`
- `demeter/src/shared/ExpiryEditor.tsx`
- `demeter/src/shared/InfoModal.tsx`
- `demeter/src/shared/ProductIcon.tsx`
- `demeter/src/shared/copy/compare.ts`
- `demeter/src/shared/copy/data.ts`
- `demeter/src/shared/copy/expiry.ts`
- `demeter/src/shared/copy/history.ts`
- `demeter/src/shared/copy/inflation.ts`
- `demeter/src/shared/copy/mercadoForms.ts`
- `demeter/src/shared/copy/settings.ts`
- `demeter/src/shared/format.ts`
- `demeter/src/shared/keyboardInset.ts`
- `demeter/src/shared/modalMotion.tsx`
- `demeter/src/shared/planningUi.tsx`
- `demeter/src/shared/theme.ts`
- `demeter/src/shared/ui.tsx`
- `demeter/src/shared/uiCopy.ts`
