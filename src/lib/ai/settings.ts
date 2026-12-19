import { eq } from "drizzle-orm";
import { db } from "@/db";
import { setting } from "@/db/schema";
import { decryptSecret } from "./crypto";

/**
 * Acces la tabela `setting` (partea 1) pentru setările AI.
 * Chei folosite:
 *  - ai.provider      { provider, model }  (compatibil cu scheletul existent)
 *  - ai.strict_local  boolean
 *  - ai.api_key.anthropic / ai.api_key.openai  (cheia criptată)
 */
export const AI_PROVIDER_KEY = "ai.provider";
export const AI_STRICT_LOCAL_KEY = "ai.strict_local";
export const apiKeySettingKey = (provider: string) => `ai.api_key.${provider}`;

export async function getSetting<T = unknown>(key: string): Promise<T | undefined> {
  const row = await db.query.setting.findFirst({ where: eq(setting.key, key) });
  return row?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown, userId?: string | null) {
  await db
    .insert(setting)
    .values({ key, value, updatedBy: userId ?? null, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: setting.key,
      set: { value, updatedBy: userId ?? null, updatedAt: new Date() },
    });
}

export async function getSavedEncryptedApiKey(provider: string): Promise<string | null> {
  const value = await getSetting<unknown>(apiKeySettingKey(provider));
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Cheia API din DB (decriptată) sau, dacă nu există, cea din .env. */
export async function getApiKey(provider: "anthropic" | "openai"): Promise<string | null> {
  const stored = await getSavedEncryptedApiKey(provider);
  if (stored) {
    try {
      return decryptSecret(stored);
    } catch (err) {
      console.error("[ai] nu am putut decripta cheia API salvată:", err);
    }
  }
  const fromEnv = provider === "anthropic" ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
  return fromEnv && fromEnv.trim() ? fromEnv.trim() : null;
}

export async function hasApiKey(provider: "anthropic" | "openai"): Promise<boolean> {
  return (await getApiKey(provider)) !== null;
}
