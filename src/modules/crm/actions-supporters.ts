"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activity, contact, reminder, supporter, supporterTag, tag, user } from "@/db/schema";
import { audit } from "@/lib/audit";
import { emit } from "@/lib/events";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: string) => UUID_RE.test(v);

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function nullableText(fd: FormData, key: string, max = 2000): string | null {
  const v = text(fd, key);
  if (!v) return null;
  return v.slice(0, max);
}

function detailPath(id: string) {
  return `/supporters/${id}`;
}

function revalidateSupporter(id: string) {
  revalidatePath("/supporters");
  revalidatePath("/");
  revalidatePath(detailPath(id));
}

const emailOrNull = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z.email().max(320).nullable(),
);
const uuidOrNull = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z
    .string()
    .regex(UUID_RE)
    .nullable(),
);
const userIdOrNull = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z.string().min(1).max(200).nullable(),
);

async function validOwnerId(ownerId: string | null): Promise<string | null | undefined> {
  if (!ownerId) return null;
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .limit(1);
  return row ? row.id : undefined;
}

const supporterSchema = z.object({
  type: z.enum(["individual", "company", "foundation", "partner"]),
  displayName: z.string().trim().min(1).max(300),
  firstName: z.string().trim().max(200).nullable(),
  lastName: z.string().trim().max(200).nullable(),
  email: emailOrNull,
  phone: z.string().trim().max(80).nullable(),
  city: z.string().trim().max(120).nullable(),
  locale: z.enum(["ro", "en"]),
  categoryId: uuidOrNull,
  ownerId: userIdOrNull,
  notes: z.string().trim().max(4000).nullable(),
});

function readSupporterForm(fd: FormData) {
  return supporterSchema.safeParse({
    type: text(fd, "type") || "individual",
    displayName: text(fd, "displayName"),
    firstName: nullableText(fd, "firstName", 200),
    lastName: nullableText(fd, "lastName", 200),
    email: text(fd, "email"),
    phone: nullableText(fd, "phone", 80),
    city: nullableText(fd, "city", 120),
    locale: text(fd, "locale") === "en" ? "en" : "ro",
    categoryId: text(fd, "categoryId"),
    ownerId: text(fd, "ownerId"),
    notes: nullableText(fd, "notes", 4000),
  });
}

export async function createSupporterAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const parsed = readSupporterForm(formData);
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;
  const ownerId = await validOwnerId(data.ownerId);
  if (ownerId === undefined) return { error: "invalid_input" };

  const [created] = await db
    .insert(supporter)
    .values({
      type: data.type,
      displayName: data.displayName,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone,
      city: data.city,
      locale: data.locale,
      categoryId: data.categoryId,
      ownerId: ownerId ?? me.id,
      notes: data.notes,
    })
    .returning({ id: supporter.id });

  await audit({
    userId: me.id,
    action: "supporter.create",
    entity: "supporter",
    entityId: created.id,
    changes: { type: data.type, fields: Object.keys(data) },
  });
  await emit("supporter.created", { supporterId: created.id }, me.id);
  revalidateSupporter(created.id);
  redirect(detailPath(created.id));
}

export async function updateSupporterAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const id = text(formData, "id");
  if (!isUuid(id)) return { error: "invalid_input" };
  const [existing] = await db
    .select({ id: supporter.id, anonymizedAt: supporter.anonymizedAt })
    .from(supporter)
    .where(eq(supporter.id, id))
    .limit(1);
  if (!existing) return { error: "not_found" };
  if (existing.anonymizedAt) return { error: "already_anonymized" };

  const parsed = readSupporterForm(formData);
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;
  const ownerId = await validOwnerId(data.ownerId);
  if (ownerId === undefined) return { error: "invalid_input" };

  await db
    .update(supporter)
    .set({
      type: data.type,
      displayName: data.displayName,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone,
      city: data.city,
      locale: data.locale,
      categoryId: data.categoryId,
      ownerId,
      notes: data.notes,
      updatedAt: new Date(),
    })
    .where(eq(supporter.id, id));

  await audit({
    userId: me.id,
    action: "supporter.update",
    entity: "supporter",
    entityId: id,
    changes: { type: data.type, fields: Object.keys(data) },
  });
  await emit("supporter.updated", { supporterId: id }, me.id);
  revalidateSupporter(id);
  redirect(detailPath(id));
}

const contactSchema = z.object({
  supporterId: z.string().regex(UUID_RE),
  name: z.string().trim().min(1).max(200),
  role: z.string().trim().max(200).nullable(),
  email: emailOrNull,
  phone: z.string().trim().max(80).nullable(),
});

export async function addContactAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const parsed = contactSchema.safeParse({
    supporterId: text(formData, "supporterId"),
    name: text(formData, "name"),
    role: nullableText(formData, "role", 200),
    email: text(formData, "email"),
    phone: nullableText(formData, "phone", 80),
  });
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;

  const [sup] = await db
    .select({ id: supporter.id, anonymizedAt: supporter.anonymizedAt })
    .from(supporter)
    .where(eq(supporter.id, data.supporterId))
    .limit(1);
  if (!sup) return { error: "not_found" };
  if (sup.anonymizedAt) return { error: "already_anonymized" };

  const [created] = await db
    .insert(contact)
    .values({
      supporterId: data.supporterId,
      name: data.name,
      role: data.role,
      email: data.email,
      phone: data.phone,
    })
    .returning({ id: contact.id });

  await audit({
    userId: me.id,
    action: "contact.create",
    entity: "contact",
    entityId: created.id,
    changes: { supporterId: data.supporterId },
  });
  revalidateSupporter(data.supporterId);
  return { ok: true };
}

export async function removeContactAction(formData: FormData): Promise<void> {
  const me = await requirePermission("supporters.edit");
  const supporterId = text(formData, "supporterId");
  const contactId = text(formData, "contactId");
  if (!isUuid(supporterId) || !isUuid(contactId)) return;
  const deleted = await db
    .delete(contact)
    .where(and(eq(contact.id, contactId), eq(contact.supporterId, supporterId)))
    .returning({ id: contact.id });
  if (!deleted.length) return;
  await audit({
    userId: me.id,
    action: "contact.delete",
    entity: "contact",
    entityId: contactId,
    changes: { supporterId },
  });
  revalidateSupporter(supporterId);
}

const tagSchema = z.object({
  supporterId: z.string().regex(UUID_RE),
  name: z.string().trim().min(1).max(80),
  group: z.enum(["industry", "city", "interest"]),
});

export async function addTagAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const parsed = tagSchema.safeParse({
    supporterId: text(formData, "supporterId"),
    name: text(formData, "name"),
    group: text(formData, "group") || "interest",
  });
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;

  const [sup] = await db
    .select({ id: supporter.id, anonymizedAt: supporter.anonymizedAt })
    .from(supporter)
    .where(eq(supporter.id, data.supporterId))
    .limit(1);
  if (!sup) return { error: "not_found" };
  if (sup.anonymizedAt) return { error: "already_anonymized" };

  let [tg] = await db
    .insert(tag)
    .values({ name: data.name, group: data.group })
    .onConflictDoNothing()
    .returning({ id: tag.id, name: tag.name });
  if (!tg) {
    [tg] = await db
      .select({ id: tag.id, name: tag.name })
      .from(tag)
      .where(and(eq(tag.name, data.name), eq(tag.group, data.group)))
      .limit(1);
  }
  if (!tg) return { error: "invalid_input" };

  const linked = await db
    .insert(supporterTag)
    .values({ supporterId: data.supporterId, tagId: tg.id })
    .onConflictDoNothing()
    .returning({ tagId: supporterTag.tagId });

  if (linked.length) {
    await audit({
      userId: me.id,
      action: "supporter.tag_add",
      entity: "supporter",
      entityId: data.supporterId,
      changes: { tag: tg.name, group: data.group },
    });
    await emit("supporter.tag_added", { supporterId: data.supporterId, tag: tg.name }, me.id);
    revalidateSupporter(data.supporterId);
  }
  return { ok: true };
}

export async function removeTagAction(formData: FormData): Promise<void> {
  const me = await requirePermission("supporters.edit");
  const supporterId = text(formData, "supporterId");
  const tagId = text(formData, "tagId");
  if (!isUuid(supporterId) || !isUuid(tagId)) return;
  const deleted = await db
    .delete(supporterTag)
    .where(and(eq(supporterTag.supporterId, supporterId), eq(supporterTag.tagId, tagId)))
    .returning({ tagId: supporterTag.tagId });
  if (!deleted.length) return;
  await audit({
    userId: me.id,
    action: "supporter.tag_remove",
    entity: "supporter",
    entityId: supporterId,
    changes: { tagId },
  });
  revalidateSupporter(supporterId);
}

/**
 * GDPR: anonimizează susținătorul la cerere. GoLEȘte datele personale, șterge
 * contactele și reminderele, dar păstrează rândurile de donație (sumele) pentru statistici.
 */
export async function anonymizeSupporterAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const id = text(formData, "supporterId");
  if (!isUuid(id)) return { error: "invalid_input" };
  const [existing] = await db
    .select({ id: supporter.id, anonymizedAt: supporter.anonymizedAt })
    .from(supporter)
    .where(eq(supporter.id, id))
    .limit(1);
  if (!existing) return { error: "not_found" };
  if (existing.anonymizedAt) return { error: "already_anonymized" };

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(supporter)
      .set({
        displayName: `Anonymized #${id.slice(0, 8)}`,
        firstName: null,
        lastName: null,
        email: null,
        phone: null,
        city: null,
        notes: null,
        anonymizedAt: now,
        updatedAt: now,
      })
      .where(eq(supporter.id, id));
    await tx.delete(contact).where(eq(contact.supporterId, id));
    await tx.delete(reminder).where(eq(reminder.supporterId, id));
    await tx
      .update(activity)
      .set({ summary: "Anonymized", body: null })
      .where(eq(activity.supporterId, id));
  });

  await audit({
    userId: me.id,
    action: "supporter.anonymize",
    entity: "supporter",
    entityId: id,
    changes: { anonymized: true },
  });
  revalidateSupporter(id);
  return { ok: true };
}
