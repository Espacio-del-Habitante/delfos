import { buildProductPhotoPrompt } from '../domain/aiPrompts';
import {
  normalizeCompareProduct,
  parseProductExtraction,
  type CompareProduct,
  type ProductExtraction,
} from '../domain/compareProducts';
import { foodCategory, foodKey } from '../domain/food';
import { foodConflict } from '../domain/planning';
import { aiReady, completeJson } from './aiComplete';
import type { AiSettings } from './aiSettings';
import { addPlannedItems, getActiveTrip, getAiSettings, getPlanning } from './store';

export type CompareErrorCode = 'invalid_response' | 'timeout' | 'unavailable' | 'invalid_product';

export class CompareError extends Error {
  code: CompareErrorCode;
  constructor(code: CompareErrorCode) {
    super(code);
    this.name = 'CompareError';
    this.code = code;
  }
}

/** Devuelve una vista previa validada. No persiste datos. */
export async function analyzeProductPhoto(
  image: string,
  ai: AiSettings = getAiSettings(),
  timeoutMs = 45000,
): Promise<ProductExtraction> {
  if (!aiReady(ai)) throw new CompareError('unavailable');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let raw: string;
  try {
    raw = await Promise.race([
      completeJson(ai, buildProductPhotoPrompt(), { dataUrl: image }, { feature: 'comparacion' }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CompareError('timeout')), timeoutMs);
      }),
    ]);
  } catch (e) {
    if (e instanceof CompareError) throw e;
    const message = e instanceof Error ? e.message : '';
    if (/timeout|timed out|abort/i.test(message)) throw new CompareError('timeout');
    throw new CompareError('unavailable');
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (typeof raw !== 'string') throw new CompareError('invalid_response');
  const parsed = parseProductExtraction(raw);
  if (!parsed) throw new CompareError('invalid_response');
  return parsed;
}

export function comparisonCartConflict(product: CompareProduct) {
  return foodConflict(getPlanning().profile, [product.name, product.brand || '']);
}

export function comparisonCartDuplicate(product: CompareProduct) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') return false;
  return trip.items.some((item) => foodKey(item.name) === foodKey(product.name));
}

/** Solo se llama después de una acción explícita del usuario. */
export async function addComparedProductsToCart(
  products: CompareProduct[],
  opts: { allowDuplicate?: boolean } = {},
) {
  if (!products.length) throw new CompareError('invalid_product');
  const items = products.map((product) => {
    const p = normalizeCompareProduct(product);
    if (!p) throw new CompareError('invalid_product');
    return {
      name: p.name,
      qty: 1,
      unit: p.packCount > 1 ? 'paq' : 'und',
      category: foodCategory(p.name),
      // Precio visto en la etiqueta o escrito por el usuario, y confirmado por él.
      amount: p.price,
      brand: p.brand,
      packQty: p.totalContent,
      packUnit: p.unit,
    };
  });
  if (!opts.allowDuplicate) {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const [i, item] of items.entries()) {
      const key = foodKey(item.name);
      if (seen.has(key) || comparisonCartDuplicate(products[i])) duplicates.push(item.name);
      seen.add(key);
    }
    // No guardar una parte de la selección si hay repetidos pendientes de confirmar.
    if (duplicates.length) return { added: 0, skipped: duplicates };
  }
  return addPlannedItems(items, { skipDuplicates: !opts.allowDuplicate });
}
