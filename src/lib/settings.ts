import { eq } from "drizzle-orm";
import { db } from "@/db";
import { setting } from "@/db/schema";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { audit } from "./audit";

/** Cheile setărilor globale folosite de platformă și de celelalte module. */
export const SETTING_KEYS = {
  baseCurrency: "currency.base",
  enabledCurrencies: "currency.enabled",
  defaultLocale: "locale.default",
} as const;

/**
 * Citește o setare globală (tabela `setting`). Dacă nu există, întoarce valoarea implicită.
 * Folosită și de părțile 3 (setări AI) și 4 (reguli anti-spam).
 */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.query.setting.findFirst({ where: eq(setting.key, key) });
  if (!row || row.value === null || row.value === undefined) return fallback;
  return row.value as T;
}

/**
 * Salvează o setare globală. Fiecare apel scrie și în jurnalul de audit.
 * `userId` este utilizatorul care a făcut modificarea (null pentru procese de fundal).
 */
export async function setSetting(key: string, value: unknown, userId: string | null = null) {
  const previousRow = await db.query.setting.findFirst({ where: eq(setting.key, key) });
  const previous = previousRow?.value ?? null;
  const now = new Date();
  await db
    .insert(setting)
    .values({ key, value, updatedBy: userId, updatedAt: now })
    .onConflictDoUpdate({
      target: setting.key,
      set: { value, updatedBy: userId, updatedAt: now },
    });
  await audit({
    userId,
    action: "setting.update",
    entity: "setting",
    entityId: key,
    changes: { key, value, previous },
  });
}

/** Limba implicită pentru conturile noi (setarea `locale.default`, implicit română). */
export async function getDefaultLocale(): Promise<Locale> {
  const value = await getSetting<string>(SETTING_KEYS.defaultLocale, DEFAULT_LOCALE);
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
