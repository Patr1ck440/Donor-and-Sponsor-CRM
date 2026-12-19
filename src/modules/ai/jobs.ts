import type { PgBoss } from "pg-boss";
import { ensureTodayInsights, generateDailyInsights } from "./daily-insights";

export const AI_DAILY_INSIGHTS_QUEUE = "system.ai-daily-insights";

/** Înregistrează jobul zilnic AI în worker (risc de pierdere + next best action). */
export async function registerAiJobs(boss: PgBoss) {
  await boss.createQueue(AI_DAILY_INSIGHTS_QUEUE);
  await boss.schedule(AI_DAILY_INSIGHTS_QUEUE, "0 7 * * *", null, { tz: "Europe/Bucharest" });
  await boss.work(AI_DAILY_INSIGHTS_QUEUE, async () => {
    const r = await generateDailyInsights();
    console.log(`[worker] AI daily insights ${r.day}: ${r.count} susținători`);
  });

  // Rulează o dată la pornire dacă nu există încă analiza pentru ziua curentă.
  ensureTodayInsights()
    .then((r) => {
      console.log(
        `[worker] AI daily insights ${r.day}: ${r.count} susținători${r.generated ? " (generate acum)" : ""}`,
      );
    })
    .catch((err) => console.error("[worker] AI daily insights:", err));
}
