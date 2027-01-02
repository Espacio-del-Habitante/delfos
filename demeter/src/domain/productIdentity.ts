/**
 * Identidad de productos: nombres, marcas, variantes y vocabulario aprendido.
 * Solo corrige automáticamente alias confirmados. La similitud solo sugiere.
 */
import { categorizeProduct } from './categories';
import { samePresentation, type ProductLine } from './productModel';

export type LearnedWord = {
  /** Escritura correcta, p. ej. "Latti". */
  word: string;
  /** Formas en que el dictado la entendió mal. */
  heard?: string[];
  kind?: 'marca' | 'producto';
};

export function foldName(value: unknown) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (w: string, flags = '') => new RegExp(`(^|[^a-z0-9])${esc(w)}(?=$|[^a-z0-9])`, flags);

/** Marcas frecuentes en Colombia. */
const BRANDS = [
  'alpina', 'colanta', 'alqueria', 'oreo', 'fruco', 'haz de oros', 'sello rojo', 'luker', 'bimbo', 'roa', 'diana',
  'florhuila', 'mac pollo', 'zenu', 'rica rondo', 'pietran', 'ranchera', 'colcafe', 'nescafe', 'aguila roja',
  'juan valdez', 'doria', 'la muneca', 'corona', 'chocolisto', 'milo', 'noel', 'festival', 'ducales', 'ramo',
  'postobon', 'coca cola', 'colombina', 'jet', 'van camps', 'isabel', 'gourmet', 'premier', 'refisal', 'manuelita',
  'incauca', 'seletti', 'latti', 'kuty', 'deliricura', 'el nogal', 'florida', 'marquesa', 'mercamio', 'kikes', 'santa reyes', 'trident',
  'quaker', 'kelloggs', 'maggi', 'knorr', 'frisby', 'familia', 'fab', 'ariel', 'axion', 'colgate', 'margarita',
  'yupi', 'tostao', 'finesse', 'bon yurt', 'yogo yogo', 'bonyurt', 'klim', 'san fernando', 'harina pan', 'parmalat',
  'celema', 'toning', 'la fina', 'super inter', 'exito', 'carulla', 'olimpica', 'alkosto', 'd1', 'ara',
];

/** Errores de dictado confirmados en pruebas de campo. */
const CONFIRMED_ALIASES: Record<string, string> = {
  'galletas osorio': 'galletas oreo',
  'galleta osorio': 'galleta oreo',
  fruko: 'fruco',
  'as oros': 'haz de oros',
  'as de oros': 'haz de oros',
  'haz oros': 'haz de oros',
  'has de oros': 'haz de oros',
  kolita: 'colanta',
  kolanta: 'colanta',
  'cinetica lima': 'seletti calima',
  'kfc sello rojo': 'cafe sello rojo',
  'que es su parmesano': 'queso parmesano',
  'merc mio': 'mercamio',
  'merca mio': 'mercamio',
  'bocadillo leno': 'bocadillo veleno',
  'bocadillo ve leno': 'bocadillo veleno',
  macpollo: 'mac pollo',
  yogurt: 'yogur',
  yoghourt: 'yogur',
  yogourt: 'yogur',
  yogures: 'yogur',
  yogurts: 'yogur',
  leches: 'leche',
  mozzarela: 'mozzarella',
  mozarela: 'mozzarella',
  spaguetti: 'espagueti',
  spaghetti: 'espagueti',
};

const VARIANTS = [
  'deslactosada', 'deslactosado', 'descremada', 'descremado', 'semidescremada', 'entera', 'entero', 'light',
  'integral', 'griego', 'natural', 'con sal', 'sin sal', 'sin azucar', 'zero', 'dietetico', 'tradicional',
  'tajado', 'tajada', 'rallado', 'molido', 'molida', 'ahumada', 'ahumado', 'criolla', 'pastusa', 'maduro',
  'verde', 'mini', 'artesano', 'artesanal', 'morena', 'blanca', 'blanco', 'roja', 'rojo', 'fresa', 'melocoton',
  'vainilla', 'picante', 'organico', 'organica', 'extra', 'premium', 'doble crema', 'campesino', 'costeno',
];

function replaceWord(text: string, from: string, to: string) {
  return text.replace(wordRe(from, 'g'), (_m, pre: string) => pre + to);
}

/** Aplica alias confirmados, primero los del usuario y los más largos. */
export function applyAliases(name: string, learned: LearnedWord[] = []) {
  let out = foldName(name);
  const pairs: [string, string][] = [];
  for (const w of learned) for (const h of w.heard || []) if (foldName(h)) pairs.push([foldName(h), foldName(w.word)]);
  pairs.sort((a, b) => b[0].length - a[0].length);
  const builtin = Object.entries(CONFIRMED_ALIASES).sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of [...pairs, ...builtin]) {
    if (out.includes(from) && from !== to && !(wordRe(from).test(to) && wordRe(to).test(out))) out = replaceWord(out, from, to);
  }
  return out;
}

export function productIdentity(name: string, learned: LearnedWord[] = []) {
  const n = foldName(name);
  const brands = [...learned.filter((w) => w.kind !== 'producto').map((w) => foldName(w.word)), ...BRANDS]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const brand = brands.find((b) => wordRe(b).test(n)) || null;
  let rest = brand ? replaceWord(n, brand, ' ') : n;
  const found: string[] = [];
  for (const v of [...VARIANTS].sort((a, b) => b.length - a.length)) {
    if (wordRe(v).test(rest) && replaceWord(rest, v, ' ').trim()) {
      found.push(v);
      rest = replaceWord(rest, v, ' ');
    }
  }
  return { brand, variant: found.length ? found.sort().join(' ') : null, base: foldName(rest) };
}

/** Mismo producto solo si coinciden nombre, marca, variante y presentación. */
export function sameProduct(a: Partial<ProductLine> & { name: string }, b: Partial<ProductLine> & { name: string }) {
  if (foldName(a.name) !== foldName(b.name)) return false;
  if (a.brand && b.brand && foldName(a.brand) !== foldName(b.brand)) return false;
  if (a.variant && b.variant && foldName(a.variant) !== foldName(b.variant)) return false;
  return samePresentation(a, b);
}

function sound(w: string) {
  return foldName(w)
    .replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k').replace(/z/g, 's')
    .replace(/v/g, 'b').replace(/ll/g, 'y').replace(/h/g, '').replace(/g(?=[ei])/g, 'j')
    .replace(/(.)\1+/g, '$1');
}

function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Palabras comunes que se parecen a una marca y no deben corregirse. */
const COMMON = new Set(['familiar', 'corona', 'corazon', 'familia', 'arena', 'aroma', 'diana', 'ramas', 'rama', 'premio', 'miel', 'millo', 'kilo', 'kilos', 'galleta', 'galletas', 'color', 'colada', 'colada', 'fresca', 'fresco', 'frito', 'frita', 'frutas', 'fruta', 'dora', 'dorada', 'dorado', 'familia', 'exitoso', 'crema', 'gourmet', 'postre', 'postres', 'novel', 'fabula', 'arveja', 'arepa', 'arepas', 'salsa', 'salsas', 'queso', 'quesos', 'leche', 'panela', 'harina', 'arroz', 'azucar', 'aceite', 'carne', 'pollo', 'huevos', 'huevo', 'papas', 'tomate', 'cebolla', 'mantequilla', 'chocolate', 'yogur', 'griego', 'natural', 'entera', 'integral', 'tradicional', 'tajado', 'tajada', 'paquete', 'bolsa', 'cubeta', 'botella', 'cafe', 'pasta', 'frijol', 'lentejas', 'avena', 'granola', 'cereal', 'bocadillo', 'jamon', 'serrano', 'salchicha', 'tocineta', 'pechuga', 'costilla', 'pernil', 'banano', 'manzana', 'naranja', 'limon', 'aguacate', 'platano', 'jabon', 'detergente', 'papel', 'higienico', 'servilletas', 'agua', 'jugo', 'gaseosa', 'cerveza', 'producto', 'compra', 'abierta', 'anulada', 'prueba', 'mozzarella', 'chorizo', 'ampolleta', 'negra', 'cerdo', 'lomo', 'grande', 'pequeno', 'mediano', 'mediana', 'pequena', 'cocina', 'dulce', 'salado', 'salada', 'picante', 'blanca', 'blanco', 'morena', 'criolla', 'molida', 'molido', 'rallado', 'deslactosada', 'descremada', 'campesino', 'costeno', 'artesanal', 'artesano', 'parmesano', 'cueros', 'palitos', 'arepa', 'choclo', 'trigo', 'mayonesa', 'mostaza', 'ahumada', 'espaldilla', 'pepino', 'arandanos', 'fresa', 'fresas', 'melocoton', 'vainilla', 'durazno', 'mango', 'papaya', 'zanahoria', 'lechuga', 'brocoli', 'espinaca', 'cilantro', 'pimenton', 'yuca', 'atun', 'sardinas', 'pescado', 'salmon', 'tilapia', 'azucar', 'canela', 'comino', 'pimienta', 'vinagre', 'oliva', 'girasol', 'vegetal', 'soya', 'margarina', 'arequipe', 'mermelada', 'gelatina', 'helado', 'champinones', 'habichuela', 'arveja', 'garbanzos', 'maiz', 'mazorca', 'tostadas', 'pandebono', 'almojabana', 'bunuelos', 'acemas', 'mogolla', 'calados', 'tortillas', 'espagueti', 'macarrones', 'shampoo', 'acondicionador', 'desodorante', 'dental', 'suavizante', 'lavaloza', 'blanqueador', 'esponja', 'toallas', 'cepillo', 'dientes', 'almendras', 'nueces', 'mani', 'crispetas', 'gomitas', 'chicles', 'confites', 'caramelos', 'kumis', 'cuajada', 'quesito', 'suero', 'doble', 'lonchas', 'lonja', 'tajadas', 'rodajas', 'filete', 'filetes', 'muslo', 'muslos', 'alas', 'alitas', 'contramuslo', 'sobrebarriga', 'churrasco', 'chuleta', 'mortadela', 'salchichon', 'hamburguesa', 'hamburguesas', 'caldo', 'sopa', 'crema', 'condimento', 'sazonador', 'aromatica', 'instantaneo', 'soluble', 'grano', 'granos', 'polvo', 'liquido', 'liquida', 'barra', 'barras', 'tableta', 'pastillas', 'original', 'clasico', 'clasica', 'especial', 'familiar', 'economico', 'economica', 'surtido', 'surtida', 'mixto', 'mixta', 'relleno', 'rellena', 'rellenas', 'cubierto', 'cubierta', 'sabor', 'sabores', 'limonada', 'mandarina', 'guayaba', 'maracuya', 'lulo', 'mora', 'moras', 'uvas', 'pera', 'peras', 'pina', 'sandia', 'patilla', 'melon', 'coco', 'kiwi', 'granadilla', 'curuba', 'uchuva', 'uchuvas', 'repollo', 'coliflor', 'berenjena', 'remolacha', 'ahuyama', 'arracacha', 'apio', 'perejil', 'albahaca', 'cabezona', 'larga', 'chonto', 'arbol', 'pastusa', 'sabanera', 'maduro', 'maduros', 'verde', 'verdes', 'amarillo', 'amarilla', 'amarillos', 'rojos', 'rojas', 'negros', 'negras', 'blancos', 'blancas']);

const isCommon = (w: string) => COMMON.has(w) || VARIANTS.includes(w) || categorizeProduct(w) !== 'otros';

export type NameSuggestion = { heard: string; word: string; name: string };

/** Sugiere una marca parecida. Nunca la aplica sola. */
export function suggestBrand(name: string, learned: LearnedWord[] = [], known: string[] = []): NameSuggestion | null {
  const n = foldName(name);
  const vocab = [...new Set([...learned.map((w) => foldName(w.word)), ...BRANDS])].filter((w) => w.length >= 4 && !w.includes(' '));
  const knownWords = new Set([...vocab, ...known.flatMap((k) => foldName(k).split(' '))]);
  for (const heard of n.split(' ')) {
    if (heard.length < 4 || knownWords.has(heard) || isCommon(heard) || /\d/.test(heard)) continue;
    const h = sound(heard);
    let best: { word: string; d: number } | null = null;
    for (const word of vocab) {
      const s = sound(word);
      if (Math.abs(s.length - h.length) > 2) continue;
      const d = distance(h, s);
      const limit = s.length >= 7 ? 2 : 1;
      if (d <= limit && (h[0] === s[0] || d === 0) && (!best || d < best.d)) best = { word, d };
    }
    if (best) return { heard, word: best.word, name: replaceWord(n, heard, best.word) };
  }
  return null;
}

/** Palabras desconocidas de un nombre, candidatas a guardarse como marca. */
export function unknownWords(name: string, learned: LearnedWord[] = [], known: string[] = []) {
  const knownWords = new Set([
    ...BRANDS.flatMap((b) => b.split(' ')),
    ...learned.flatMap((w) => foldName(w.word).split(' ')),
    ...known.flatMap((k) => foldName(k).split(' ')),
  ]);
  return foldName(name).split(' ').filter((w) => w.length >= 3 && !knownWords.has(w) && !isCommon(w) && /^[a-z]+$/.test(w) && !['con', 'sin', 'para', 'del'].includes(w));
}

/** Vocabulario para orientar el reconocimiento de voz nativo. */
export function speechVocabulary(learned: LearnedWord[] = [], known: string[] = []) {
  return [...new Set([...learned.map((w) => w.word), ...known, ...BRANDS])].slice(0, 100);
}

export function normalizeVocabulary(raw: unknown): LearnedWord[] {
  if (!Array.isArray(raw)) return [];
  const out: LearnedWord[] = [];
  for (const row of raw) {
    const word = String(row?.word || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!word || out.some((w) => foldName(w.word) === foldName(word))) continue;
    const heard = Array.isArray(row.heard)
      ? [...new Set<string>(row.heard.map((h: unknown) => foldName(h).slice(0, 60)).filter((h: string) => h && h !== foldName(word)))].slice(0, 10)
      : [];
    out.push({ word, kind: row.kind === 'producto' ? 'producto' : 'marca', ...(heard.length ? { heard } : {}) });
  }
  return out.slice(-300);
}

/** Deduce la corrección cuando el usuario edita una sola palabra del nombre. */
export function learnedFromEdit(before: string, after: string): LearnedWord | null {
  const a = foldName(before).split(' ');
  const b = foldName(after).split(' ');
  if (a.length !== b.length) return null;
  const diff = a.map((w, i) => (w === b[i] ? -1 : i)).filter((i) => i >= 0);
  if (diff.length !== 1) return null;
  const i = diff[0];
  if (a[i].length < 3 || b[i].length < 3 || BRANDS.includes(a[i]) || isCommon(a[i])) return null;
  if (distance(sound(a[i]), sound(b[i])) > Math.ceil(Math.max(a[i].length, b[i].length) / 2)) return null;
  return { word: after.trim().split(/\s+/)[i] || b[i], heard: [a[i]], kind: !BRANDS.includes(b[i]) && isCommon(b[i]) ? 'producto' : 'marca' };
}
