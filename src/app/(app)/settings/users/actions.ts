"use server";
import { revalidatePath } from "next/cache";
import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { session, user, userPermission } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { DEFAULT_USER_PERMISSIONS, isPermission } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";
import { createUserWithPassword, revokeUserSessions, setUserPassword } from "@/lib/users";

const PATH = "/settings/users";

const newUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  password: z.string().min(8),
  role: z.enum(["admin", "user"]),
});

async function otherActiveAdmins(userId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(user)
    .where(and(eq(user.role, "admin"), eq(user.active, true), ne(user.id, userId)));
  return Number(row?.count ?? 0);
}

export async function createUserAction(form: FormData) {
  const admin = await requireAdmin();
  const input = newUserSchema.parse(Object.fromEntries(form));
  const id = await createUserWithPassword({
    ...input,
    permissions: input.role === "user" ? DEFAULT_USER_PERMISSIONS : [],
    grantedBy: admin.id,
  });
  await audit({
    userId: admin.id,
    action: "user.create",
    entity: "user",
    entityId: id,
    changes: { email: input.email, role: input.role },
  });
  revalidatePath(PATH);
}

export async function setPermissionAction(
  userId: string,
  permission: string,
  granted: boolean,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!isPermission(permission)) return { ok: false, error: "unknownPermission" };
  if (granted) {
    await db
      .insert(userPermission)
      .values({ userId, permission, grantedBy: admin.id })
      .onConflictDoNothing();
  } else {
    await db
      .delete(userPermission)
      .where(and(eq(userPermission.userId, userId), eq(userPermission.permission, permission)));
  }
  await audit({
    userId: admin.id,
    action: granted ? "permission.grant" : "permission.revoke",
    entity: "user",
    entityId: userId,
    changes: { permission },
  });
  revalidatePath(PATH);
  return { ok: true };
}

export async function setRoleAction(userId: string, role: "admin" | "user"): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { ok: false, error: "cannotChangeOwnRole" };
  const target = await db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!target) return { ok: false, error: "userNotFound" };
  if (target.role === "admin" && target.active && role === "user") {
    if ((await otherActiveAdmins(userId)) === 0) return { ok: false, error: "lastAdmin" };
  }
  await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
  await audit({
    userId: admin.id,
    action: "user.role",
    entity: "user",
    entityId: userId,
    changes: { role },
  });
  revalidatePath(PATH);
  return { ok: true };
}

export async function setActiveAction(userId: string, active: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { ok: false, error: "cannotDeactivateSelf" };
  const target = await db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!target) return { ok: false, error: "userNotFound" };
  if (!active && target.role === "admin" && target.active) {
    if ((await otherActiveAdmins(userId)) === 0) return { ok: false, error: "lastAdmin" };
  }
  await db.update(user).set({ active, updatedAt: new Date() }).where(eq(user.id, userId));
  // Un cont dezactivat e delogat imediat.
  if (!active) await db.delete(session).where(eq(session.userId, userId));
  await audit({
    userId: admin.id,
    action: "user.active",
    entity: "user",
    entityId: userId,
    changes: { active },
  });
  revalidatePath(PATH);
  return { ok: true };
}

export async function resetPasswordAction(
  userId: string,
  password: string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (typeof password !== "string" || password.length < 8) {
    return { ok: false, error: "passwordTooShort" };
  }
  if (userId === admin.id) return { ok: false, error: "resetSelfForbidden" };
  const target = await db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!target) return { ok: false, error: "userNotFound" };
  await setUserPassword(userId, password);
  await revokeUserSessions(userId);
  await audit({
    userId: admin.id,
    action: "user.password_reset",
    entity: "user",
    entityId: userId,
  });
  revalidatePath(PATH);
  return { ok: true };
}
