import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { account, session, user, userPermission } from "@/db/schema";
import type { Permission, Role } from "./permissions";
import { getDefaultLocale } from "./settings";

/**
 * Creează un cont cu email + parolă direct în DB (înregistrarea publică e oprită).
 * Folosit de administrator din Setări și de scriptul de seed.
 */
export async function createUserWithPassword(input: {
  name: string;
  email: string;
  password: string;
  role: Role;
  permissions?: Permission[];
  grantedBy?: string;
}) {
  const id = randomUUID();
  const email = input.email.trim().toLowerCase();
  const locale = await getDefaultLocale();
  await db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values({ id, name: input.name, email, role: input.role, emailVerified: true, locale });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(input.password),
    });
    if (input.permissions?.length) {
      await tx
        .insert(userPermission)
        .values(
          input.permissions.map((permission) => ({
            userId: id,
            permission,
            grantedBy: input.grantedBy,
          })),
        );
    }
  });
  return id;
}

/** Setează parola unui cont (reset administrativ sau alte fluxuri interne). */
export async function setUserPassword(userId: string, password: string) {
  const passwordHash = await hashPassword(password);
  const updated = await db
    .update(account)
    .set({ password: passwordHash, updatedAt: new Date() })
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .returning({ id: account.id });
  if (updated.length === 0) {
    await db.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
  }
}

/** Delogează toate sesiunile unui utilizator (ex. după resetarea parolei sau dezactivare). */
export async function revokeUserSessions(userId: string) {
  await db.delete(session).where(eq(session.userId, userId));
}
