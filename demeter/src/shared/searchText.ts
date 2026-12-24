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
  const hay = normalizeSearch(haystack);
  if (q.length <= 3) {
    return new RegExp(`(?:^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`).test(hay);
  }
  return hay.includes(q);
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
