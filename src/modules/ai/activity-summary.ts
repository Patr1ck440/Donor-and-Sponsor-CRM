import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activity, supporter } from "@/db/schema";
import { askAi, checkNoNewFacts } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { parseJsonLoose } from "./parse";

const LONG_NOTE_THRESHOLD = 200;

interface SummaryResult {
  summary?: unknown;
  nextStep?: unknown;
}

function truncate(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * „activity.logged” de tip notă lungă → rezumat + next step, salvate ca activitate nouă.
 * Idempotent: sursa `ai:summary:<activityId>` împiedică dublarea la reîncercări.
 */
export async function summarizeNoteActivity(activityId: string) {
  const [row] = await db
    .select({
      id: activity.id,
      supporterId: activity.supporterId,
      type: activity.type,
      summary: activity.summary,
      body: activity.body,
      locale: supporter.locale,
    })
    .from(activity)
    .innerJoin(supporter, eq(supporter.id, activity.supporterId))
    .where(eq(activity.id, activityId))
    .limit(1);
  if (!row || row.type !== "note") return null;

  const original = (row.body?.trim() || row.summary.trim()).trim();
  if (original.length < LONG_NOTE_THRESHOLD) return null;

  const source = `ai:summary:${row.id}`;
  const existing = await db.query.activity.findFirst({ where: eq(activity.source, source) });
  if (existing) return null;

  const locale: "ro" | "en" = row.locale === "en" ? "en" : "ro";
  let summary = truncate(original, 180);
  let nextStep = locale === "ro" ? "Programează o discuție de follow-up." : "Schedule a follow-up conversation.";

  try {
    const text = await askAi({
      purpose: "ai.activity-summary",
      system:
        locale === "ro"
          ? "Ești asistent pentru un hospice. Rezumă notița de activitate în maximum 2 propoziții și propune un singur pas următor concret. Păstrează exact sumele, datele și numele din notiță; nu inventa cifre sau nume. Răspunde DOAR cu JSON valid: {\"summary\":\"...\",\"nextStep\":\"...\"}."
          : "You are an assistant for a hospice. Summarise the activity note in at most 2 sentences and propose one concrete next step. Keep amounts, dates and names exactly as in the note; do not invent numbers or names. Reply ONLY with valid JSON: {\"summary\":\"...\",\"nextStep\":\"...\"}.",
      prompt: original,
    });
    const parsed = parseJsonLoose<SummaryResult>(text);
    const aiSummary = typeof parsed?.summary === "string" ? parsed.summary.trim() : "";
    const aiNext = typeof parsed?.nextStep === "string" ? parsed.nextStep.trim() : "";
    if (
      aiSummary &&
      aiNext &&
      aiSummary.length <= 600 &&
      aiNext.length <= 300 &&
      checkNoNewFacts(original, aiSummary).ok &&
      checkNoNewFacts(original, aiNext).ok
    ) {
      summary = aiSummary;
      nextStep = aiNext;
    }
  } catch (err) {
    console.warn("[ai] activity-summary fallback:", err instanceof Error ? err.message : err);
  }

  const prefix = locale === "ro" ? { s: "Rezumat AI: ", n: "Următorul pas: " } : { s: "AI summary: ", n: "Next step: " };
  const [inserted] = await db
    .insert(activity)
    .values({
      supporterId: row.supporterId,
      type: "note",
      summary: `${prefix.s}${summary} · ${prefix.n}${nextStep}`,
      body: JSON.stringify({ originalActivityId: row.id, summary, nextStep }),
      source,
    })
    .returning({ id: activity.id });

  await audit({
    userId: null,
    action: "activity.ai_summary",
    entity: "activity",
    entityId: inserted.id,
    changes: { sourceActivityId: row.id, supporterId: row.supporterId, summary, nextStep },
  });
  return inserted;
}
