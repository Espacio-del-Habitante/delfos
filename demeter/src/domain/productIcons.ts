import { CATEGORIES, categorizeProduct, mergeCategories, type CategoryDef } from './categories';

/** Catálogo local: no requiere red ni IA. */
const PRODUCT_ICONS: [string, string[]][] = [
  ['🧄', ['huevo de ajo', 'cabeza de ajo']],
  ['🥩', ['pepino de res', 'pepino res', 'bola negra', 'pernil', 'espaldilla', 'sobrebarriga', 'muchacho', 'posta', 'ampolleta', 'punta de anca']],
  ['🥐', ['paliqueso', 'palitos con queso', 'palitos de queso', 'acema', 'mogolla', 'pan de bono', 'calado']],
  ['☕', ['sello rojo', 'colcafe', 'nescafe', 'juan valdez', 'aguila roja']],
  ['🍫', ['luker', 'chocolisto', 'corona']],
  ['🍪', ['oreo', 'festival', 'ducales']],
  ['🥚', ['huevo', 'kikes']],
  ['🥔', ['papa', 'papas criollas', 'yuca', 'arracacha', 'name']],
  ['🍠', ['batata', 'camote']],
  ['🍟', ['papas fritas', 'papa frita', 'papitas', 'chips', 'doritos']],
  ['☕', ['cafe', 'tinto', 'capuchino']],
  ['🍵', ['te', 'aromatica']],
  ['🍚', ['arroz']],
  ['🫘', ['seletti', 'frijol', 'frijoles', 'lenteja', 'garbanzo', 'arveja', 'haba']],
  ['🍗', ['pollo', 'pechuga', 'gallina', 'pavo', 'alita']],
  ['🥩', ['carne', 'res', 'lomo', 'cerdo', 'chuleta', 'costilla', 'churrasco']],
  ['🐟', ['pescado', 'tilapia', 'trucha', 'salmon', 'sardina', 'mojarra']],
  ['🥫', ['atun', 'enlatado', 'conserva']],
  ['🦐', ['camaron']],
  ['🥓', ['tocineta', 'tocino', 'jamon', 'mortadela']],
  ['🌭', ['salchicha', 'chorizo', 'salchichon']],
  ['🍔', ['hamburguesa']],
  ['🥛', ['leche', 'kumis', 'colanta', 'alqueria']],
  ['🧀', ['queso', 'quesito', 'mozzarella', 'cuajada', 'parmesano']],
  ['🥣', ['yogur', 'yogurt', 'yogures', 'avena', 'cereal', 'granola']],
  ['🧈', ['mantequilla', 'margarina']],
  ['🍦', ['helado']],
  ['🍌', ['banano', 'banana', 'platano']],
  ['🍎', ['manzana']],
  ['🍊', ['naranja', 'mandarina']],
  ['🍋', ['limon', 'lima']],
  ['🍓', ['fresa', 'frutilla']],
  ['🥭', ['mango', 'papaya', 'maracuya']],
  ['🍇', ['uva', 'mora']],
  ['🫐', ['arandano', 'mora de castilla']],
  ['🍐', ['pera']],
  ['🍍', ['pina']],
  ['🍉', ['sandia', 'patilla']],
  ['🍈', ['melon']],
  ['🍑', ['durazno', 'melocoton']],
  ['🍒', ['cereza']],
  ['🥝', ['kiwi']],
  ['🥥', ['coco']],
  ['🥑', ['aguacate']],
  ['🍅', ['tomate']],
  ['🧅', ['cebolla', 'cebollin']],
  ['🧄', ['ajo']],
  ['🥕', ['zanahoria']],
  ['🫛', ['habichuela', 'arveja verde']],
  ['🥬', ['lechuga', 'espinaca', 'acelga', 'repollo', 'apio']],
  ['🥦', ['brocoli', 'coliflor']],
  ['🫑', ['pimenton']],
  ['🌶️', ['aji', 'chile']],
  ['🥒', ['pepino', 'calabacin', 'zucchini']],
  ['🍆', ['berenjena']],
  ['🍄', ['champinon', 'champinones', 'hongo', 'seta']],
  ['🌿', ['cilantro', 'perejil', 'albahaca', 'hierbabuena', 'menta']],
  ['🌽', ['maiz', 'mazorca']],
  ['🌾', ['harina', 'quinua', 'quinoa', 'trigo', 'panela', 'haz de oros']],
  ['🍞', ['pan', 'pan tajado', 'tajado', 'bimbo', 'tostada']],
  ['🫓', ['arepa', 'tortilla', 'wrap']],
  ['🍝', ['pasta', 'espagueti', 'spaguetti', 'spaghetti', 'macarron', 'lasana']],
  ['🍜', ['sopa', 'fideo', 'ramen']],
  ['🍪', ['galleta']],
  ['🥐', ['croissant', 'pandebono', 'almojabana', 'bunuelo']],
  ['🧀', ['quesillo']],
  ['🫒', ['aceite', 'aceituna']],
  ['🧂', ['sal']],
  ['🍯', ['miel']],
  ['🥜', ['mani', 'almendra', 'nuez', 'nueces']],
  ['🍫', ['chocolate', 'cacao']],
  ['🍬', ['dulce', 'caramelo', 'confite', 'azucar', 'bocadillo', 'trident', 'chicle', 'gomita', 'arequipe']],
  ['🍿', ['crispetas', 'palomitas', 'maiz pira']],
  ['💧', ['agua']],
  ['🧃', ['jugo', 'nectar']],
  ['🥤', ['gaseosa', 'soda', 'gatorade', 'coca cola', 'coca-cola']],
  ['🍺', ['cerveza']],
  ['🍷', ['vino']],
  ['🧼', ['jabon', 'detergente', 'lavaloza', 'suavizante']],
  ['🧴', ['shampoo', 'champu', 'acondicionador', 'crema dental', 'desodorante', 'limpiador', 'cloro', 'blanqueador']],
  ['🧻', ['papel higienico', 'servilleta', 'toalla de cocina']],
  ['🧽', ['esponja', 'estropajo']],
  ['🪥', ['cepillo dental', 'cepillo de dientes']],
  ['🧻', ['papel']],
  ['🥫', ['salsa', 'mayonesa', 'mostaza', 'fruco']],
  ['🥛', ['crema de leche']],
  ['🥣', ['crema']],
  ['🐕', ['comida para perro', 'concentrado para perro']],
  ['🐈', ['comida para gato', 'concentrado para gato']],
  ['💊', ['medicamento', 'vitamina']],
  ['👶', ['panal', 'panales']],
];

function fold(value: unknown) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
}

const MATCHERS = PRODUCT_ICONS.map(([icon, words]) => {
  const alternatives = words
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length)
    .map((w) => (w.length >= 3 ? `${w}(?:s|es)?` : w));
  return { icon, re: new RegExp(`(?:^|[^a-z0-9])(${alternatives.join('|')})(?=$|[^a-z0-9])`) };
});

export type ProductVisual =
  | { kind: 'photo'; photo: string }
  | { kind: 'product' | 'category' | 'generic'; icon: string };

export function resolveProductVisual(
  name: string,
  category?: string | null,
  photo?: string | null,
  customCategories: CategoryDef[] = [],
): ProductVisual {
  if (photo && photo.trim()) return { kind: 'photo', photo };
  const n = fold(name);
  let best: { icon: string; index: number; length: number } | null = null;
  for (const { icon, re } of MATCHERS) {
    const m = re.exec(n);
    if (!m) continue;
    const index = m.index + m[0].length - m[1].length;
    if (!best || index < best.index || (index === best.index && m[1].length > best.length)) {
      best = { icon, index, length: m[1].length };
    }
  }
  if (best) return { kind: 'product', icon: best.icon };

  const id = category && category !== 'otros' ? category : categorizeProduct(n);
  const cat = id && id !== 'otros'
    ? (customCategories.length ? mergeCategories(customCategories) : CATEGORIES).find((c) => c.id === id)
    : undefined;
  if (cat?.emoji) return { kind: 'category', icon: cat.emoji };
  return { kind: 'generic', icon: '🧺' };
}
