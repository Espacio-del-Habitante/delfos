# Auditoría MercApp — estabilización

Fecha: 2026-12-24. Rama: `cursor/mercapp-stabilization-7303`. Base: `main` en `853610c`.

El respaldo original `mercapp-backup-2026-12-05.json` no estaba en el workspace ni en el repositorio. Los totales reportados sí se contrastaron con el código. La reconstrucción numérica está en `fixtures/mercapp-backup-2026-12-05.reconstruction.json` (35 ítems, ticket 651960, detalle 532673). No sustituye el archivo real.

## Causas raíz de los descuadres observados

| Observación | Causa confirmada |
|---|---|
| Historial 759636 vs stats 638938 (diff 120698) | Historial y gasto pagado usaban `ticketTotal`. Categorías sumaban `item.amount`. 651960+107676=759636 y 532673+106265=638938. 119287+1411=120698. |
| Ticket 651960 vs detalle 532673 | El cierre guardaba la factura aunque el carrito no cuadrara. El hueco no se mostraba como cifra propia. |
| Factura física 651963 vs backup 651960 | Compatible con redondeo al reabrir un ítem y recalcular `round(rate × qty)` sin edición. |
| Ticket de prueba 107676 vs categorías 106265 | Misma doble fuente de verdad. |
| 1530 kg | `formatQty` mostraba `1.530 kg`. La cantidad no se marcaba de forma visible en el carrito. |
| Fresas → proteína, aceite → bebida | `categorizeProduct` usaba substring: `res` en `fresas`, `te` en `aceite`. |
| Champiñones | Caían en `otros` por falta de keyword. |
| Canasta habitual con un mes | `idealMonthlyMarket` publicaba estimación con un solo mes. |

Parte del hueco histórico también puede venir de captura: ítems sin precio, precio unitario guardado como total, o productos no registrados. El código no reescribe esos viajes.

## Hallazgos

### P0 — Integridad

1. **Dos totales sin declarar la fuente.** Solución: gasto pagado = factura si existe; detalle y hueco visibles; el hueco no se reparte. En stats, las diferencias se suman en valor absoluto para que un hueco positivo y uno negativo no se cancelen.
2. **Parser destruía la coma decimal y leía `kg` como miles.** Solución: coma entre dígitos = decimal; `mil` con límite de palabra.
3. **Precio “el kilo” / “cada una” / “cada kilo” se guardaba como total.** Solución: precio unitario × cantidad, con conversión g→kg y ml→lt.
4. **1530 kg se leía como 1.530 kg.** Solución: mostrar `1530 kg`, marcar `revisar cantidad`, y al aceptar 1,53 kg conservar el total pagado.
5. **Repetir un producto sumaba cantidad y pisaba el monto.** Solución: sumar ambos montos cuando los dos existen. Unidades distintas no se fusionan.
6. **Reabrir el ítem podía cambiar el total por redondeo.** Solución: abrir en modo total y conservar el monto si no cambió cantidad ni precio.
7. **Restore web sin confirmación e hidratación que podía persistir vacío.** Solución: confirmar restore; si la lectura falla, no persistir el estado vacío.
8. **Doble cierre podía duplicar historial de precios.** Solución: candado de cierre y un punto de precio por `tripId`.
9. **Frases `papa 2 8000` guardaban precio 0; `8000 papa` se volvía cantidad 8000.** Solución: miles con espacio solo en grupos de tres dígitos; cantidades sueltas mayores a 48 no se toman como unidades.
10. **Confirmar “precio por kilo” en gramos multiplicaba por 750.** Solución: `lineFromSpokenUnitPrice`.

### P1 — Funcionalidad

11. Categorías por palabra completa; fresas, aceite y champiñones.
12. Presupuesto de la compra editable en el encabezado. El exceso se muestra en pesos. Presupuesto mensual separado.
13. Compras de prueba y anuladas se marcan sin borrarlas. Stats y historial de precios las excluye.
14. Meses agrupados en `America/Bogota`.
15. Frases con `por` en peso o varias unidades piden confirmación. En gramos, la opción es “Era el kilo”.
16. Modelo opcional de presentación: `packQty` / `packUnit`. El precio histórico se normaliza a kg o lt cuando hay contenido de empaque.
17. Correcciones de cantidad recalculan el total con el precio unitario de la línea. “Cambia el queso por otra marca” no inventa la marca.

### P2 — Experiencia

18. Donut y barras dejaron de venir ambos encendidos. El centro del donut dice “Detalle”.
19. Canasta ideal exige 3 meses.
20. Historial muestra el estado en español.
21. Queda solape preexistente de la barra inferior sobre la última tarjeta del carrito.

## Archivos modificados

Dominio: `money.ts`, `dates.ts`, `cartLine.ts`, `parseUtterance.ts`, `categories.ts`, `units.ts`, `stats.ts`.
Servicios: `store.ts`, `syncDelfos.ts`.
UI: Mercado, checkout, edición de ítem, historial, stats, ajustes.
Checks: `mission.check.mjs`, `store.integration.check.mjs`, `parseUtterance.check.mjs`.

## Riesgos pendientes

- No se importó el JSON real del 5 de diciembre. TC-06 de ese archivo queda bloqueado.
- No hay emulador Android/iOS. La UI se verificó en web.
- `expo lint` no estaba configurado; al ejecutarlo instaló ESLint y reportó errores preexistentes. Esa instalación se revirtió.
- Promociones no tienen modelo propio: se registra el importe pagado.
- No se recategorizan solos los productos históricos mal clasificados.
- El cierre no bloquea una línea marcada para revisión; el carrito pide revisarla y el checkout advierte cantidades como 1530 kg.
- El parser no cubre todo el español de plaza.
