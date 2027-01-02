# Design system de MercApp — Soft Bento

`src/shared/theme.ts` es la única fuente de tokens visuales. Las pantallas y los componentes compartidos leen estos tokens. Los nombres anteriores de `colors`, `space`, `radius`, `shadow` y `type` se conservan como alias compatibles.

## Tokens

| Grupo | Uso |
|---|---|
| `tokens.color` | Colores semánticos: `brand`, `plan`, `compare`, `expiration`, `status`, `text`, `chart`. |
| `colors` | Alias planos: `primary`, `primaryDark`, `bg`, `surface`, `text`, `secondary`, `muted`, `border`, `plan`, `compare`, `expiry`, etc. |
| `typography` | Escala completa: `title`, `section`, `heroAmount`, `amount`, `body`, `label`, `caption`. Los importes usan números tabulares. |
| `type`, `fonts` | Estilos tipográficos heredados y familias Inter. Se cargan Inter 400, 500, 600, 700 y 800 en `App.tsx`. El peso 750 del kit se representa con Inter 700. |
| `space` | `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 20, `xxl` 24, `section` 32. |
| `radius` | `sm` 12, `md` 16, `lg`/`xl` 24, `hero` 28, `pill` 999. |
| `shadow` | `soft`, `card`, `primaryButton`, `planButton`, `floatingNav`, `none`. |
| `layout` | Márgenes de página, navegación, área táctil mínima (44) y botón principal (53). |
| `motion` | Duraciones, escala de pulsación y curvas. |
| `tones` | Combinaciones de fondo y texto para `default`, `brand`, `plan`, `compare`, `expiry`, `soft`, `planSoft`. |
| `chartPalette`, `chartColors` | Paleta categórica de gráficos. |

- Verde `#087646`: marca, acciones principales y presupuesto.
- Violeta `#6135C5`: propuestas personalizadas y planificación.
- Amarillo `#FFDE21`: comparación y precios; siempre con texto oscuro `#3D3420`.
- Coral `#D24E58`: acento de vencimientos sobre blanco. Para texto se usa `#B42335`, que cumple contraste 4,5:1.
- Fondo neutro `#F4F5F4`, superficies blancas, títulos `#55615B`, texto principal `#333C37` y texto secundario `#454F49`.

Los botones principales son píldoras de al menos 53 dp. Los controles tienen áreas táctiles de al menos 44 × 44 dp. Los estados se comunican con texto o símbolos además del color. `useReducedMotion()` de `shared/modalMotion.tsx` permite desactivar desplazamientos y escalas cuando el sistema solicita reducir el movimiento.

Para cambiar un token, edita `tokens` o `typography` en `theme.ts`. Los iconos nativos configurados en `app.json` son archivos estáticos; si cambia la identidad de marca, actualiza también esos recursos.

## Marca, ilustraciones e iconos

`src/shared/assets.tsx` contiene el catálogo tipado `illustrations` y `brandAssets`. Los archivos están en `demeter/assets/`; `assets/catalog.json` conserva el catálogo aprobado.

| Componente | Props | Uso |
|---|---|---|
| `Illustration` | `name: IllustrationName`, `size? = 96`, `decorative? = true`, `alt?`, `style?` | Ilustración 3D con proporción conservada. Es decorativa por defecto; usa `decorative={false}` si aporta información propia. |
| `AccountArt` | `name: AccountIconName`, `size`, `decorative? = true` | Icono 3D local de cuenta y hogar (PNG 320 px con alfa). No sustituye las ilustraciones anteriores. |
| `BrandLogo` | `width? = 156`, `decorative? = false`, `style?` | Logo horizontal aprobado, sobre fondo claro. |
| `BrandIcon` | `size? = 48`, `decorative? = true`, `style?` | Icono aprobado de la mascota. |
| `Icon` (`shared/icons.tsx`) | `name: IconName`, `size?`, `color?`, `accessibilityLabel?`, `strokeWidth?` | Icono SVG centralizado. Sin `accessibilityLabel` queda oculto a lectores de pantalla. |
| `FeedbackIcon` (`shared/feedback.tsx`) | `name: FeedbackName`, `size?`: `toast` (32), `alert` (48), `dialog` (56), `empty` (80); `px?` para un tamaño explícito | Icono 3D de feedback. Decorativo; el mensaje de al lado comunica el estado. `processing` es estático y no reemplaza el indicador animado. |

Las imágenes usan WebP; hasta 128 dp se usa la versión de 256 px y por encima la de 512 px. Si la plataforma no admite WebP o la carga falla, se muestra PNG. Las filas de productos conservan sus emojis.

Ilustraciones: `proponer-mercado`, `comparar-productos`, `inflacion-personal`, `recetas`, `vencimientos`, `historial`, `personas`, `duracion`, `preferencias`, `restricciones`, `presupuesto`, `propuesta-lista`.

Para agregar una ilustración, copia sus archivos a `assets/`, registra las rutas estáticas en `illustrations` y actualiza `assets/catalog.json`. Los iconos de la aplicación se derivan del icono aprobado; antes de publicar en tiendas, revisa los requisitos de cada tienda.

## Componentes

`?` indica una prop opcional.

### `src/shared/ui.tsx`

| Componente | Props y uso |
|---|---|
| `Button` | `label`, `onPress`, `variant?`: `primary` (predeterminado), `ghost`, `danger`, `secondary`, `plan`, `compare` (violeta); `disabled?`, `loading?`, `accessibilityLabel?`, `style?`, `wrap?`, `icon?: IconName`. El texto se ajusta en varias líneas. |
| `IconButton` | `onPress`, `accessibilityLabel` obligatorio, `icon?: IconName` o `children`, `selected?`, `disabled?`, `style?`. |
| `Surface` / `SoftCard` | `children`, `tone?: Tone`, `padded?`, `style?`. Son el mismo componente. Sin `padded` no añade padding, para conservar los usos anteriores. |
| `Input` | Props de `TextInput` e `inputRef?`. |
| `Money` | `value: number \| null \| undefined`, `size?`: `hero`, `amount` (predeterminado), `body`; `tone?`, `unit?`, `decimal?`, `style?`. Usa el mismo `tone` que la superficie que lo contiene. |
| `ProgressBar` | `value` de 0 a 100, `tone?`: `brand`, `plan`, `compare`, `danger`, `hero`; `accessibilityLabel?`, `style?`. `hero` es para fondos verdes. |
| `BudgetSummary` | `spent`, `budget?`, `label?`, `illustration?`, `onPress?`, `children?`, `style?`. Muestra gasto, presupuesto, disponible o exceso y progreso. |
| `ProductRow` | `icon` (emoji), `name`, `meta`, `amount` (texto formateado), `missing?`, `edge?`: `only`, `first`, `middle`, `last`; `onPress?`, `trailing?`. |
| `PriceChange` | `current`, `previous`, `unit?`, `showDifference? = true`, `style?`. Recibe precios comparables normalizados a la misma unidad. Si falta un precio comparable, lo indica. |
| `Chart` | `data: ChartDatum[]`, `title`, `formatValue? = formatCop`, `onSelect?`, `selectedId?`, `style?`. Cada dato: `{ id, label, value, color?, detail? }`. Barras horizontales con valores exactos. |
| `SectionHeader` | `title`, `subtitle?`, `action?`, `onAction?`, `style?`. |
| `EmptyState` | `title`, `text`, `icon?` (emoji), `illustration?`, `feedback?`, `action?`. Si se indica `illustration`, se muestra esa imagen. `feedback` usa un icono 3D de 80 dp. |
| Existentes | `BentoGrid`, `SummaryCard`, `BudgetCard`, `ProductCountCard`, `BudgetIndicator`, `ProductList`, `ProfileSelector`, `ExpandableSection` conservan sus APIs. |

### `src/shared/planningUi.tsx`

| Componente | Props y uso |
|---|---|
| `Stepper` | `step` (desde 0), `total`, `title`, `description?`, `illustration?`, `children`, `onBack?`, `onNext?`, `nextLabel?`, `nextDisabled?`, `loading?`, `footer?`. Renderiza el contenido de un paso; colócalo dentro de `FeaturePage` para tener modal, scroll y safe areas. |
| `Choice` | `label`, `selected`, `onPress`, `icon?`, `description?`, `multiple?`, `compact?`, `disabled?`, `accessibilityLabel?`, `variant?`: `default` o `row`, `tone?`: `brand`, `plan`, `expiry`. Usa `variant="row"` en onboarding y steppers. |
| `FormField` / `Field` | `label`, `value`, `onChangeText`, `placeholder?`, `numeric?`, `accessibilityLabel?`, `multiline?`, `error?`, `hint?`, `keyboardType?`, `inputRef?`. Son el mismo componente. |
| `StepProgress` | `step` (desde 0), `total`, `tone?`: `plan` (predeterminado) o `brand`. |
| `FeaturePage` | `visible`, `title`, `onClose`, `onBack?`, `wide?`, `scrollKey?`, `children`, `footer?`. |
| Otros | `Notice`, `Loading`, `confirmPlanning`, `useStoreTick`, `planningStyles`. |

### Navegación y modales

| Componente | Archivo y props |
|---|---|
| `FloatingTabBar` / `BottomNav` / `BottomNavigation` | `shared/BottomNav.tsx`: `active: BottomNavId`, `onChange(id)`. Cápsula flotante con iconos y nombres accesibles. Usa `contentBottomPad(insets.bottom)` para el padding inferior de listas y `floatingDockBottom(insets.bottom)` para acciones flotantes. |
| `Dialog` / `InfoModal` | `shared/InfoModal.tsx`: `visible`, `title`, `body?`, `confirmLabel?`, `onClose`, `onConfirm?`, `cancelLabel?`, `destructive?`, `icon?`, `children?`. Si hay `icon`, la ilustración 3D flota centrada sobre el borde superior: 80 dp bajo 360 dp de ancho o 640 dp de alto, 96 dp en el resto, con un 40 % fuera de la tarjeta. Sin `icon`, el diálogo conserva el diseño compacto. Los formularios y selectores usan `BottomSheet` y no este patrón. Si se pasa `onConfirm`, quien lo llama decide cuándo cerrar. |
| `BottomSheet` | `shared/InfoModal.tsx`: `visible`, `title`, `onClose`, `children`, `footer?`. |
| `MotionModal` | `shared/modalMotion.tsx`: `visible`, `onRequestClose`, `children`, `kind?`: `sheet`, `dialog`, `page`; `transparent?`. |
| `AlertHost` | `shared/AlertHost.tsx`, sin props. Muestra avisos mediante `showAlert(message, tone)`. |
| `ProfilePicker` | `shared/ProfilePicker.tsx`: `value`, `onChange`, `compact?`. |
| `ExpiryEditor` | `shared/ExpiryEditor.tsx`: `value: ExpiryBatch[]`, `onChange`. |

## Ejemplos

```tsx
import { BudgetSummary, Button, ProductList, ProductRow, SectionHeader } from '../../shared/ui';
import { Choice, Stepper } from '../../shared/planningUi';

<BudgetSummary spent={53750} budget={100000} illustration="proponer-mercado" />

<SectionHeader title="En tu carrito" action="Añadir" onAction={add} />
<ProductList>
  <ProductRow icon="🍚" name="Arroz" meta="1 paquete" amount="$23.000" edge="only" />
</ProductList>

<Stepper
  step={0}
  total={3}
  title="¿Para cuántas personas?"
  illustration="personas"
  onBack={back}
  onNext={next}
>
  <Choice variant="row" label="Dos personas" selected={selected} onPress={select} />
</Stepper>

<Button label="Comparar productos" variant="compare" onPress={compare} />
```

## Textos y formatos

- `src/shared/uiCopy.ts`: textos comunes en `uiCopy`, incluidos `uiCopy.common`. Los textos por área están en `src/shared/copy/` y se exponen desde `uiCopy.ts`; las pantallas también pueden importarlos directamente de su archivo.
- `src/shared/format.ts`: `formatCop`, `formatCopDecimal`, `formatCompareNumber`, `formatCompareQty`, `formatUnit`, `formatQty`, `formatPct`, `formatPercent`, `formatPlural`, `formatDate` y `formatMonth`.
- `formatPercent(53.75)` devuelve `53,75 %`. `formatPct` conserva el formato compacto anterior para las pantallas existentes.
- `formatDate` usa America/Bogota y conserva el día de las fechas `YYYY-MM-DD`. Las fechas editables de vencimiento siguen usando `formatExpiryDate` de `domain/expiry.ts`.

## Cómo agregar un componente

1. Si ya existe uno con el mismo propósito, reutilizarlo.
2. Si es visual y lo usan dos pantallas, ponerlo en `shared/`.
3. Leer color, espacio, tipografía, sombra, radio y movimiento desde `theme.ts`.
4. El texto repetido va a `uiCopy.ts` y el formato a `format.ts`.

## Verificación

Desde `demeter/`:

```bash
npx tsc --noEmit
node src/shared/theme.check.mjs
node --experimental-strip-types --import ./scripts/register-ts.mjs src/shared/format.check.mjs
```
