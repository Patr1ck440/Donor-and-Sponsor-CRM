import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJob } from "@/db/schema";

export type JobStatus = "running" | "done" | "failed";

export interface JobView<R = unknown> {
  id: string;
  kind: string;
  status: JobStatus;
  result: R | null;
  error: string | null;
}

/**
 * Pornește o operație lungă în fundal și întoarce imediat id-ul ei.
 *
 * Server action-ul care o apelează se termină într-o clipă, deci utilizatorul poate
 * naviga liber; pagina urmărește progresul cu `useBackgroundJob` (GET /api/jobs/[id]).
 * Operația rulează în procesul serverului Next, așa că merge și fără worker.
 *
 *   const id = await startJob("reports.board", user.id, () => createBoardReport(...));
 */
export async function startJob<R>(
  kind: string,
  userId: string | null,
  run: () => Promise<R>,
): Promise<string> {
  // Nu pornim de două ori aceeași operație a aceluiași utilizator.
  const [existing] = await db
    .select({ id: backgroundJob.id })
    .from(backgroundJob)
    .where(
      and(
        eq(backgroundJob.kind, kind),
        eq(backgroundJob.status, "running"),
        userId ? eq(backgroundJob.createdBy, userId) : undefined,
        gt(backgroundJob.createdAt, new Date(Date.now() - 30 * 60 * 1000)),
      ),
    )
    .orderBy(desc(backgroundJob.createdAt))
    .limit(1);
  if (existing) return existing.id;

  const [job] = await db
    .insert(backgroundJob)
    .values({ kind, createdBy: userId })
    .returning({ id: backgroundJob.id });

  void (async () => {
    try {
      const result = await run();
      await db
        .update(backgroundJob)
        .set({ status: "done", result: (result ?? null) as unknown, finishedAt: new Date() })
        .where(eq(backgroundJob.id, job.id));
    } catch (err) {
      console.error(`[jobs] ${kind}:`, err);
      await db
        .update(backgroundJob)
        .set({
          status: "failed",
          error: err instanceof Error ? err.message : String(err),
          finishedAt: new Date(),
        })
        .where(eq(backgroundJob.id, job.id));
    }
  })();

  return job.id;
}

export async function getJob(id: string): Promise<(JobView & { createdBy: string | null }) | null> {
  const row = await db.query.backgroundJob.findFirst({ where: eq(backgroundJob.id, id) });
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    status: row.status as JobStatus,
    result: row.result ?? null,
    error: row.error,
    createdBy: row.createdBy,
  };
}
