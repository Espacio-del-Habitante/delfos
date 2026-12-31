/** Fecha de vencimiento dicha dentro de la misma frase del producto. */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTH = `${MONTHS.join('|')}|setiembre`;
const CUE = String.raw`(?:(?:y|que|con)\s+)?(?:(?:fecha\s+de\s+)?(?:vencimiento|caducidad|expiracion)|(?:se\s+)?(?:vence|vencen|caduca|caducan|expira|expiran)|vence(?:n)?|venc\.?|vto\.?|consumir\s+antes\s+del?)(?:\s+(?:es|el|en|para|del|de|dia|fecha|dentro\s+de|dentro))*\s*:?\s*`;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function build(y: number | null, m: number, d: number, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let year = y == null ? today.getFullYear() : y < 100 ? 2000 + y : y;
  let date = new Date(year, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  // Sin año, una fecha ya pasada se entiende como la del año siguiente.
  if (y == null && date < today) date = new Date(++year, m - 1, d);
  return iso(date);
}

const monthOf = (w: string) => (w === 'setiembre' ? 9 : MONTHS.indexOf(w) + 1);

/** Recibe texto en minúsculas, sin tildes y con números en dígitos. */
export function extractExpiry(text: string, now = new Date()): { text: string; date: string } | null {
  const cut = (m: RegExpMatchArray, date: string | null) =>
    date ? { text: `${text.slice(0, m.index)} ${text.slice(m.index! + m[0].length)}`.replace(/\s+/g, ' ').trim(), date } : null;
  let m = text.match(new RegExp(String.raw`\b${CUE}(\d{4})-(\d{1,2})-(\d{1,2})\b`));
  if (m) return cut(m, build(+m[1], +m[2], +m[3], now));
  m = text.match(new RegExp(String.raw`\b${CUE}(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d{4}|\d{2}))?\b`));
  if (m) return cut(m, build(m[3] ? +m[3] : null, +m[2], +m[1], now));
  m = text.match(new RegExp(String.raw`\b${CUE}(\d{1,2}|primero)\s+(?:de\s+)?(${MONTH})(?:\s+(?:de|del)?\s*(\d{4}))?\b`));
  if (m) return cut(m, build(m[3] ? +m[3] : null, monthOf(m[2]), m[1] === 'primero' ? 1 : +m[1], now));
  m = text.match(new RegExp(String.raw`\b${CUE}(\d{1,3})\s+(dias?|semanas?|mes(?:es)?)\b`));
  if (m) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const n = +m[1];
    if (m[2].startsWith('mes')) d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + n * (m[2].startsWith('semana') ? 7 : 1));
    return cut(m, iso(d));
  }
  m = text.match(new RegExp(String.raw`\b${CUE}(pasado manana|manana|hoy)\b`));
  if (m) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (m[1] === 'hoy' ? 0 : m[1] === 'manana' ? 1 : 2));
    return cut(m, iso(d));
  }
  return null;
}
