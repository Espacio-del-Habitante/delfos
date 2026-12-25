import { recipesAiPrompt } from './recipes';
import type { ShopProfileId } from './shopProfiles';

type PromptCard = {
  i: number;
  title: string;
  store: string;
  url: string;
  snippet: string;
  approx: number | null;
};

/** Registro de prompts. La pantalla no arma texto para el modelo. */
export const AI_PROMPTS = {
  recipes: {
    id: 'recipes',
    version: 1,
    purpose: 'Proponer recetas con lo que hay en el carrito',
    inputs: ['items', 'profile'],
    output: '{"recipes":[{"title":"","minutes":20,"uses":[],"missing":[],"description":"","emoji":"","steps":[],"vibe":""}]}',
  },
  priceCards: {
    id: 'price-cards',
    version: 1,
    purpose: 'Ordenar resultados de precio en tarjetas cortas',
    inputs: ['query', 'hits'],
    output: '{"cards":[{"i":0,"title":"","store":"","price":0,"summary":""}]}',
  },
} as const;

export function buildRecipesPrompt(
  items: Array<{ name: string }>,
  profile: ShopProfileId | string,
) {
  return recipesAiPrompt(items, profile);
}

export function buildPriceCardsPrompt(query: string, hits: PromptCard[]) {
  return `Eres un asistente de mercado en Colombia.
Producto buscado: "${query}"
Resultados crudos:
${JSON.stringify(hits)}

Devuelve SOLO un JSON con esta forma:
${AI_PROMPTS.priceCards.output}

Reglas:
- Máximo 6 cards, solo ofertas útiles de supermercado/precio.
- price en COP entero o null si no hay monto claro.
- summary máximo 90 caracteres, español, sin URLs ni hostnames.
- title corto (sin SEO basura).
- Usa el índice i del resultado original.`;
}

export type SearchCard = {
  i: number;
  title: string;
  store: string;
  price: number | null;
  summary: string;
};

/** Acepta solo tarjetas con índice entero. Una card rota no entra. */
export function parseSearchCardsJson(raw: string): SearchCard[] {
  try {
    const parsed = JSON.parse(String(raw || '')) as { cards?: unknown };
    if (!Array.isArray(parsed.cards)) return [];
    const out: SearchCard[] = [];
    for (const row of parsed.cards) {
      if (!row || typeof row !== 'object') continue;
      const card = row as Record<string, unknown>;
      const i = Number(card.i);
      if (!Number.isInteger(i) || i < 0) continue;
      const priceN = card.price == null || card.price === '' ? null : Number(card.price);
      out.push({
        i,
        title: String(card.title || '').trim(),
        store: String(card.store || '').trim(),
        price: priceN != null && Number.isFinite(priceN) ? priceN : null,
        summary: String(card.summary || '').trim(),
      });
      if (out.length === 6) break;
    }
    return out;
  } catch {
    return [];
  }
}
