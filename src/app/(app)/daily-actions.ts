"use server";
import { startJob } from "@/lib/jobs";
import { requirePermission } from "@/lib/session";
import { generateDailyInsights } from "@/modules/ai/daily-insights";

/**
 * Pornește recalcularea analizei zilnice AI în fundal și întoarce imediat id-ul operației.
 * Pagina urmărește progresul, iar utilizatorul poate naviga liber între timp.
 */
export async function refreshDailyInsightsAction(): Promise<{ jobId: string }> {
  const user = await requirePermission("ai.use");
  const jobId = await startJob("ai.daily-insights", user.id, async () => {
    const r = await generateDailyInsights();
    return { count: r.count };
  });
  return { jobId };
}
