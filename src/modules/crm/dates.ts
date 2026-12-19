/** Date calendaristice în fusul hospice-ului (Europe/Bucharest), format ISO YYYY-MM-DD. */

export const CRM_TIME_ZONE = "Europe/Bucharest";

export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CRM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function addDaysIso(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Data (YYYY-MM-DD) la momentul local al zilei, pentru `occurredAt`. */
export function isoDayToDate(day: string, opts: { endOfDay?: boolean } = {}): Date {
  if (opts.endOfDay) return new Date(`${day}T20:59:00+02:00`);
  return new Date(`${day}T12:00:00+02:00`);
}
