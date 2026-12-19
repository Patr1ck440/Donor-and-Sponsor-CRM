export const LOCALES = ["ro", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ro";
export const LOCALE_COOKIE = "locale";

/**
 * Un fișier de traduceri per modul, ca să nu ne călcăm pe picioare la merge.
 * Adăugați un namespace nou aici și în messages/ro + messages/en.
 */
export const NAMESPACES = [
  "common",
  "auth",
  "settings",
  "crm",
  "objectives",
  "ai",
  "flows",
  "landing",
] as const;

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}
