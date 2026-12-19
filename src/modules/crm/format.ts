/** Formatare dată/oră pentru UI (fără dependențe de server). */

export type CrmLocale = "ro" | "en";

export function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatCrmDate(
  value: Date | string | null | undefined,
  locale: CrmLocale,
  withTime = false,
): string {
  const d = toDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Bucharest",
  }).format(d);
}

/** Pentru input-uri datetime-local: YYYY-MM-DDTHH:mm în ora României. */
export function toDateTimeLocalValue(value: Date | string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}
