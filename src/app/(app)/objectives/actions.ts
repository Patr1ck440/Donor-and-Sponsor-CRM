"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { objective } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/session";
import { recomputeObjective } from "@/modules/objectives/recompute";

export interface ObjectiveFormState {
  ok?: boolean;
  error?: "invalid" | "save_failed";
  savedAt?: number;
}

const objectiveSchema = z
  .object({
    categoryId: z.string().uuid(),
    year: z.coerce.number().int().min(2000).max(2100),
    targetAmount: z.coerce.number().min(0).max(1_000_000_000_000),
    targetSupporters: z.coerce.number().int().min(0).max(10_000_000),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.targetAmount > 0 || v.targetSupporters > 0, {
    message: "At least one target must be positive",
  });

export async function saveObjectiveAction(
  _prev: ObjectiveFormState,
  formData: FormData,
): Promise<ObjectiveFormState> {
  const user = await requirePermission("objectives.edit");
  const parsed = objectiveSchema.safeParse({
    categoryId: formData.get("categoryId"),
    year: formData.get("year"),
    targetAmount: formData.get("targetAmount"),
    targetSupporters: formData.get("targetSupporters") || 0,
    notes: formData.get("notes") || "",
  });
  if (!parsed.success) return { error: "invalid" };
  const input = parsed.data;

  try {
    const [row] = await db
      .insert(objective)
      .values({
        categoryId: input.categoryId,
        year: input.year,
        targetAmount: input.targetAmount.toFixed(2),
        targetSupporters: input.targetSupporters,
        notes: input.notes ? input.notes : null,
      })
      .onConflictDoUpdate({
        target: [objective.categoryId, objective.year],
        set: {
          targetAmount: input.targetAmount.toFixed(2),
          targetSupporters: input.targetSupporters,
          notes: input.notes ? input.notes : null,
        },
      })
      .returning({ id: objective.id });

    await audit({
      userId: user.id,
      action: "objective.upsert",
      entity: "objective",
      entityId: row.id,
      changes: {
        categoryId: input.categoryId,
        year: input.year,
        targetAmount: input.targetAmount,
        targetSupporters: input.targetSupporters,
      },
    });

    try {
      // Dacă obiectivul e deja atins de donațiile existente, emite evenimentele acum.
      await recomputeObjective(row.id);
    } catch (err) {
      console.error("[objectives] recompute after save:", err);
    }

    revalidatePath("/objectives");
    revalidatePath(`/objectives/${input.categoryId}`);
    return { ok: true, savedAt: Date.now() };
  } catch (err) {
    console.error("[objectives] save:", err);
    return { error: "save_failed" };
  }
}
