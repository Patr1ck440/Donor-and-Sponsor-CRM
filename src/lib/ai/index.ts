import { generateText } from "ai";
import { db } from "@/db";
import { aiCallLog } from "@/db/schema";
import { getModel } from "./provider";

export { getAiConfig, getModel, modelFor } from "./provider";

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
  const result = await generateText({ model, prompt: opts.prompt, system: opts.system });
  await db.insert(aiCallLog).values({
    provider: config.provider,
    model: config.model,
    purpose: opts.purpose,
    external: config.external ? 1 : 0,
    inputTokens: result.usage.inputTokens ?? null,
    outputTokens: result.usage.outputTokens ?? null,
    userId: opts.userId ?? null,
  });
  return result.text;
}
