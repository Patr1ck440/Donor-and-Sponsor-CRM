"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reminder, supporter, user } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/session";
import { addDaysIso, isIsoDate, todayIso } from "./dates";
import type { ActionState } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: string) => UUID_RE.test(v);

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function revalidateReminder(supporterId?: string | null) {
  revalidatePath("/");
  revalidatePath("/supporters");
  if (supporterId) revalidatePath(`/supporters/${supporterId}`);
}

const reminderSchema = z.object({
  supporterId: z.string().regex(UUID_RE),
  dueDate: z.string().refine(isIsoDate),
  reason: z.string().trim().min(1).max(300),
  assigneeId: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
      z.string().min(1).max(200).nullable(),
    )
    .optional(),
});

export async function createReminderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const parsed = reminderSchema.safeParse({
    supporterId: text(formData, "supporterId"),
    dueDate: text(formData, "dueDate"),
    reason: text(formData, "reason"),
    assigneeId: text(formData, "assigneeId"),
  });
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;

  const [sup] = await db
    .select({ id: supporter.id, anonymizedAt: supporter.anonymizedAt, ownerId: supporter.ownerId })
    .from(supporter)
    .where(eq(supporter.id, data.supporterId))
    .limit(1);
  if (!sup) return { error: "not_found" };
  if (sup.anonymizedAt) return { error: "already_anonymized" };

  let assigneeId = data.assigneeId ?? sup.ownerId ?? me.id;
  if (data.assigneeId) {
    const [assignee] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, data.assigneeId))
      .limit(1);
    if (!assignee) return { error: "invalid_input" };
    assigneeId = assignee.id;
  }

  const [created] = await db
    .insert(reminder)
    .values({
      supporterId: data.supporterId,
      dueDate: data.dueDate,
      reason: data.reason,
      assigneeId,
      status: "open",
    })
    .returning({ id: reminder.id });

  await audit({
    userId: me.id,
    action: "reminder.create",
    entity: "reminder",
    entityId: created.id,
    changes: { supporterId: data.supporterId, dueDate: data.dueDate },
  });
  revalidateReminder(data.supporterId);
  return { ok: true };
}

export async function completeReminderAction(formData: FormData): Promise<void> {
  const me = await requirePermission("supporters.edit");
  const id = text(formData, "reminderId");
  if (!isUuid(id)) return;
  const [existing] = await db
    .select({ id: reminder.id, supporterId: reminder.supporterId })
    .from(reminder)
    .where(eq(reminder.id, id))
    .limit(1);
  if (!existing) return;

  await db
    .update(reminder)
    .set({ status: "done", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(reminder.id, id));

  await audit({
    userId: me.id,
    action: "reminder.complete",
    entity: "reminder",
    entityId: id,
    changes: { supporterId: existing.supporterId },
  });
  revalidateReminder(existing.supporterId);
}

export async function snoozeReminderAction(formData: FormData): Promise<void> {
  const me = await requirePermission("supporters.edit");
  const id = text(formData, "reminderId");
  if (!isUuid(id)) return;
  let dueDate = text(formData, "dueDate");
  if (!isIsoDate(dueDate)) dueDate = addDaysIso(todayIso(), 1);
  const [existing] = await db
    .select({ id: reminder.id, supporterId: reminder.supporterId })
    .from(reminder)
    .where(eq(reminder.id, id))
    .limit(1);
  if (!existing) return;

  await db
    .update(reminder)
    .set({ status: "snoozed", dueDate, updatedAt: new Date() })
    .where(eq(reminder.id, id));

  await audit({
    userId: me.id,
    action: "reminder.snooze",
    entity: "reminder",
    entityId: id,
    changes: { supporterId: existing.supporterId, dueDate },
  });
  revalidateReminder(existing.supporterId);
}
