/** Zona de negocio de MercApp. Colombia no usa horario de verano. */
export const APP_TZ = 'America/Bogota';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function bogotaYmd(iso?: string | Date | null) {
  if (iso == null || iso === '') return null;
  if (typeof iso === 'string' && DATE_ONLY.test(iso)) {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day };
  }
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

/** Clave YYYY-MM en America/Bogota. */
export function monthKeyBogota(iso?: string | Date | null) {
  const ymd = bogotaYmd(iso);
  if (!ymd) return null;
  return `${ymd.year}-${String(ymd.month).padStart(2, '0')}`;
}

export function bogotaDateOnly(iso?: string | Date | null) {
  const ymd = bogotaYmd(iso ?? new Date());
  if (!ymd) return null;
  return `${ymd.year}-${String(ymd.month).padStart(2, '0')}-${String(ymd.day).padStart(2, '0')}`;
}

export function isCurrentMonthBogota(monthKey: string, now: Date = new Date()) {
  return monthKeyBogota(now) === monthKey;
}

export function nextMonthKey(monthKey: string) {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return null;
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return `${next.y}-${String(next.m).padStart(2, '0')}`;
}

export function previousMonthKey(monthKey: string) {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return null;
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return `${prev.y}-${String(prev.m).padStart(2, '0')}`;
}
