import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { donation, objective, supporter } from "@/db/schema";
import { audit } from "@/lib/audit";
import { emit } from "@/lib/events";
import { computeObjectiveProgress, type ObjectiveProgress } from "./calc";

export async function getRaisedForCategoryYear(categoryId: string, year: number) {
  const rows = await db
    .select({
      total: sql<string>`coalesce(sum(${donation.amountBase}), 0)`,
      supporters: sql<number>`count(distinct ${donation.supporterId})::int`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(
      and(
        eq(supporter.categoryId, categoryId),
        gte(donation.receivedOn, `${year}-01-01`),
        lte(donation.receivedOn, `${year}-12-31`),
      ),
    );
  const row = rows[0];
  return { raisedAmount: Number(row?.total ?? 0), supporterCount: Number(row?.supporters ?? 0) };
}

export interface RecomputeResult {
  objectiveId: string;
  categoryId: string;
  year: number;
  progress: ObjectiveProgress;
  emitted: ("objective.half_reached" | "objective.reached")[];
}

/**
 * Recalculează progresul unui obiectiv din donații și emite o singură dată
 * `objective.half_reached` (50%) și `objective.reached` (100%), folosind update-uri
 * atomice pe coloanele half_reached_at / reached_at.
 */
export async function recomputeObjective(objectiveId: string): Promise<RecomputeResult | null> {
  const [obj] = await db.select().from(objective).where(eq(objective.id, objectiveId)).limit(1);
  if (!obj) return null;

  const { raisedAmount, supporterCount } = await getRaisedForCategoryYear(obj.categoryId, obj.year);
  const progress = computeObjectiveProgress({
    year: obj.year,
    targetAmount: Number(obj.targetAmount),
    targetSupporters: obj.targetSupporters,
    raisedAmount,
    supporterCount,
  });
  const emitted: RecomputeResult["emitted"] = [];

  if (progress.halfReached && !obj.halfReachedAt) {
    const updated = await db
      .update(objective)
      .set({ halfReachedAt: new Date() })
      .where(and(eq(objective.id, obj.id), isNull(objective.halfReachedAt)))
      .returning({ id: objective.id });
    if (updated.length > 0) {
      await emit("objective.half_reached", {
        objectiveId: obj.id,
        categoryId: obj.categoryId,
        year: obj.year,
      });
      await audit({
        userId: null,
        action: "objective.half_reached",
        entity: "objective",
        entityId: obj.id,
        changes: { categoryId: obj.categoryId, year: obj.year, overallPct: progress.overallPct },
      });
      emitted.push("objective.half_reached");
    }
  }

  if (progress.reached && !obj.reachedAt) {
    const updated = await db
      .update(objective)
      .set({ reachedAt: new Date() })
      .where(and(eq(objective.id, obj.id), isNull(objective.reachedAt)))
      .returning({ id: objective.id });
    if (updated.length > 0) {
      await emit("objective.reached", {
        objectiveId: obj.id,
        categoryId: obj.categoryId,
        year: obj.year,
      });
      await audit({
        userId: null,
        action: "objective.reached",
        entity: "objective",
        entityId: obj.id,
        changes: { categoryId: obj.categoryId, year: obj.year, overallPct: progress.overallPct },
      });
      emitted.push("objective.reached");
    }
  }

  return {
    objectiveId: obj.id,
    categoryId: obj.categoryId,
    year: obj.year,
    progress,
    emitted,
  };
}
