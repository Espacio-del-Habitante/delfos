# Arquitectura de MercApp

Fuente de verdad del día a día: `docs/ARQUITECTURA.md`. Este documento deja las reglas de dependencia y lo que se decidió no construir.

MercApp es una app local-first pequeña. La estructura vigente es **features + services + domain + shared**. No usa Clean Architecture con casos de uso, ni contenedor de inyección, ni carpetas Domain / Application / Infrastructure / Presentation. Esas capas ceremoniales no aportan en este tamaño. La decisión está en `docs/adr/0001-capas-simples.md`.

## Módulos

```
App.tsx
  └── app/AppRoot.tsx          tabs, BottomNav, AlertHost
        ├── features/*         pantallas y hojas
        ├── services/*         persistencia, voz, HTTP, IA, foto, sync
        ├── domain/*           reglas puras: dinero, fechas, parser, prompts, stats
        └── shared/*           theme, ui, uiCopy, alerts, format
```

## Reglas de dependencia

- `domain/` no importa React Native, AsyncStorage, `fetch` ni un proveedor de IA.
- `features/` pinta y llama servicios o dominio. No hace `fetch` a un modelo.
- `services/` persiste, habla con la red y orquesta IA. No renderiza.
- `shared/` tiene piezas visuales y formato. No guarda el estado de la compra.
- Una feature no importa la pantalla de otra. Lo compartido vive en `shared/`.

## Estado y persistencia

- Un store en `services/store.ts`, clave `demeter_mercado_v1`.
- Historial compatible: el restore acepta el mismo JSON.
- La clave de IA va en SecureStore, no en el backup.

## Cómo agregar una función

1. Si hay una regla de dinero, fecha o texto de producto, ponerla en `domain/` con un check.
2. Si guarda o llama red, ponerla en `services/`.
3. La pantalla solo muestra y llama esa función.
4. El texto visible nuevo, si se repite, va a `shared/uiCopy.ts`.
5. Correr `cd demeter && npm run check`.

## Planificación

La evolución hacia reglas de dominio separadas se hizo dentro de estas mismas capas. Ver `docs/PLANIFICACION.md`.
