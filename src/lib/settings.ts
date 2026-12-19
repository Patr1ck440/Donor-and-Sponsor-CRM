import { eq } from "drizzle-orm";
import { db } from "@/db";
import { setting } from "@/db/schema";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.query.setting.findFirst({ where: eq(setting.key, key) });
  if (!row) return fallback;
  return row.value as T;
}

export async function setSetting(key: string, value: unknown, userId: string) {
  await db
    .insert(setting)
    .values({ key, value, updatedBy: userId })
    .onConflictDoUpdate({
      target: setting.key,
      set: { value, updatedBy: userId, updatedAt: new Date() },
    });
}
