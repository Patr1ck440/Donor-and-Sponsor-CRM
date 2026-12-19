import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { account, user, userPermission } from "@/db/schema";
import type { Permission, Role } from "./permissions";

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
  await db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values({ id, name: input.name, email, role: input.role, emailVerified: true });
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
