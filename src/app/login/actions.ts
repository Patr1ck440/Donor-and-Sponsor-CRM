"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { LOCALE_COOKIE } from "@/i18n/config";

export async function loginAction(_prev: { error: boolean }, form: FormData) {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(form.get("password") ?? "");
  const found = await db.query.user.findFirst({ where: eq(user.email, email) });
  if (!found || !found.active) return { error: true };
  try {
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch {
    return { error: true };
  }
  (await cookies()).set(LOCALE_COOKIE, found.locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}

export async function logoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
