import {
  parseRecipesJson,
  recipesFromCart,
  type RecipeIdea,
} from '../domain/recipes';
import { normalizeShopProfile, type ShopProfileId } from '../domain/shopProfiles';
import { friendlyError, friendlyNotice } from '../shared/appError';
import { buildRecipesPrompt } from '../domain/aiPrompts';
import { aiReady, completeJson } from './aiComplete';
import { attachRecipeImages } from './recipeImages';
import { getAiSettings, getActiveTrip, getPlanning, getState } from './store';
import { foodConflict, profileForAi } from '../domain/planning';
import { appendDietaryPrompt } from '../domain/aiPrompts';

export type { RecipeIdea };

export type ProposeRecipesResult = {
  recipes: RecipeIdea[];
  source: 'ai' | 'local';
  /** Aviso de app (toast), nunca stack técnico. */
  notice?: string;
  noticeTone?: 'info' | 'warn' | 'error';
};

/** Bajo demanda: IA si está lista; si no, heurística local + imágenes opcionales. */
export async function proposeRecipes(opts?: {
  profile?: ShopProfileId | string;
}): Promise<ProposeRecipesResult> {
  const trip = getActiveTrip();
  const dietary = getPlanning().profile;
  const items = (trip?.items || []).filter((item) => !foodConflict(dietary, [item.name]));
  const profile = normalizeShopProfile(
    opts?.profile ?? getState().settings.shopProfile,
  );

  if (!items.length) {
    return {
      recipes: [],
      source: 'local',
      notice: friendlyNotice('empty-cart'),
      noticeTone: 'warn',
    };
  }

  const compatible = (r: RecipeIdea) =>
    !foodConflict(getPlanning().profile, [r.title, ...r.uses, ...r.missing, ...r.steps, r.description]);
  const local = recipesFromCart(items, profile, dietary ? 20 : 3).filter(compatible).slice(0, 3);
  const ai = getAiSettings();

  let recipes = local;
  let source: 'ai' | 'local' = 'local';
  let notice: string | undefined;
  let noticeTone: ProposeRecipesResult['noticeTone'];

  if (aiReady(ai)) {
    try {
      const basePrompt = buildRecipesPrompt(items, profile);
      const raw = await completeJson(ai, dietary ? appendDietaryPrompt(basePrompt, profileForAi(dietary)) : basePrompt, undefined, { feature: 'recetas' });
      const parsed = parseRecipesJson(raw).filter(compatible);
      if (parsed.length) {
        recipes = parsed;
        source = 'ai';
      } else {
        notice = 'La IA se enredó · te dejamos ideas caseras del carrito';
        noticeTone = 'warn';
      }
    } catch (e) {
      notice = friendlyError(e, friendlyNotice('ai-fallback'));
      // Si friendlyError devolvió mensaje genérico de red, preferir el notice de fallback
      if (/señal|demoró|servicio|conexión|tardó/i.test(notice)) {
        notice = friendlyNotice('ai-fallback');
      }
      noticeTone = 'warn';
    }
  }

  try {
    recipes = await attachRecipeImages(recipes, 3);
  } catch {
    // sin imagen no es error de app
  }

  return { recipes, source, notice, noticeTone };
}
