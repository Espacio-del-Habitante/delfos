# ADR 0002 — Alertas globales

## Estado

Aceptada. 2026-12-24.

## Contexto

Cada pantalla tenía su propio aviso. Unos empujaban el contenido y otros quedaban dentro de una sola vista.

## Decisión

`showAlert` publica un aviso y `AlertHost`, montado en `AppRoot`, lo pinta encima de toda la app. Se cierra a los 3,2 s o con la X. Un aviso nuevo reemplaza al anterior.

## Consecuencia

Mercado, Recetas y Ajustes ya no guardan el aviso en estado local. El historial sigue usando el diálogo de confirmación del sistema para acciones destructivas.
