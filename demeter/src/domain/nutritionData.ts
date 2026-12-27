/** Subconjunto de USDA FoodData Central, SR Legacy (abril 2018). Dominio público.
 * https://fdc.nal.usda.gov/ — valores por 100 g. */
export type NutritionEntry = {
  aliases: string[];
  fdcId: number;
  sourceName: string;
  state: 'crudo' | 'cocido' | 'natural';
  kcal100g: number;
  gramsPerMl?: number;
  gramsPerUnit?: number;
};

export const NUTRITION_SOURCE = 'USDA FoodData Central, SR Legacy (2018)';

export const NUTRITION: NutritionEntry[] = [
  {"aliases": ["pechuga de pollo", "pechuga", "pechuga de pollo cruda", "pechuga pollo"], "fdcId": 171077, "sourceName": "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw", "state": "crudo", "kcal100g": 120},
  {"aliases": ["pechuga de pollo cocida", "pechuga cocida"], "fdcId": 171477, "sourceName": "Chicken, broilers or fryers, breast, meat only, cooked, roasted", "state": "cocido", "kcal100g": 165},
  {"aliases": ["arroz", "arroz blanco", "arroz crudo", "arroz blanco crudo"], "fdcId": 168877, "sourceName": "Rice, white, long-grain, regular, raw, enriched", "state": "crudo", "kcal100g": 365},
  {"aliases": ["arroz cocido", "arroz blanco cocido"], "fdcId": 168878, "sourceName": "Rice, white, long-grain, regular, enriched, cooked", "state": "cocido", "kcal100g": 130},
  {"aliases": ["huevo", "huevos", "huevo crudo", "huevos crudos"], "fdcId": 171287, "sourceName": "Egg, whole, raw, fresh", "state": "crudo", "kcal100g": 143, "gramsPerUnit": 50.0},
  {"aliases": ["huevo cocido", "huevos cocidos"], "fdcId": 173424, "sourceName": "Egg, whole, cooked, hard-boiled", "state": "cocido", "kcal100g": 155, "gramsPerUnit": 50},
  {"aliases": ["leche", "leche entera"], "fdcId": 171265, "sourceName": "Milk, whole, 3.25% milkfat, with added vitamin D", "state": "natural", "kcal100g": 61.0, "gramsPerMl": 1.0313},
  {"aliases": ["avena", "avena en hojuelas", "avena cruda"], "fdcId": 173904, "sourceName": "Cereals, oats, regular and quick, not fortified, dry", "state": "crudo", "kcal100g": 379},
  {"aliases": ["banano", "bananos", "banana"], "fdcId": 173944, "sourceName": "Bananas, raw", "state": "crudo", "kcal100g": 89.0},
  {"aliases": ["platano", "platanos", "platano maduro"], "fdcId": 169130, "sourceName": "Plantains, yellow, raw", "state": "crudo", "kcal100g": 122},
  {"aliases": ["papa", "papas", "papa cruda"], "fdcId": 170026, "sourceName": "Potatoes, flesh and skin, raw", "state": "crudo", "kcal100g": 77.0},
  {"aliases": ["tomate", "tomates"], "fdcId": 170457, "sourceName": "Tomatoes, red, ripe, raw, year round average", "state": "crudo", "kcal100g": 18.0},
  {"aliases": ["cebolla", "cebollas", "cebolla cabezona"], "fdcId": 170000, "sourceName": "Onions, raw", "state": "crudo", "kcal100g": 40.0},
  {"aliases": ["zanahoria", "zanahorias"], "fdcId": 170393, "sourceName": "Carrots, raw", "state": "crudo", "kcal100g": 41.0},
  {"aliases": ["espinaca", "espinacas"], "fdcId": 168462, "sourceName": "Spinach, raw", "state": "crudo", "kcal100g": 23.0},
  {"aliases": ["brocoli"], "fdcId": 170379, "sourceName": "Broccoli, raw", "state": "crudo", "kcal100g": 34.0},
  {"aliases": ["lenteja", "lentejas", "lentejas crudas", "lentejas secas"], "fdcId": 172420, "sourceName": "Lentils, raw", "state": "crudo", "kcal100g": 352},
  {"aliases": ["lentejas cocidas", "lenteja cocida"], "fdcId": 172421, "sourceName": "Lentils, mature seeds, cooked, boiled, without salt", "state": "cocido", "kcal100g": 116},
  {"aliases": ["garbanzo", "garbanzos", "garbanzos secos"], "fdcId": 173756, "sourceName": "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw", "state": "crudo", "kcal100g": 378},
  {"aliases": ["frijoles negros", "frijol negro"], "fdcId": 173734, "sourceName": "Beans, black, mature seeds, raw", "state": "crudo", "kcal100g": 341},
  {"aliases": ["aguacate"], "fdcId": 171705, "sourceName": "Avocados, raw, all commercial varieties", "state": "crudo", "kcal100g": 160},
  {"aliases": ["aceite de oliva"], "fdcId": 171413, "sourceName": "Oil, olive, salad or cooking", "state": "natural", "kcal100g": 884},
  {"aliases": ["aceite", "aceite vegetal"], "fdcId": 172370, "sourceName": "Oil, vegetable, soybean, refined", "state": "natural", "kcal100g": 884},
  {"aliases": ["ajo"], "fdcId": 169230, "sourceName": "Garlic, raw", "state": "crudo", "kcal100g": 149},
  {"aliases": ["cilantro"], "fdcId": 169997, "sourceName": "Coriander (cilantro) leaves, raw", "state": "crudo", "kcal100g": 23.0},
  {"aliases": ["pimenton", "pimenton rojo"], "fdcId": 170108, "sourceName": "Peppers, sweet, red, raw", "state": "crudo", "kcal100g": 26.0},
  {"aliases": ["lechuga", "lechuga romana"], "fdcId": 169247, "sourceName": "Lettuce, cos or romaine, raw", "state": "crudo", "kcal100g": 17.0},
  {"aliases": ["yogur", "yogurt", "yogur natural"], "fdcId": 171284, "sourceName": "Yogurt, plain, whole milk", "state": "natural", "kcal100g": 61.0},
  {"aliases": ["queso fresco", "queso campesino"], "fdcId": 172223, "sourceName": "Cheese, fresh, queso fresco", "state": "natural", "kcal100g": 299},
  {"aliases": ["carne molida", "carne molida cruda"], "fdcId": 174036, "sourceName": "Beef, ground, 80% lean meat / 20% fat, raw", "state": "crudo", "kcal100g": 254},
  {"aliases": ["tilapia"], "fdcId": 175176, "sourceName": "Fish, tilapia, raw", "state": "crudo", "kcal100g": 96.0},
  {"aliases": ["atun", "atun en agua"], "fdcId": 171986, "sourceName": "Fish, tuna, light, canned in water, without salt, drained solids", "state": "cocido", "kcal100g": 116},
  {"aliases": ["tofu", "tofu firme"], "fdcId": 172475, "sourceName": "Tofu, raw, firm, prepared with calcium sulfate", "state": "crudo", "kcal100g": 144},
  {"aliases": ["pasta", "pasta cruda", "espagueti", "espaguetis"], "fdcId": 169736, "sourceName": "Pasta, dry, enriched", "state": "crudo", "kcal100g": 371},
  {"aliases": ["pasta cocida"], "fdcId": 169737, "sourceName": "Pasta, cooked, enriched, without added salt", "state": "cocido", "kcal100g": 158},
  {"aliases": ["pan", "pan blanco", "pan tajado"], "fdcId": 174924, "sourceName": "Bread, white, commercially prepared (includes soft bread crumbs)", "state": "natural", "kcal100g": 266},
  {"aliases": ["harina de maiz"], "fdcId": 169694, "sourceName": "Corn flour, masa, enriched, white", "state": "crudo", "kcal100g": 363},
  {"aliases": ["manzana", "manzanas"], "fdcId": 171688, "sourceName": "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)", "state": "crudo", "kcal100g": 52.0},
  {"aliases": ["naranja", "naranjas"], "fdcId": 169097, "sourceName": "Oranges, raw, all commercial varieties", "state": "crudo", "kcal100g": 47.0},
  {"aliases": ["limon"], "fdcId": 167746, "sourceName": "Lemons, raw, without peel", "state": "crudo", "kcal100g": 29.0},
  {"aliases": ["yuca"], "fdcId": 169985, "sourceName": "Cassava, raw", "state": "crudo", "kcal100g": 160},
  {"aliases": ["calabacin", "zucchini"], "fdcId": 169291, "sourceName": "Squash, summer, zucchini, includes skin, raw", "state": "crudo", "kcal100g": 17.0},
  {"aliases": ["pepino"], "fdcId": 168409, "sourceName": "Cucumber, with peel, raw", "state": "crudo", "kcal100g": 15.0},
  {"aliases": ["champinones", "champinon"], "fdcId": 169251, "sourceName": "Mushrooms, white, raw", "state": "crudo", "kcal100g": 22.0},
  {"aliases": ["quinua", "quinoa"], "fdcId": 168874, "sourceName": "Quinoa, uncooked", "state": "crudo", "kcal100g": 368},
  {"aliases": ["mani"], "fdcId": 172430, "sourceName": "Peanuts, all types, raw", "state": "crudo", "kcal100g": 567},
  {"aliases": ["miso", "pasta miso"], "fdcId": 172442, "sourceName": "Miso", "state": "natural", "kcal100g": 198},
  {"aliases": ["azucar"], "fdcId": 169655, "sourceName": "Sugars, granulated", "state": "natural", "kcal100g": 387},
  {"aliases": ["sal"], "fdcId": 173468, "sourceName": "Salt, table", "state": "natural", "kcal100g": 0.0},
  {"aliases": ["fresa", "fresas"], "fdcId": 167762, "sourceName": "Strawberries, raw", "state": "crudo", "kcal100g": 32.0},
  {"aliases": ["pina"], "fdcId": 169124, "sourceName": "Pineapple, raw, all varieties", "state": "crudo", "kcal100g": 50.0},
  {"aliases": ["maiz", "maiz tierno"], "fdcId": 169998, "sourceName": "Corn, sweet, yellow, raw", "state": "crudo", "kcal100g": 86.0},
  {"aliases": ["repollo", "col"], "fdcId": 169975, "sourceName": "Cabbage, raw", "state": "crudo", "kcal100g": 25.0},
  {"aliases": ["mantequilla"], "fdcId": 173430, "sourceName": "Butter, without salt", "state": "natural", "kcal100g": 717},
  {"aliases": ["miel"], "fdcId": 169640, "sourceName": "Honey", "state": "natural", "kcal100g": 304},
  {"aliases": ["bebida de soya", "leche de soya"], "fdcId": 172446, "sourceName": "Soymilk, original and vanilla, unfortified", "state": "natural", "kcal100g": 54.0, "gramsPerMl": 1.0271},
];
