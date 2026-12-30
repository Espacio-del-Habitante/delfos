import type { MealSlot } from './planning';
import type { BaseUnit } from './proposalPlan';

export type FoodRole = 'proteina' | 'legumbre' | 'cereal' | 'tuberculo' | 'pan' | 'desayuno' | 'bebida' | 'queso' | 'yogur' | 'verdura' | 'fruta' | 'aromatico' | 'grasa' | 'sazon' | 'dulce' | 'snack' | 'otro';

/** `size`: cantidad base por unidad de compra. `step`: incremento de compra a granel. */
export type Presentation = { unit: string; size: number; step?: number };

export type CatalogFood = {
  name: string;
  base: BaseUnit;
  /** Porción orientativa por persona en una comida principal. */
  portion: number;
  role: FoodRole;
  category: string;
  options: Presentation[];
  perishable: boolean;
  cheap: boolean;
  aliases: string[];
  /** Composición posible que el nombre no dice, para foodConflict. */
  contains: string[];
};

const packs = (unit: string, ...sizes: number[]): Presentation[] => sizes.map((size) => ({ unit, size }));
const bulk = (step = 0.25): Presentation => ({ unit: 'kg', size: 1000, step });
const piece = (grams: number): Presentation => ({ unit: 'und', size: grams });

type Extra = { fresh?: boolean; cheap?: boolean; aka?: string[]; has?: string[]; base?: BaseUnit };
const f = (name: string, role: FoodRole, category: string, portion: number, options: Presentation[], x: Extra = {}): CatalogFood => ({
  name, role, category, portion, options,
  base: x.base || 'g',
  perishable: !!x.fresh,
  cheap: !!x.cheap,
  aliases: x.aka || [],
  contains: x.has || [],
});

// ponytail: porciones y presentaciones típicas de supermercado en Colombia; el usuario puede cambiarlas.
// Las carnes no se marcan perecederas porque suelen congelarse en porciones.
export const PROPOSAL_FOODS: CatalogFood[] = [
  f('Huevos', 'proteina', 'proteina', 2, [...packs('cubeta', 30, 15), ...packs('paq', 12, 6)], { base: 'und', cheap: true, aka: ['huevo', 'huevos rojos', 'huevos aa', 'huevos tipo a'] }),
  f('Pechuga de pollo', 'proteina', 'proteina', 140, [bulk()], { aka: ['pechuga', 'pechuga pollo', 'pechugas pollo', 'pechugas de pollo', 'pollo', 'filete de pechuga'] }),
  f('Carne molida', 'proteina', 'proteina', 120, [bulk()], { aka: ['carne molida de res', 'carne de res molida'] }),
  f('Carne de res', 'proteina', 'proteina', 130, [bulk()], { aka: ['res', 'carne', 'bola negra', 'bola negra res', 'bola negra de res', 'pepino de res', 'pepino res', 'espaldilla', 'espaldilla res', 'espaldilla de res', 'sobrebarriga', 'muchacho', 'posta', 'posta de res'] }),
  f('Carne de cerdo', 'proteina', 'proteina', 130, [bulk()], { aka: ['cerdo', 'lomo de cerdo', 'pernil de cerdo', 'pernil cerdo', 'chuleta de cerdo', 'chuleta'] }),
  f('Atún', 'proteina', 'proteina', 100, packs('lata', 100), { cheap: true, aka: ['atun en agua', 'atun en aceite', 'lomitos de atun'] }),
  f('Sardinas', 'proteina', 'proteina', 100, packs('lata', 100, 250), { cheap: true, aka: ['sardina'] }),
  f('Tilapia', 'proteina', 'proteina', 150, [bulk()], { aka: ['filete de tilapia', 'mojarra', 'pescado'] }),
  f('Salmón', 'proteina', 'proteina', 140, [bulk(0.25)], { aka: ['filete de salmon'] }),
  f('Tofu', 'proteina', 'proteina', 130, packs('paq', 250, 500), { fresh: true, aka: ['tofu firme'] }),

  f('Lentejas', 'legumbre', 'granos', 70, packs('bolsa', 500, 1000), { cheap: true, aka: ['lenteja'] }),
  f('Frijoles', 'legumbre', 'granos', 70, packs('bolsa', 500, 1000), { cheap: true, aka: ['frijol', 'frijoles negros', 'frijol negro', 'frijol rojo', 'frijol cargamanto', 'frijol bola roja'] }),
  f('Garbanzos', 'legumbre', 'granos', 70, packs('bolsa', 500), { cheap: true, aka: ['garbanzo'] }),
  f('Arveja', 'legumbre', 'granos', 70, packs('bolsa', 500), { cheap: true, aka: ['arvejas', 'arveja verde', 'arveja seca'] }),

  f('Arroz', 'cereal', 'granos', 80, packs('bolsa', 500, 1000, 2500, 5000), { cheap: true, aka: ['arroz blanco'] }),
  f('Pasta', 'cereal', 'harinas', 90, packs('paq', 250, 500, 1000), { cheap: true, aka: ['espagueti', 'espaguetis', 'spaghetti', 'macarrones', 'fideos'], has: ['trigo'] }),
  f('Quinua', 'cereal', 'granos', 70, packs('bolsa', 250, 500), { aka: ['quinoa'] }),

  f('Papa', 'tuberculo', 'verduras', 180, [bulk(0.5)], { cheap: true, aka: ['papa pastusa', 'papa criolla', 'papa sabanera'] }),
  f('Yuca', 'tuberculo', 'verduras', 160, [bulk(0.5)], { cheap: true }),
  f('Plátano', 'tuberculo', 'verduras', 130, [piece(250), bulk(0.5)], { cheap: true, aka: ['platano maduro', 'platano verde'] }),
  f('Arracacha', 'tuberculo', 'verduras', 150, [bulk(0.5)], { cheap: true }),

  f('Arepa', 'pan', 'harinas', 1, packs('paq', 5, 10), { base: 'und', fresh: true, cheap: true, aka: ['arepas de maiz', 'arepa de maiz'], has: ['maiz'] }),
  f('Harina de maíz', 'pan', 'harinas', 70, packs('bolsa', 500, 1000), { cheap: true, aka: ['harina pan', 'harina precocida de maiz', 'harina de maiz precocida'] }),
  f('Pan', 'pan', 'harinas', 60, packs('paq', 350, 500, 600), { fresh: true, cheap: true, aka: ['pan tajado', 'pan blanco', 'pan integral', 'pan artesanal'], has: ['trigo', 'leche', 'huevo', 'soya'] }),
  f('Tortillas de maíz', 'pan', 'harinas', 2, packs('paq', 10, 12), { base: 'und', fresh: true, aka: ['tortilla de maiz'] }),

  f('Avena', 'desayuno', 'granos', 45, packs('bolsa', 250, 500, 1000), { cheap: true, aka: ['avena en hojuelas'] }),
  f('Granola', 'desayuno', 'granos', 40, packs('bolsa', 300, 500), { has: ['avena', 'gluten', 'mani', 'almendra', 'nuez', 'miel'] }),

  f('Leche', 'bebida', 'lacteos', 200, packs('bolsa', 1000, 900, 1100), { base: 'ml', cheap: true, aka: ['leche entera', 'leche deslactosada', 'leche descremada', 'leche semidescremada'] }),
  f('Bebida de soya', 'bebida', 'bebidas', 200, packs('botella', 1000), { base: 'ml', aka: ['leche de soya', 'leche de soja', 'bebida de soja'] }),
  f('Bebida de arroz', 'bebida', 'bebidas', 200, packs('botella', 1000), { base: 'ml', aka: ['leche de arroz'] }),

  f('Queso campesino', 'queso', 'lacteos', 40, packs('paq', 250, 400, 500), { fresh: true, aka: ['queso', 'queso fresco', 'queso doble crema', 'queso tajado', 'quesito', 'cuajada'] }),
  f('Yogur', 'yogur', 'lacteos', 150, packs('botella', 200, 1000, 1750), { base: 'ml', fresh: true, aka: ['yogurt', 'yogur natural', 'kumis'] }),

  f('Tomate', 'verdura', 'verduras', 70, [bulk()], { fresh: true, cheap: true, aka: ['tomate chonto'] }),
  f('Zanahoria', 'verdura', 'verduras', 60, [bulk()], { cheap: true }),
  f('Brócoli', 'verdura', 'verduras', 80, [piece(400), bulk()], { fresh: true }),
  f('Espinaca', 'verdura', 'verduras', 50, packs('bolsa', 250), { fresh: true }),
  f('Lechuga', 'verdura', 'verduras', 40, [piece(400)], { fresh: true, aka: ['lechuga batavia', 'lechuga crespa', 'lechuga romana'] }),
  f('Pepino', 'verdura', 'verduras', 60, [piece(250), bulk()], { fresh: true, cheap: true, aka: ['pepino cohombro'] }),
  f('Pimentón', 'verdura', 'verduras', 50, [piece(150), bulk()], { fresh: true, aka: ['pimenton rojo'] }),
  f('Habichuela', 'verdura', 'verduras', 70, [bulk()], { fresh: true, cheap: true }),
  f('Repollo', 'verdura', 'verduras', 70, [bulk()], { cheap: true, aka: ['col'] }),
  f('Ahuyama', 'verdura', 'verduras', 120, [bulk()], { cheap: true, aka: ['auyama'] }),
  f('Champiñones', 'verdura', 'verduras', 80, packs('paq', 250, 500), { fresh: true, aka: ['champinon'] }),
  f('Maíz tierno', 'verdura', 'despensa', 50, packs('lata', 180, 240), { aka: ['maiz', 'maiz dulce', 'maiz desgranado'] }),

  f('Banano', 'fruta', 'frutas', 110, [piece(110), bulk(0.5)], { fresh: true, cheap: true, aka: ['banana'] }),
  f('Manzana', 'fruta', 'frutas', 150, [piece(150), bulk(0.5)], { aka: ['manzana roja', 'manzana verde'] }),
  f('Naranja', 'fruta', 'frutas', 150, [piece(180), bulk(0.5)], { cheap: true }),
  f('Mandarina', 'fruta', 'frutas', 120, [piece(120), bulk(0.5)], { fresh: true, cheap: true }),
  f('Papaya', 'fruta', 'frutas', 150, [piece(1200), bulk(0.5)], { fresh: true, cheap: true }),
  f('Piña', 'fruta', 'frutas', 120, [piece(1000)], { fresh: true }),
  f('Mango', 'fruta', 'frutas', 130, [piece(250), bulk(0.5)], { fresh: true, cheap: true }),
  f('Fresas', 'fruta', 'frutas', 100, packs('paq', 250, 500), { fresh: true, aka: ['fresa'] }),
  f('Mora', 'fruta', 'frutas', 100, packs('bolsa', 500), { fresh: true, cheap: true }),
  f('Aguacate', 'fruta', 'frutas', 70, [piece(200)], { fresh: true, aka: ['aguacate hass'] }),

  f('Cebolla', 'aromatico', 'verduras', 35, [bulk()], { cheap: true, aka: ['cebolla cabezona', 'cebolla larga', 'cebolla roja'] }),
  f('Ajo', 'aromatico', 'verduras', 4, [piece(50)], { cheap: true }),
  f('Cilantro', 'aromatico', 'verduras', 4, [piece(50)], { fresh: true, cheap: true }),
  f('Limón', 'aromatico', 'frutas', 20, [piece(60), bulk()], { cheap: true, aka: ['limon tahiti'] }),

  f('Aceite vegetal', 'grasa', 'despensa', 8, packs('botella', 500, 1000, 3000), { base: 'ml', cheap: true, aka: ['aceite', 'aceite de girasol', 'aceite de cocina'] }),
  f('Aceite de oliva', 'grasa', 'despensa', 8, packs('botella', 250, 500), { base: 'ml' }),
  f('Mantequilla', 'grasa', 'lacteos', 8, packs('paq', 125, 250), { aka: ['mantequilla con sal', 'mantequilla sin sal'] }),

  f('Sal', 'sazon', 'despensa', 1.5, packs('bolsa', 500, 1000), { cheap: true, aka: ['sal refinada'] }),
  f('Salsa de tomate', 'sazon', 'despensa', 60, packs('paq', 200, 400), { aka: ['pasta de tomate', 'passata'] }),
  f('Panela', 'dulce', 'despensa', 15, packs('paq', 500, 1000), { cheap: true }),
  f('Azúcar', 'dulce', 'despensa', 10, packs('bolsa', 500, 1000, 2500), { cheap: true }),
  f('Miel', 'dulce', 'despensa', 12, packs('botella', 350, 500), { aka: ['miel de abejas'] }),
  f('Bocadillo', 'dulce', 'despensa', 30, packs('paq', 250, 500), { cheap: true, aka: ['bocadillo veleno'] }),

  f('Café', 'otro', 'bebidas', 10, packs('bolsa', 250, 500), { cheap: true, aka: ['cafe molido'] }),
  f('Chocolate de mesa', 'otro', 'bebidas', 20, packs('paq', 250, 500), { aka: ['chocolate', 'luker', 'chocolate corona'], has: ['leche'] }),
  f('Maní', 'snack', 'snacks', 25, packs('bolsa', 200, 500), { cheap: true, aka: ['cacahuate'] }),
  f('Almendras', 'snack', 'snacks', 25, packs('bolsa', 100, 250), { aka: ['almendra'] }),
];

/** Roles intercambiables en una sustitución. */
export const SUBSTITUTE_ROLES: Partial<Record<FoodRole, FoodRole[]>> = {
  proteina: ['proteina', 'legumbre'],
  legumbre: ['legumbre'],
  cereal: ['cereal', 'tuberculo'],
  tuberculo: ['tuberculo', 'cereal'],
  pan: ['pan'],
  desayuno: ['desayuno'],
  bebida: ['bebida'],
  verdura: ['verdura'],
  fruta: ['fruta'],
  grasa: ['grasa'],
  dulce: ['dulce'],
  snack: ['snack'],
};

type ExtraMeal = [id: string, title: string, minutes: number, slots: MealSlot[], ingredients: string];

const D: MealSlot[] = ['desayuno'];
const A: MealSlot[] = ['almuerzo'];
const C: MealSlot[] = ['cena'];
const AC: MealSlot[] = ['almuerzo', 'cena'];
const X: MealSlot[] = ['adicional'];

/** Comidas caseras que amplían LOCAL_RECIPES. Cantidades por persona en la unidad base. */
export const EXTRA_MEALS: ExtraMeal[] = [
  ['huevos-arepa', 'Huevos pericos con arepa y café', 15, D, 'Huevos 2, Tomate 50, Cebolla 25, Arepa 1, Aceite vegetal 5, Café 10'],
  ['arepa-queso', 'Arepa con queso y chocolate', 10, D, 'Arepa 1, Queso campesino 40, Chocolate de mesa 20, Leche 200'],
  ['calentado', 'Calentado de arroz y fríjol con huevo', 15, D, 'Arroz 50, Frijoles 40, Huevos 1, Aceite vegetal 5, Café 10'],
  ['avena-leche', 'Avena en leche con panela y banano', 15, D, 'Avena 45, Leche 200, Panela 15, Banano 100'],
  ['tostadas-huevo', 'Tostadas con huevo y papaya', 10, D, 'Pan 60, Huevos 2, Papaya 150, Aceite vegetal 5'],
  ['arepa-tomate', 'Arepa con tomate, aguacate y café', 10, D, 'Arepa 1, Tomate 60, Aguacate 70, Café 10'],
  ['tortillas-frijol', 'Tortillas de maíz con fríjol y tomate', 15, ['desayuno', 'cena'], 'Tortillas de maíz 2, Frijoles 50, Tomate 50, Cebolla 20'],
  ['avena-mango', 'Avena con mango y bebida de arroz', 10, D, 'Avena 45, Bebida de arroz 200, Mango 100, Panela 10'],
  ['platano-aguacate', 'Plátano asado con aguacate y naranja', 20, D, 'Plátano 150, Aguacate 60, Naranja 150'],
  ['papa-desayuno', 'Papas salteadas con pimentón y espinaca', 20, D, 'Papa 200, Pimentón 50, Espinaca 40, Aceite vegetal 8, Sal 1'],
  ['yogur-granola', 'Yogur con granola y mango', 5, ['desayuno', 'adicional'], 'Yogur 180, Granola 40, Mango 100'],
  ['tofu-revuelto', 'Tofu revuelto con arepa', 15, D, 'Tofu 100, Tomate 50, Cebolla 25, Arepa 1, Aceite vegetal 5'],

  ['sudado-pollo', 'Sudado de pollo con papa y arroz', 40, A, 'Pechuga de pollo 140, Papa 150, Arroz 70, Tomate 60, Cebolla 30, Aceite vegetal 6, Sal 1.5'],
  ['arroz-pollo', 'Arroz con pollo y verduras', 35, A, 'Arroz 90, Pechuga de pollo 110, Zanahoria 40, Habichuela 40, Arveja 20, Cebolla 25, Aceite vegetal 6, Sal 1.5'],
  ['arroz-huevo', 'Arroz con huevo, plátano y ensalada', 25, AC, 'Arroz 80, Huevos 2, Plátano 100, Tomate 60, Aceite vegetal 10, Sal 1'],
  ['frijoles-arroz', 'Fríjoles con arroz, plátano y aguacate', 90, A, 'Frijoles 80, Arroz 80, Plátano 100, Aguacate 50, Tomate 40, Cebolla 30, Aceite vegetal 6, Sal 1.5'],
  ['carne-arroz', 'Carne de res asada con arroz y ensalada', 30, A, 'Carne de res 130, Arroz 80, Tomate 60, Lechuga 40, Limón 15, Aceite vegetal 6, Sal 1.5'],
  ['pasta-bolonesa', 'Pasta con carne molida y salsa de tomate', 30, AC, 'Pasta 90, Carne molida 100, Salsa de tomate 70, Cebolla 30, Zanahoria 30, Aceite vegetal 5'],
  ['garbanzos-guiso', 'Guiso de garbanzos con arroz', 80, A, 'Garbanzos 80, Arroz 70, Zanahoria 50, Tomate 60, Cebolla 30, Aceite vegetal 6, Sal 1.5'],
  ['arveja-arroz', 'Arveja guisada con arroz y yuca', 50, A, 'Arveja 70, Arroz 70, Yuca 100, Tomate 50, Cebolla 30, Aceite vegetal 6, Sal 1.5'],
  ['pasta-lentejas', 'Pasta con lentejas en salsa de tomate', 35, AC, 'Pasta 80, Lentejas 50, Salsa de tomate 70, Zanahoria 40, Cebolla 25, Aceite vegetal 5'],
  ['sancocho-verduras', 'Sancocho de verduras con arroz', 45, A, 'Papa 120, Yuca 100, Arracacha 80, Plátano 80, Arroz 60, Arveja 40, Cilantro 4, Sal 1.5'],
  ['sardinas-arroz', 'Sardinas guisadas con arroz y papa', 30, AC, 'Sardinas 100, Arroz 70, Papa 120, Tomate 60, Cebolla 30, Aceite vegetal 5'],
  ['cerdo-yuca', 'Cerdo con yuca y ensalada de repollo', 40, A, 'Carne de cerdo 130, Yuca 180, Repollo 60, Zanahoria 40, Limón 15, Aceite vegetal 6, Sal 1.5'],
  ['quinua-verduras', 'Quinua salteada con verduras y arveja', 25, AC, 'Quinua 70, Arveja 40, Pimentón 50, Zanahoria 50, Habichuela 50, Aceite vegetal 6, Sal 1'],
  ['salmon-quinua', 'Salmón con quinua y espinaca', 25, AC, 'Salmón 140, Quinua 70, Espinaca 50, Limón 15, Aceite vegetal 6'],

  ['huevos-cena', 'Huevos revueltos con arepa y aguacate', 10, C, 'Huevos 2, Arepa 1, Aguacate 60, Aceite vegetal 5'],
  ['crema-ahuyama', 'Crema de ahuyama con arepa y queso', 30, C, 'Ahuyama 200, Papa 80, Cebolla 30, Arepa 1, Queso campesino 40, Aceite vegetal 5, Sal 1'],
  ['arepa-pollo', 'Arepa rellena de pollo y aguacate', 25, C, 'Arepa 1.5, Pechuga de pollo 100, Aguacate 50, Tomate 40, Aceite vegetal 5'],
  ['sanduche', 'Sánduche de queso y tomate con fruta', 10, C, 'Pan 90, Queso campesino 50, Tomate 50, Lechuga 20, Manzana 150'],
  ['tortilla-papa', 'Tortilla de papa con ensalada', 30, C, 'Huevos 2, Papa 180, Cebolla 30, Lechuga 40, Tomate 50, Aceite vegetal 10, Sal 1'],
  ['atun-arroz', 'Arroz con atún y maíz tierno', 25, C, 'Atún 100, Arroz 80, Maíz tierno 50, Tomate 50, Cebolla 25, Aceite vegetal 5'],
  ['ensalada-garbanzos', 'Ensalada de garbanzos con aguacate', 20, C, 'Garbanzos 70, Aguacate 60, Tomate 60, Pepino 60, Limón 15, Aceite vegetal 6'],
  ['sopa-lentejas', 'Sopa de lentejas con papa y ahuyama', 40, C, 'Lentejas 60, Papa 120, Ahuyama 100, Zanahoria 40, Cebolla 25, Sal 1.5'],
  ['tacos-frijol', 'Tacos de fríjol con repollo y aguacate', 20, C, 'Tortillas de maíz 3, Frijoles 60, Repollo 50, Aguacate 50, Tomate 40, Limón 10'],
  ['arroz-verduras', 'Arroz salteado con verduras', 25, C, 'Arroz 80, Zanahoria 50, Habichuela 50, Brócoli 60, Ajo 4, Aceite vegetal 8, Sal 1'],

  ['banano-solo', 'Banano y mandarina', 5, X, 'Banano 110, Mandarina 120'],
  ['fruta-yogur', 'Mandarina y yogur', 5, X, 'Mandarina 120, Yogur 150'],
  ['bocadillo-queso', 'Bocadillo con queso', 5, X, 'Bocadillo 30, Queso campesino 30'],
  ['papaya-limon', 'Papaya con limón', 5, X, 'Papaya 180, Limón 10'],
  ['batido-mora', 'Batido de mora y banano', 5, X, 'Mora 100, Banano 80, Leche 150'],
  ['jugo-mango', 'Mango en trozos', 5, X, 'Mango 200'],
  ['arepa-aguacate', 'Arepa pequeña con aguacate', 10, X, 'Arepa 1, Aguacate 50'],
  ['zanahoria-garbanzos', 'Zanahoria y pepino con garbanzos tostados', 15, X, 'Zanahoria 60, Pepino 60, Garbanzos 30, Aceite vegetal 4'],
  ['manzana-almendras', 'Manzana con almendras', 5, X, 'Manzana 150, Almendras 25'],
];
