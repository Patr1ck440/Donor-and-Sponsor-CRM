import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { aiTagSuggestion, supporter, supporterTag, tag } from "@/db/schema";
import { askAi } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { parseJsonLoose } from "./parse";

export type TagKind = "industry" | "city" | "interest";
export interface TagProposal {
  kind: TagKind;
  value: string;
}

const TAG_KINDS: TagKind[] = ["industry", "city", "interest"];

function cleanValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().replace(/\s+/g, " ");
  if (v.length < 2 || v.length > 60) return null;
  return v;
}

/** Heuristici simple, folosite când modelul nu răspunde sau propune ceva invalid. */
export function heuristicTags(input: {
  displayName: string;
  type: string;
  city: string | null;
  notes: string | null;
}): TagProposal[] {
  const tags: TagProposal[] = [];
  if (input.city && cleanValue(input.city)) tags.push({ kind: "city", value: input.city.trim() });

  const text = `${input.displayName} ${input.notes ?? ""}`;
  if (input.type === "company" || input.type === "foundation" || input.type === "partner") {
    const industryRules: [RegExp, string][] = [
      [/\b(banc|bank)/i, "Bănci"],
      [/\b(tech|it|software|digital)/i, "Tehnologie"],
      [/\b(construc|imobil|real estate)/i, "Construcții și imobiliare"],
      [/\b(medical|sanitar|spital|clinic)/i, "Sănătate"],
      [/\b(educa|școal|scoal|grădini|gradini)/i, "Educație"],
      [/\b(retail|comerț|comert|magazin)/i, "Retail"],
      [/\b(transport|logistic)/i, "Transport și logistică"],
      [/\b(energie|energy|gaz|petrol)/i, "Energie"],
      [/\b(food|aliment|restaurant|panifica)/i, "Alimentație"],
      [/\b(agri|ferm|agricult)/i, "Agricultură"],
      [/\b(consult|juridic|avocat|audit|financ)/i, "Servicii profesionale"],
    ];
    const found = industryRules.find(([re]) => re.test(text));
    if (found) tags.push({ kind: "industry", value: found[1] });
  }

  const interestRules: [RegExp, string][] = [
    [/\b(copii|children|kids)/i, "Copii"],
    [/\b(vârstnici|batrani|bătrâni|elderly|seniori)/i, "Vârstnici"],
    [/\b(paliativ|palliative)/i, "Îngrijire paliativă"],
    [/\b(voluntar|volunteer)/i, "Voluntariat"],
    [/\b(eveniment|event)/i, "Evenimente"],
    [/\b(sănătate|sanatate|health)/i, "Sănătate"],
    [/\b(educa|școal|scoal|education)/i, "Educație"],
  ];
  const foundInterest = interestRules.find(([re]) => re.test(text));
  if (foundInterest) tags.push({ kind: "interest", value: foundInterest[1] });
  return tags;
}

interface AiTagItem {
  ref?: string;
  industry?: string | null;
  interest?: string | null;
  industryEn?: string | null;
  interestEn?: string | null;
}

const CHUNK_SIZE = 20;

/**
 * Job AI: după import, propune etichete (industrie, oraș, interes) pentru susținători.
 * Propunerile așteaptă confirmarea utilizatorului în /reports → „Sugestii etichete AI”.
 * Nu trimitem email / telefon modelului — doar nume, tip, oraș și notițe scurte.
 */
export async function proposeTagsForSupporters(supporterIds: string[], importId?: string) {
  const ids = [...new Set(supporterIds)].filter(Boolean);
  if (ids.length === 0) return { proposals: 0 };

  const rows = await db
    .select({
      id: supporter.id,
      displayName: supporter.displayName,
      type: supporter.type,
      city: supporter.city,
      notes: supporter.notes,
    })
    .from(supporter)
    .where(inArray(supporter.id, ids));
  if (rows.length === 0) return { proposals: 0 };

  const proposalsBySupporter = new Map<string, TagProposal[]>();
  const addProposal = (supporterId: string, p: TagProposal) => {
    const value = cleanValue(p.value);
    if (!value) return;
    const list = proposalsBySupporter.get(supporterId) ?? [];
    if (!list.some((x) => x.kind === p.kind && x.value.toLowerCase() === value.toLowerCase())) {
      list.push({ kind: p.kind, value });
    }
    proposalsBySupporter.set(supporterId, list);
  };

  for (let offset = 0; offset < rows.length; offset += CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + CHUNK_SIZE);
    const byRef = new Map(chunk.map((r, i) => [`s${i + 1}`, r]));
    let aiItems: AiTagItem[] = [];
    try {
      const input = chunk.map((r, i) => ({
        ref: `s${i + 1}`,
        name: r.displayName,
        type: r.type,
        city: r.city,
        notes: (r.notes ?? "").slice(0, 300),
      }));
      const text = await askAi({
        purpose: "ai.auto_tagging",
        system:
          "Ești asistent pentru un hospice. Propui etichete scurte (1-3 cuvinte) în română pentru susținători: industrie (doar pentru companii/fundații/parteneri), oraș și interes. Nu inventa date; dacă nu știi, lasă câmpul null. Răspunde DOAR cu un array JSON valid de forma [{\"ref\":\"s1\",\"industry\":\"...\",\"city\":\"...\",\"interest\":\"...\"}].",
        prompt: JSON.stringify(input),
      });
      const parsed = parseJsonLoose<AiTagItem[]>(text);
      if (Array.isArray(parsed)) {
        aiItems = parsed.filter((item) => item && typeof item === "object");
      }
    } catch (err) {
      console.warn("[ai] auto-tagging fallback:", err instanceof Error ? err.message : err);
    }

    for (const [ref, row] of byRef) {
      const ai = aiItems.find((item) => item.ref === ref);
      if (ai) {
        const industry = cleanValue(ai.industry);
        const interest = cleanValue(ai.interest);
        if (industry) addProposal(row.id, { kind: "industry", value: industry });
        if (interest) addProposal(row.id, { kind: "interest", value: interest });
      }
      for (const heuristic of heuristicTags(row)) {
        // orașul vine din câmpul real al susținătorului, nu din imaginația modelului
        if (heuristic.kind === "city") addProposal(row.id, heuristic);
        else if (!proposalsBySupporter.get(row.id)?.some((p) => p.kind === heuristic.kind)) {
          addProposal(row.id, heuristic);
        }
      }
    }
  }

  let inserted = 0;
  for (const [supporterId, proposals] of proposalsBySupporter) {
    for (const p of proposals) {
      if (!TAG_KINDS.includes(p.kind)) continue;
      const res = await db
        .insert(aiTagSuggestion)
        .values({ supporterId, kind: p.kind, value: p.value })
        .onConflictDoNothing()
        .returning({ id: aiTagSuggestion.id });
      inserted += res.length;
    }
  }

  await audit({
    userId: null,
    action: "ai.tag_suggest",
    entity: "ai_tag_suggestion",
    entityId: null,
    changes: { importId: importId ?? null, supporters: rows.length, proposals: inserted },
  });
  return { proposals: inserted };
}

export async function listPendingTagSuggestions(limit = 60) {
  return db
    .select({
      id: aiTagSuggestion.id,
      supporterId: aiTagSuggestion.supporterId,
      supporterName: supporter.displayName,
      kind: aiTagSuggestion.kind,
      value: aiTagSuggestion.value,
      createdAt: aiTagSuggestion.createdAt,
    })
    .from(aiTagSuggestion)
    .innerJoin(supporter, eq(supporter.id, aiTagSuggestion.supporterId))
    .where(eq(aiTagSuggestion.status, "pending"))
    .orderBy(desc(aiTagSuggestion.createdAt))
    .limit(limit);
}

export async function acceptTagSuggestion(id: string, userId: string) {
  const [suggestion] = await db
    .select()
    .from(aiTagSuggestion)
    .where(and(eq(aiTagSuggestion.id, id), eq(aiTagSuggestion.status, "pending")))
    .limit(1);
  if (!suggestion) return null;
  // Tagurile sunt ale CRM-ului (partea 2): creăm tagul dacă lipsește și îl legăm de susținător.
  const group = (["industry", "city", "interest"] as const).find((g) => g === suggestion.kind) ?? "interest";
  await db.insert(tag).values({ name: suggestion.value, group }).onConflictDoNothing();
  const [savedTag] = await db
    .select({ id: tag.id })
    .from(tag)
    .where(and(eq(tag.name, suggestion.value), eq(tag.group, group)))
    .limit(1);
  if (savedTag) {
    await db
      .insert(supporterTag)
      .values({ supporterId: suggestion.supporterId, tagId: savedTag.id })
      .onConflictDoNothing();
  }
  await db
    .update(aiTagSuggestion)
    .set({ status: "accepted", decidedBy: userId, decidedAt: new Date() })
    .where(eq(aiTagSuggestion.id, id));
  await audit({
    userId,
    action: "ai.tag_accept",
    entity: "supporter",
    entityId: suggestion.supporterId,
    changes: { kind: suggestion.kind, value: suggestion.value, suggestionId: id },
  });
  return suggestion;
}

export async function dismissTagSuggestion(id: string, userId: string) {
  const [suggestion] = await db
    .select()
    .from(aiTagSuggestion)
    .where(and(eq(aiTagSuggestion.id, id), eq(aiTagSuggestion.status, "pending")))
    .limit(1);
  if (!suggestion) return null;
  await db
    .update(aiTagSuggestion)
    .set({ status: "dismissed", decidedBy: userId, decidedAt: new Date() })
    .where(eq(aiTagSuggestion.id, id));
  await audit({
    userId,
    action: "ai.tag_dismiss",
    entity: "supporter",
    entityId: suggestion.supporterId,
    changes: { kind: suggestion.kind, value: suggestion.value, suggestionId: id },
  });
  return suggestion;
}
