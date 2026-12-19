"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { setting } from "@/db/schema";
import {
  AI_PROVIDER_KEY,
  AI_PROVIDERS,
  AI_STRICT_LOCAL_KEY,
  AiError,
  DEFAULT_MODELS,
  apiKeySettingKey,
  askAi,
  encryptSecret,
  setSetting,
  type AiProviderName,
} from "@/lib/ai";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/session";

const PATH = "/settings/ai";

const settingsSchema = z.object({
  provider: z.enum(["ollama", "anthropic", "openai"]),
  model: z.string().trim().max(120).optional().default(""),
  strictLocal: z.boolean(),
  apiKey: z.string().trim().max(400).optional().default(""),
});

export interface AiSettingsState {
  ok?: boolean;
  savedAt?: number;
  error?: "invalid" | "save_failed";
}

/** Salvează furnizorul, modelul, modul strict local și (opțional) cheia API criptată. */
export async function saveAiSettingsAction(
  _prev: AiSettingsState,
  formData: FormData,
): Promise<AiSettingsState> {
  const user = await requirePermission("ai.settings");
  const parsed = settingsSchema.safeParse({
    provider: formData.get("provider"),
    model: formData.get("model") ?? "",
    strictLocal: formData.get("strictLocal") === "on" || formData.get("strictLocal") === "true",
    apiKey: formData.get("apiKey") ?? "",
  });
  if (!parsed.success) return { error: "invalid" };
  const input = parsed.data;
  const provider = input.provider as AiProviderName;
  const model = input.model || DEFAULT_MODELS[provider];
  if (!AI_PROVIDERS.includes(provider)) return { error: "invalid" };

  try {
    await setSetting(AI_PROVIDER_KEY, { provider, model }, user.id);
    await setSetting(AI_STRICT_LOCAL_KEY, input.strictLocal, user.id);
    await audit({
      userId: user.id,
      action: "ai.settings.update",
      entity: "setting",
      entityId: AI_PROVIDER_KEY,
      changes: { provider, model, strictLocal: input.strictLocal },
    });

    if (input.apiKey && provider !== "ollama") {
      const encrypted = encryptSecret(input.apiKey);
      await setSetting(apiKeySettingKey(provider), encrypted, user.id);
      await audit({
        userId: user.id,
        action: "ai.api_key.set",
        entity: "setting",
        entityId: apiKeySettingKey(provider),
        changes: { provider, keyLast4: input.apiKey.slice(-4) },
      });
    }

    revalidatePath(PATH);
    return { ok: true, savedAt: Date.now() };
  } catch (err) {
    console.error("[ai settings] save:", err);
    return { error: "save_failed" };
  }
}

export interface RemoveKeyState {
  ok?: boolean;
  error?: string;
}

/** Șterge cheia API salvată în DB pentru furnizorul indicat (cheia din .env rămâne neatinsă). */
export async function removeApiKeyAction(
  _prev: RemoveKeyState,
  formData: FormData,
): Promise<RemoveKeyState> {
  const user = await requirePermission("ai.settings");
  const provider = String(formData.get("provider") ?? "");
  if (provider !== "anthropic" && provider !== "openai") return { error: "invalid" };
  try {
    const key = apiKeySettingKey(provider);
    await db.delete(setting).where(eq(setting.key, key));
    await audit({
      userId: user.id,
      action: "ai.api_key.remove",
      entity: "setting",
      entityId: key,
      changes: { provider },
    });
    revalidatePath(PATH);
    return { ok: true };
  } catch (err) {
    console.error("[ai settings] remove key:", err);
    return { error: "save_failed" };
  }
}

export interface TestAiState {
  ok?: boolean;
  reply?: string;
  errorCode?: string;
  testedAt?: number;
}

/** Testează modelul configurat acum (cheie din DB / .env, mod strict local). */
export async function testAiAction(): Promise<TestAiState> {
  const user = await requirePermission("ai.settings");
  try {
    const reply = await askAi({
      purpose: "settings.test",
      system: "Răspunde foarte scurt, într-o propoziție.",
      prompt: "Confirmă în limba română că funcționezi, cu textul: «Sunt gata să ajut.»",
      userId: user.id,
    });
    await audit({
      userId: user.id,
      action: "ai.test",
      entity: "ai",
      entityId: null,
      changes: { ok: true },
    });
    return { ok: true, reply: reply.trim().slice(0, 300), testedAt: Date.now() };
  } catch (err) {
    const code = err instanceof AiError ? err.code : "provider_error";
    console.warn("[ai settings] test failed:", err instanceof Error ? err.message : err);
    await audit({
      userId: user.id,
      action: "ai.test",
      entity: "ai",
      entityId: null,
      changes: { ok: false, code },
    });
    return { ok: false, errorCode: code, testedAt: Date.now() };
  }
}
