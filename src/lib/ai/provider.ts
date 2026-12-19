import { eq } from "drizzle-orm";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOllama } from "ollama-ai-provider-v2";
import type { LanguageModel } from "ai";
import { db } from "@/db";
import { setting } from "@/db/schema";
import { AI_STRICT_LOCAL_KEY, getApiKey } from "./settings";

/**
 * Alegerea modelului AI. Implicit: Ollama local (datele nu ies din PC).
 * Cu cheie API: Anthropic sau OpenAI. Setarea "ai.provider" din DB are prioritate față de .env.
 * Cheia API se păstrează criptat în tabela `setting`, iar „modul strict local” blochează orice apel extern.
 */
export type AiProviderName = "ollama" | "anthropic" | "openai";

export const AI_PROVIDERS: AiProviderName[] = ["ollama", "anthropic", "openai"];

export const DEFAULT_MODELS: Record<AiProviderName, string> = {
  ollama: process.env.OLLAMA_MODEL ?? "llama3.1:8b",
  anthropic: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
  openai: process.env.OPENAI_MODEL ?? "gpt-5-mini",
};

export const PROVIDER_LABELS: Record<AiProviderName, string> = {
  ollama: "Ollama (local)",
  anthropic: "Anthropic (cheie API)",
  openai: "OpenAI (cheie API)",
};

export interface AiConfig {
  provider: AiProviderName;
  model: string;
  /** true dacă datele trimise modelului ies din PC */
  external: boolean;
  /** Mod strict local: blochează orice apel extern, chiar dacă există cheie API. */
  strictLocal: boolean;
}

export type AiErrorCode = "strict_local" | "missing_api_key" | "invalid_provider" | "provider_error";

export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}

function isProviderName(value: unknown): value is AiProviderName {
  return value === "ollama" || value === "anthropic" || value === "openai";
}

export async function getAiConfig(): Promise<AiConfig> {
  const [row, strictRow] = await Promise.all([
    db.query.setting.findFirst({ where: eq(setting.key, "ai.provider") }),
    db.query.setting.findFirst({ where: eq(setting.key, AI_STRICT_LOCAL_KEY) }),
  ]);
  const saved = (row?.value ?? {}) as Partial<{ provider: unknown; model: unknown }>;
  const fromEnv = process.env.AI_PROVIDER;
  const candidate = saved.provider ?? fromEnv ?? "ollama";
  const provider: AiProviderName = isProviderName(candidate) ? candidate : "ollama";
  const savedModel = typeof saved.model === "string" && saved.model.trim() ? saved.model.trim() : null;
  const model = savedModel ?? DEFAULT_MODELS[provider];
  const strictLocal = strictRow?.value === true;
  return { provider, model, external: provider !== "ollama", strictLocal };
}

/** Construiește modelul language model. Cheia API poate veni din DB (decriptată) sau din .env. */
export function modelFor(config: AiConfig, apiKey?: string | null): LanguageModel {
  switch (config.provider) {
    case "anthropic": {
      const key = apiKey ?? process.env.ANTHROPIC_API_KEY;
      if (!key) throw new AiError("missing_api_key", "Lipsește cheia API Anthropic.");
      return createAnthropic({ apiKey: key })(config.model);
    }
    case "openai": {
      const key = apiKey ?? process.env.OPENAI_API_KEY;
      if (!key) throw new AiError("missing_api_key", "Lipsește cheia API OpenAI.");
      return createOpenAI({ apiKey: key })(config.model);
    }
    case "ollama":
    default:
      return createOllama({ baseURL: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/api" })(
        config.model,
      );
  }
}

/** Modelul configurat acum, cu verificarea modului strict local și a cheii API. */
export async function getModel() {
  const config = await getAiConfig();
  if (config.strictLocal && config.external) {
    throw new AiError(
      "strict_local",
      "Modul strict local este activ: apelurile către API-uri externe sunt blocate.",
    );
  }
  const apiKey = config.provider === "ollama" ? null : await getApiKey(config.provider);
  if (config.external && !apiKey) {
    throw new AiError(
      "missing_api_key",
      `Lipsește cheia API pentru ${config.provider}. Adaugă-o din Setări → AI.`,
    );
  }
  return { model: modelFor(config, apiKey), config };
}
