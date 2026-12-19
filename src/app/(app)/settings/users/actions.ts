"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { session, user, userPermission } from "@/db/schema";
import { audit } from "@/lib/audit";
import { DEFAULT_USER_PERMISSIONS, isPermission } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";
import { createUserWithPassword } from "@/lib/users";

const PATH = "/settings/users";

const newUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  password: z.string().min(8),
  role: z.enum(["admin", "user"]),
});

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

export async function setPermissionAction(userId: string, permission: string, granted: boolean) {
  const admin = await requireAdmin();
  if (!isPermission(permission)) throw new Error("Permisiune necunoscută");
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
}

export async function setRoleAction(userId: string, role: "admin" | "user") {
  const admin = await requireAdmin();
  if (userId === admin.id) throw new Error("Nu îți poți schimba singur rolul");
  await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
  await audit({
    userId: admin.id,
    action: "user.role",
    entity: "user",
    entityId: userId,
    changes: { role },
  });
  revalidatePath(PATH);
}

export async function setActiveAction(userId: string, active: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id) throw new Error("Nu te poți dezactiva singur");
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
}
