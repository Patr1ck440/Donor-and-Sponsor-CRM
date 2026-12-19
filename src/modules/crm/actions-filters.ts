"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { savedFilter } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/session";
import { filtersForSave, parseSupportersQuery, SUPPORTER_SORTS } from "./filters";
import type { ActionState } from "./types";

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

const saveSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export async function saveFilterAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.view");
  const parsed = saveSchema.safeParse({ name: text(formData, "name") });
  if (!parsed.success) return { error: "invalid_input" };

  const query = parseSupportersQuery({
    q: text(formData, "q"),
    type: text(formData, "type"),
    categoryId: text(formData, "categoryId"),
    tagId: text(formData, "tagId"),
    city: text(formData, "city"),
    noContactMonths: text(formData, "noContactMonths"),
    sort: text(formData, "sort") as (typeof SUPPORTER_SORTS)[number],
    dir: text(formData, "dir"),
    pageSize: text(formData, "pageSize"),
  });
  const filters = filtersForSave(query);

  const [created] = await db
    .insert(savedFilter)
    .values({ name: parsed.data.name, filters, ownerId: me.id })
    .returning({ id: savedFilter.id });

  await audit({
    userId: me.id,
    action: "saved_filter.create",
    entity: "saved_filter",
    entityId: created.id,
    changes: { name: parsed.data.name, filters },
  });
  revalidatePath("/supporters");
  return { ok: true };
}

export async function deleteFilterAction(formData: FormData): Promise<void> {
  const me = await requirePermission("supporters.view");
  const id = text(formData, "filterId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const [existing] = await db
    .select({ id: savedFilter.id, ownerId: savedFilter.ownerId })
    .from(savedFilter)
    .where(eq(savedFilter.id, id))
    .limit(1);
  if (!existing) return;
  if (existing.ownerId !== me.id && me.role !== "admin") return;

  await db
    .delete(savedFilter)
    .where(and(eq(savedFilter.id, id), eq(savedFilter.ownerId, existing.ownerId)));
  await audit({
    userId: me.id,
    action: "saved_filter.delete",
    entity: "saved_filter",
    entityId: id,
  });
  revalidatePath("/supporters");
}
