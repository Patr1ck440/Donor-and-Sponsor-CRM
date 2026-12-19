import { eq } from "drizzle-orm";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOllama } from "ollama-ai-provider-v2";
import type { LanguageModel } from "ai";
import { db } from "@/db";
import { setting } from "@/db/schema";

/**
 * Alegerea modelului AI. Implicit: Ollama local (datele nu ies din PC).
 * Cu cheie API: Anthropic sau OpenAI. Setarea "ai.provider" din DB are prioritate față de .env.
 *
 * Proprietar: partea 3. TODO: cheia API salvată criptat în DB, comutator „mod strict local”.
 */
export type AiProviderName = "ollama" | "anthropic" | "openai";

export interface AiConfig {
  provider: AiProviderName;
  model: string;
  /** true dacă datele trimise modelului ies din PC */
  external: boolean;
}

export async function getAiConfig(): Promise<AiConfig> {
  const row = await db.query.setting.findFirst({ where: eq(setting.key, "ai.provider") });
  const saved = (row?.value ?? {}) as Partial<{ provider: AiProviderName; model: string }>;
  const provider = (saved.provider ?? process.env.AI_PROVIDER ?? "ollama") as AiProviderName;
  const model =
    saved.model ??
    {
      ollama: process.env.OLLAMA_MODEL ?? "llama3.1:8b",
      anthropic: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
      openai: process.env.OPENAI_MODEL ?? "gpt-5-mini",
    }[provider];
  return { provider, model, external: provider !== "ollama" };
}

export function modelFor(config: AiConfig): LanguageModel {
  switch (config.provider) {
    case "anthropic":
      return createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(config.model);
    case "openai":
      return createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(config.model);
    case "ollama":
    default:
      return createOllama({ baseURL: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/api" })(
        config.model,
      );
  }
}

/** Modelul configurat acum. */
export async function getModel() {
  const config = await getAiConfig();
  return { model: modelFor(config), config };
}
