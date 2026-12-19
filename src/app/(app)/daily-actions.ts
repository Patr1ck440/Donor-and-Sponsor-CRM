"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/session";
import { generateDailyInsights } from "@/modules/ai/daily-insights";

export interface RefreshInsightsState {
  ok?: boolean;
  count?: number;
  error?: string;
  updatedAt?: number;
}

/** Recalculează analiza zilnică AI (risc de pierdere + acțiuni) pentru „Azi”. */
export async function refreshDailyInsightsAction(): Promise<RefreshInsightsState> {
  await requirePermission("ai.use");
  try {
    const result = await generateDailyInsights();
    revalidatePath("/");
    return { ok: true, count: result.count, updatedAt: Date.now() };
  } catch (err) {
    console.error("[ai] daily insights refresh:", err);
    return { error: "failed" };
  }
}
