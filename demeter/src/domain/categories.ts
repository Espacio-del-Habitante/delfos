/** Categorías de mercado — keywords locales, cero tokens. */

export type CategoryDef = { id: string; label: string; emoji: string };

export const CATEGORIES: CategoryDef[] = [
  { id: 'proteina', label: 'Proteína', emoji: '🥩' },
  { id: 'lacteos', label: 'Lácteos', emoji: '🥛' },
  { id: 'verduras', label: 'Verduras', emoji: '🥬' },
  { id: 'frutas', label: 'Frutas', emoji: '🍎' },
  { id: 'harinas', label: 'Harinas', emoji: '🍞' },
  { id: 'granos', label: 'Granos', emoji: '🫘' },
  { id: 'aseo', label: 'Aseo', emoji: '🧼' },
  { id: 'bebidas', label: 'Bebidas', emoji: '🧃' },
  { id: 'snacks', label: 'Pasabocas', emoji: '🍿' },
  { id: 'despensa', label: 'Despensa', emoji: '🫙' },
  { id: 'otros', label: 'Otros', emoji: '🧺' },
];

const RULES: { id: string; words: string[] }[] = [
  { id: 'aseo', words: ['crema dental', 'crema corporal', 'crema de peinar', 'pasta dental', 'papel higienico', 'toalla higienica'] },
  { id: 'despensa', words: ['salsa', 'mayonesa', 'mostaza', 'aceite', 'azucar', 'panela', 'sal', 'vinagre', 'miel', 'condimento', 'caldo', 'mermelada', 'arequipe', 'bocadillo', 'esencia', 'comino', 'pimienta', 'gelatina', 'tahini', 'miso', 'sumac', 'nori'] },
  { id: 'harinas', words: ['paliqueso', 'palitos con queso', 'palitos de queso', 'palito de queso'] },
  { id: 'bebidas', words: ['chocolate de mesa', 'luker', 'corona', 'chocolisto', 'sello rojo', 'colcafe', 'nescafe', 'aromatica'] },
  { id: 'proteina', words: ['pepino de res', 'pepino res', 'bola negra', 'costilla', 'pernil', 'espaldilla', 'chuleta', 'sobrebarriga', 'muchacho', 'posta', 'churrasco', 'salchichon', 'sardina', 'tilapia', 'trucha', 'salmon', 'mojarra', 'camaron', 'mac pollo', 'macpollo', 'tofu'] },
  { id: 'frutas', words: ['arandano', 'mora', 'pina', 'mandarina', 'maracuya', 'guayaba', 'lulo', 'granadilla', 'sandia', 'patilla', 'melon', 'durazno', 'kiwi', 'coco', 'banano', 'banana', 'manzana', 'naranja', 'limon', 'limón', 'fresa', 'fresas', 'mango', 'uva', 'pera', 'papaya', 'fruta', 'frutas', 'aguacate'] },
  { id: 'proteina', words: ['carne', 'res', 'pollo', 'pechuga', 'cerdo', 'pescado', 'atun', 'atún', 'huevo', 'huevos', 'jamon', 'jamón', 'salchicha', 'chorizo', 'mortadela', 'lomo', 'tocineta'] },
  { id: 'lacteos', words: ['leche', 'leches', 'yogurt', 'yogur', 'yogures', 'queso', 'mantequilla', 'crema', 'kumis', 'mozzarella', 'parmesano', 'quesito', 'quesillo', 'cuajada', 'suero', 'kefir', 'mozzarela'] },
  { id: 'verduras', words: ['papa', 'papas', 'yuca', 'zanahoria', 'tomate', 'cebolla', 'ajo', 'lechuga', 'brocoli', 'brócoli', 'pimenton', 'pimentón', 'platano', 'plátano', 'verdura', 'verduras', 'cilantro', 'apio', 'champinon', 'champinones', 'champiñon', 'champiñones', 'hongo', 'hongos', 'seta', 'setas', 'pepino', 'espinaca', 'repollo', 'habichuela', 'arveja', 'mazorca', 'ahuyama', 'remolacha', 'arracacha', 'coliflor', 'berenjena', 'aji', 'guiso'] },
  { id: 'harinas', words: ['pan', 'arepa', 'harina', 'pasta', 'espagueti', 'spaguetti', 'galleta', 'galletas', 'tostada', 'croissant', 'wrap', 'acema', 'mogolla', 'pandebono', 'pan de bono', 'almojabana', 'bunuelo', 'calado', 'tortilla', 'spaghetti', 'macarron', 'fideo', 'ponque', 'oreo', 'haz de oros', 'panaderia'] },
  { id: 'granos', words: ['arroz', 'frijol', 'frijoles', 'fríjol', 'lenteja', 'lentejas', 'avena', 'quinua', 'quinoa', 'maiz', 'maíz', 'granola', 'cereal', 'garbanzo', 'chia', 'linaza'] },
  { id: 'aseo', words: ['jabon', 'jabón', 'shampoo', 'champú', 'detergente', 'cloro', 'papel higienico', 'papel higiénico', 'servilleta', 'esponja', 'limpia', 'suavizante', 'lavaloza', 'desodorante', 'acondicionador', 'blanqueador', 'toalla', 'limpiador', 'cepillo'] },
  { id: 'bebidas', words: ['agua', 'jugo', 'gaseosa', 'cerveza', 'vino', 'cafe', 'café', 'te', 'té', 'gatorade', 'soda'] },
  { id: 'snacks', words: ['papitas', 'doritos', 'chocolate', 'dulce', 'dulces', 'helado', 'chips', 'mecato', 'mani', 'almendra', 'chicle', 'trident', 'gomita', 'nachos', 'crispetas', 'confite', 'caramelo'] },
];

function fold(text: string) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function escapeRe(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Coincide palabra completa; evita que "res" pinte "fresas" o "te" pinte "aceite". */
function hasKeyword(name: string, keyword: string) {
  const ww = fold(keyword);
  if (!ww) return false;
  if (ww.includes(' ')) return name.includes(ww);
  const plural = ww.length >= 3 ? `${escapeRe(ww)}(?:s|es)?` : escapeRe(ww);
  return new RegExp(`(?:^|[^a-z0-9])${plural}(?:$|[^a-z0-9])`).test(name);
}

export function categorizeProduct(name = '') {
  const n = fold(name);
  for (const rule of RULES) {
    for (const w of rule.words) {
      if (hasKeyword(n, w)) return rule.id;
    }
  }
  return 'otros';
}

export function slugCategory(label: string) {
  return String(label || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32) || `cat_${Date.now()}`;
}

export function mergeCategories(custom: CategoryDef[] = []): CategoryDef[] {
  const map = new Map<string, CategoryDef>();
  for (const c of CATEGORIES) map.set(c.id, c);
  for (const c of custom) {
    if (!c?.id || !c.label) continue;
    map.set(c.id, { id: c.id, label: c.label, emoji: c.emoji || '🧺' });
  }
  return [...map.values()];
}

export function categoryMeta(id: string, custom: CategoryDef[] = []): CategoryDef {
  return (
    mergeCategories(custom).find((c) => c.id === id) ||
    CATEGORIES[CATEGORIES.length - 1]
  );
}
