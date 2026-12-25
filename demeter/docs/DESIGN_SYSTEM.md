# Design system de MercApp

Los valores viven en `src/shared/theme.ts`. Las pantallas leen tokens, no hex sueltos. `theme.check.mjs` ancla los colores Bento Verde.

## Tokens

- Color: `primary`, `primaryDark`, `bg`, `surface`, `text`, `muted`, `border`, `danger`, `onPrimary`.
- Espacio: `space.xs` a `space.xl`.
- Radio: `radius.sm` a `radius.pill`.
- Sombra: `shadow.soft` y `shadow.card`.
- Tipo: Inter 400, 600, 700 y 800 en `type`.
- Toque: botones e iconos de al menos 44 px. La X de la alerta mide 44.

No hay breakpoints de escritorio. Mercado compacta el resumen cuando el alto baja de 700.

## Componentes

En `shared/ui.tsx`: Button, IconButton, Input, SoftCard, EmptyState, SummaryCard, BudgetCard, BudgetIndicator, ProductRow, ProfileSelector.

En `shared/`: ProfilePicker, AlertHost, BottomNav, InfoModal.

Una alerta usa `primaryDark` o `danger`, texto `onPrimary`, sin punto y con X. `showAlert` es la única entrada.

## Cómo agregar un componente

1. Si ya existe uno con el mismo propósito, reutilizarlo.
2. Si es visual y lo usan dos pantallas, ponerlo en `shared/`.
3. Leer color, espacio y radio desde `theme.ts`.
4. El texto repetido va a `uiCopy.ts`.
