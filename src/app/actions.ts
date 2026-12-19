"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { isLocale, LOCALE_COOKIE } from "@/i18n/config";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/session";

/** Schimbă limba interfeței pentru utilizatorul curent (salvată în cont și în cookie). */
export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  const me = await getCurrentUser();
  if (me && me.locale !== locale) {
    await db.update(user).set({ locale }).where(eq(user.id, me.id));
    await audit({
      userId: me.id,
      action: "user.locale",
      entity: "user",
      entityId: me.id,
      changes: { locale },
    });
  }
  revalidatePath("/", "layout");
}
