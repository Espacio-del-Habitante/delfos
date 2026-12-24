/** Búsqueda simple es-CO (sin acentos). */

export function normalizeSearch(text: string) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
}

export function textMatches(haystack: string, query: string) {
  const q = normalizeSearch(query);
  if (!q) return true;
  return normalizeSearch(haystack).includes(q);
}

export function tripMatchesSearch(
  trip: { storeName?: string; items?: Array<{ name?: string }> },
  query: string,
) {
  const q = normalizeSearch(query);
  if (!q) return true;
  if (textMatches(trip.storeName || '', q)) return true;
  return (trip.items || []).some((it) => textMatches(it.name || '', q));
}
