# ADR 0001 — Mantener features, services, domain y shared

## Estado

Aceptada. 2026-12-24.

## Contexto

Se pidió evaluar Clean Architecture con Domain, Application, Infrastructure y Presentation.

## Decisión

MercApp se queda en features + services + domain + shared. El dominio ya es puro. Las pantallas ya no llaman al modelo. Un contenedor de inyección o un caso de uso por botón agregaría archivos sin cambiar el comportamiento.

## Consecuencia

Las mejoras se hacen dentro de estas carpetas: una regla en domain, un efecto en services, la pantalla solo muestra. Si el producto crece a varios clientes o a un backend propio, esta decisión se revisa.
