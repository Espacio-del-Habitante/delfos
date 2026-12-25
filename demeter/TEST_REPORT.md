# Reporte de pruebas MercApp

Comando: `cd demeter && npm run check` → pasó, incluido `tsc --noEmit` y `store.integration.check.mjs`. La misma orden volvió a pasar en la fase de experiencia de uso.
Build web: `npx expo export --platform web` → pasó.
UI: `http://127.0.0.1:8081`, viewport 390×844.

El archivo real `mercapp-backup-2026-12-05.json` no estaba disponible. TC-06 sobre ese archivo queda **bloqueado**. La reconstrucción numérica sí se probó.

QA independiente y review de código reevaluaron los bloqueantes posteriores. Los casos de plata reabiertos quedaron aprobados.

| ID | Descripción | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| TC-01 | Compra por unidad | 80900 | 80900 | Aprobado |
| TC-02 | Peso y redondeo | 127343; 1.055 / 1.53 / 1.095; 1530 g = 1,53 kg | Coincide | Aprobado |
| TC-03 | Compra combinada | 6 ítems, 107676, 107,676%, exceso 7676, proteína 93726, lácteos 13950 | Cálculo coincide. UI mostró $107.676, 6 ítems, 107,676% y presupuesto $100.000 | Aprobado |
| TC-04 | Editar y borrar | 49500 / 124176 / 113226 | Coincide en cálculo y en store | Aprobado |
| TC-05 | Conciliación | pagado 110000, detalle 107676, hueco 2324 | UI: factura $110.000, detalle $107.676, sin conciliar $2.324. Categorías 93726+13950 | Aprobado |
| TC-06 | Backup real | 1 compra, 35 ítems, 651960 / 532673 / 119287 | Archivo real ausente. Reconstrucción con esos totales aprobada; restore no duplica | Bloqueado |
| TC-07 | Tres meses | dic 107676, ene 133100, feb 106000, acumulado 346776, +23,61% / -20,36% | Coincide con `fixtures/tc-07-three-months.json` | Aprobado |
| TC-08 | Precios unitarios | huevos 9,09 / 5,56 / 15,15; pollo -4,17 | Coincide | Aprobado |
| TC-09 | Precio normalizado | 40000/kg vs 38000/kg = -5%; café molido no se mezcla | Coincide | Aprobado |
| TC-10 | Excluir abierta, prueba y anulada | 346776 | Coincide | Aprobado |
| TC-11 | America/Bogota | 04:59:59Z diciembre; 05:00:00Z enero | Coincide | Aprobado |
| TC-12 | Persistencia y recarga | total se conserva; segundo cierre no duplica | Store integration y recarga web conservaron historial. Doble cierre no duplicó priceHistory | Aprobado |
| TC-13 | Límites | qty/precio inválidos rechazados; restore inválido rechazado | Checks de qty, backup y store pasan | Aprobado |
| TC-14 | Lenguaje natural | totales de la tabla | Parser aprobado. Frases con `por` sin “en total” piden confirmación y el total esperado queda como interpretación de “era el total” | Aprobado |
| TC-15 | Ambiguas | pedir confirmación | “10 kilos de carne por 30 mil” y “Compré 10 kilos…” no guardan hasta confirmar. “750 gramos por 32 mil” + “Era el kilo” = 24000 | Aprobado |
| TC-16 | Correcciones | cambiar qty, quitar, descuento | Parser y `revisedLine`: 3 cubetas → 31500, 1 cubeta → 10500, descuento 2000. “Eran tres cubetas” apunta a la línea en cubeta | Aprobado |
| TC-17 | Promociones | registrar importe pagado | Sin motor de promociones. El importe pagado se puede cargar como total | Aprobado con alcance actual |
| TC-18 | Mercado realista | 391700 luego 414100 y volver a 391700 | Cálculo aprobado. El recorrido UI completo de esa lista no se repitió entero | Parcial |

## Casos adicionales

| ID | Descripción | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-01 | `papa 2 8000` | qty 2, amount 8000 | qty 2, amount 8000, pide confirmación | Aprobado |
| QA-02 | `8000 papa` | qty 1, amount 8000 | Coincide | Aprobado |
| QA-03 | 1530 kg visible | no leerse como 1,53 | `1530 kg` y marca de revisión | Aprobado |
| QA-04 | Aceptar 1530 → 1,53 | conservar 18750 | El modo total conserva el monto | Aprobado |
| QA-05 | Presupuesto de la compra | editable a 100000 | UI permitió editarlo | Aprobado |

## Evidencia UI

- Carrito TC-03: `/opt/cursor/artifacts/shots3/03_cart_total.png`
- Líneas: `/opt/cursor/artifacts/shots3/03b_cart_lines.png`
- Gramos por kilo: `/opt/cursor/artifacts/shots3/04b_after_era_el_kilo.png`
- Checkout con hueco: `/opt/cursor/artifacts/shots3/05_checkout_gap.png`
- Historial: `/opt/cursor/artifacts/shots3/06_historial.png`

## Observaciones

- La primera pasada UI usó huevos a $10.500 y obtuvo $95.676. La diferencia de $12.000 es exactamente 2 × ($16.500 − $10.500). La segunda pasada, con los precios de TC-03, dio $107.676.
- Stats de esa sesión web sumó la compra anterior de $97.550 y la de TC-03 cerrada en $110.000: pagado del mes $207.550 y diferencias sin conciliar $4.648.
- TC-06 del archivo original sigue bloqueado.
- TC-18 quedó parcial en UI.
- No hay dispositivo nativo en esta VM.
- En la estabilización, la barra inferior tapaba la última tarjeta. En la fase de experiencia se dejó espacio inferior; al desplazar hasta el final, la última tarjeta de Números queda visible.

## Fase de experiencia de uso

`npm run check` volvió a pasar después de los cambios de lenguaje y usabilidad.

Los 11 escenarios de `UX_AUDIT.md` se recorrieron con una simulación automática en web, viewport 390×844. No hubo usuarios humanos. Resultado: `docs/ux-audit/despues/usability.json`.

| ID | Escenario | Estado |
|---|---|---|
| UX-01 | Registrar un mercado sin instrucciones | Aprobado en simulación |
| UX-02 | Diez productos seguidos | Aprobado en simulación |
| UX-03 | Producto por peso | Aprobado en simulación |
| UX-04 | Corregir cantidad | Aprobado en simulación |
| UX-05 | Ver dinero restante | Aprobado en simulación |
| UX-06 | Pasarse del presupuesto | Aprobado en simulación |
| UX-07 | Eliminar producto con confirmación | Aprobado en simulación |
| UX-08 | Finalizar compra | Aprobado en simulación |
| UX-09 | Consultar compra anterior | Aprobado en simulación |
| UX-10 | Leer estadísticas del mes | Aprobado en simulación |
| UX-11 | Volver a comprar | Aprobado en simulación |

Definition of Done: una función no se da por terminada solo porque funciona. También debe entenderse y poder usarse, según `UX_AUDIT.md`.

## Renovación Bento Verde

`npm run check` volvió a pasar, incluido `theme.check.mjs`.

La UI se recorrió en web, sin personas:

| Caso | Resultado |
|---|---|
| Inicio vacío, perfiles y Empezar | Aprobado |
| Carrito vacío y añadir `papa 8 mil` → `$8.000` | Aprobado |
| Total `$107.676`, presupuesto `$100.000`, 6 productos, exceso `$7.676` | Aprobado |
| Búsqueda en el carrito | Aprobado |
| Editar producto | Aprobado |
| Cerrar compra y verla en Historial | Aprobado |
| 320×568: presupuesto completo, aviso visible, carrito al desplazar | Aprobado |
| 18 productos y total `$22.500.000` | Aprobado |

Capturas: `docs/bento-verde/`.
