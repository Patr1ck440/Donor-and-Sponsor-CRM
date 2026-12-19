import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPermission } from "@/db/schema";
import { auth } from "./auth";
import { can, type Permission } from "./permissions";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  locale: "ro" | "en";
  permissions: string[];
}

/** Utilizatorul logat cu drepturile lui, sau null. Memorat pe durata unui request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s || s.user.active === false) return null;
  const rows = await db
    .select({ permission: userPermission.permission })
    .from(userPermission)
    .where(eq(userPermission.userId, s.user.id));
  return {
    id: s.user.id,
    name: s.user.name,
    email: s.user.email,
    role: s.user.role === "admin" ? "admin" : "user",
    locale: s.user.locale === "en" ? "en" : "ro",
    permissions: rows.map((r) => r.permission),
  };
});

/** Pentru pagini și server actions: redirect la login dacă nu e logat. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** Aruncă 403 dacă utilizatorul nu are dreptul cerut. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u, permission)) forbidden();
  return u;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const u = await requireUser();
  if (u.role !== "admin") forbidden();
  return u;
}
