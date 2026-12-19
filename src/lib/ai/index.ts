import { generateText, stepCountIs, type ToolSet } from "ai";
import { db } from "@/db";
import { aiCallLog } from "@/db/schema";
import { getModel } from "./provider";

export {
  AI_PROVIDERS,
  AiError,
  DEFAULT_MODELS,
  PROVIDER_LABELS,
  getAiConfig,
  getModel,
  modelFor,
  type AiConfig,
  type AiErrorCode,
  type AiProviderName,
} from "./provider";
export { decryptSecret, encryptSecret, maskSecret } from "./crypto";
export { checkFacts, checkNoNewFacts, extractNumbers, extractProperNames } from "./guard";
export {
  AI_PROVIDER_KEY,
  AI_STRICT_LOCAL_KEY,
  apiKeySettingKey,
  getApiKey,
  getSavedEncryptedApiKey,
  getSetting,
  hasApiKey,
  setSetting,
} from "./settings";

async function logCall(entry: {
  provider: string;
  model: string;
  purpose: string;
  external: boolean;
  inputTokens?: number | null;
  outputTokens?: number | null;
  userId?: string | null;
}) {
  await db.insert(aiCallLog).values({
    provider: entry.provider,
    model: entry.model,
    purpose: entry.purpose,
    external: entry.external ? 1 : 0,
    inputTokens: entry.inputTokens ?? null,
    outputTokens: entry.outputTokens ?? null,
    userId: entry.userId ?? null,
  });
}

/**
 * Apel simplu de text, cu log în `ai_call_log`. Bază pentru funcțiile din src/modules/ai.
 *
 *   const text = await askAi({ purpose: "flows.subject-variants", prompt: "..." });
 */
export async function askAi(opts: {
  purpose: string;
  prompt: string;
  system?: string;
  userId?: string | null;
}): Promise<string> {
  const { model, config } = await getModel();
  try {
    const result = await generateText({ model, prompt: opts.prompt, system: opts.system });
    await logCall({
      provider: config.provider,
      model: config.model,
      purpose: opts.purpose,
      external: config.external,
      inputTokens: result.usage.inputTokens ?? null,
      outputTokens: result.usage.outputTokens ?? null,
      userId: opts.userId ?? null,
    });
    return result.text;
  } catch (err) {
    // Logăm și încercările eșuate, ca să se vadă în jurnal orice apel (inclusiv extern).
    await logCall({
      provider: config.provider,
      model: config.model,
      purpose: opts.purpose,
      external: config.external,
      inputTokens: null,
      outputTokens: null,
      userId: opts.userId ?? null,
    }).catch(() => undefined);
    throw err;
  }
}

/**
 * Apel cu tool calling (read-only) și buclă multi-pas, cu log în `ai_call_log`.
 * Folosit de rapoartele în limbaj natural: modelul alege tool-ul, tool-ul citește datele,
 * iar modelul scrie explicația pe baza rezultatului.
 */
export async function askAiWithTools<T extends ToolSet>(opts: {
  purpose: string;
  prompt: string;
  system?: string;
  tools: T;
  maxSteps?: number;
  userId?: string | null;
}) {
  const { model, config } = await getModel();
  try {
    const result = await generateText({
      model,
      prompt: opts.prompt,
      system: opts.system,
      tools: opts.tools,
      stopWhen: stepCountIs(opts.maxSteps ?? 4),
    });
    const inputTokens = result.steps.reduce((sum, s) => sum + (s.usage.inputTokens ?? 0), 0);
    const outputTokens = result.steps.reduce((sum, s) => sum + (s.usage.outputTokens ?? 0), 0);
    await logCall({
      provider: config.provider,
      model: config.model,
      purpose: opts.purpose,
      external: config.external,
      inputTokens,
      outputTokens,
      userId: opts.userId ?? null,
    });
    return result;
  } catch (err) {
    await logCall({
      provider: config.provider,
      model: config.model,
      purpose: opts.purpose,
      external: config.external,
      inputTokens: null,
      outputTokens: null,
      userId: opts.userId ?? null,
    }).catch(() => undefined);
    throw err;
  }
}
