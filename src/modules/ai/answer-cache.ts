import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { setting } from "@/db/schema";
import type { AskReportResult } from "./reports";

/**
 * Cache pentru răspunsurile AI la întrebări (ex. cele 4 sugerate, pre-calculate de
 * `npm run demo:warmup`). Un răspuns e valabil doar cât timp datele nu s-au schimbat:
 * cheia include o „amprentă” a donațiilor, așa că o donație nouă invalidează cache-ul.
 */
const TTL_MS = 12 * 60 * 60 * 1000;

function cacheKey(question: string, locale: string) {
  const norm = question.trim().toLowerCase().replace(/\s+/g, " ");
  const hash = createHash("sha1").update(`${locale}|${norm}`).digest("hex").slice(0, 16);
  return `ai.answer_cache.${hash}`;
}

async function dataFingerprint(): Promise<string> {
  const res = await db.execute<{ n: string; last: string | null; s: string }>(sql`
    SELECT (SELECT count(*) FROM donation)::text AS n,
           (SELECT max(created_at) FROM donation)::text AS last,
           (SELECT count(*) FROM supporter)::text AS s
  `);
  const row = res.rows[0];
  return `${row?.n}|${row?.last}|${row?.s}`;
}

interface CachedAnswer {
  fingerprint: string;
  savedAt: number;
  result: AskReportResult;
}

export async function getCachedAnswer(question: string, locale: string) {
  try {
    const [row] = await db
      .select({ value: setting.value })
      .from(setting)
      .where(eq(setting.key, cacheKey(question, locale)));
    const cached = row?.value as CachedAnswer | undefined;
    if (!cached || Date.now() - cached.savedAt > TTL_MS) return null;
    if (cached.fingerprint !== (await dataFingerprint())) return null;
    return cached.result;
  } catch {
    return null;
  }
}

export async function saveCachedAnswer(question: string, locale: string, result: AskReportResult) {
  // Păstrăm doar răspunsurile date de AI; fallback-ul determinist e oricum instant.
  if (!result.usedAi) return;
  const value: CachedAnswer = { fingerprint: await dataFingerprint(), savedAt: Date.now(), result };
  await db
    .insert(setting)
    .values({ key: cacheKey(question, locale), value })
    .onConflictDoUpdate({ target: setting.key, set: { value, updatedAt: new Date() } });
}
