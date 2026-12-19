import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiDailyInsight, supporter } from "@/db/schema";
import { askAi, checkNoNewFacts } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { formatMoney } from "@/lib/currency";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { parseJsonLoose } from "./parse";

export interface DailyInsightSourceRow {
  id: string;
  display_name: string;
  type: string;
  locale: string;
  last_contact_at: Date | null;
  name_ro: string | null;
  name_en: string | null;
  donations: number;
  total: string;
  last_donation: string;
  first_donation: string;
}

export interface CandidateInsight {
  supporterId: string;
  displayName: string;
  categoryRo: string;
  categoryEn: string;
  donations: number;
  total: number;
  lastDonation: string;
  daysSinceLast: number;
  riskScore: number;
  reasonRo: string;
  reasonEn: string;
  nextActionRo: string;
  nextActionEn: string;
}

/** Data de azi în fusul Europe/Bucharest, format YYYY-MM-DD. */
export function todayDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function daysBetween(fromDay: string, toDay: string) {
  const from = Date.parse(`${fromDay}T00:00:00Z`);
  const to = Date.parse(`${toDay}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

/** Scor de risc 0-100 + explicații deterministe (fără AI), folosite și ca verificare pentru AI. */
export function scoreSupporter(
  row: DailyInsightSourceRow,
  day: string,
  baseCurrency: string,
): CandidateInsight {
  const total = Number(row.total);
  const donations = Number(row.donations);
  const daysSinceLast = daysBetween(row.last_donation, day);
  let riskScore = Math.min(100, Math.round(daysSinceLast / 3.65));
  if (donations >= 2 && daysSinceLast > 90) riskScore += 8;
  if (total >= 5000 && daysSinceLast > 120) riskScore += 7;
  if (row.last_contact_at) {
    const lastContactDay = new Date(row.last_contact_at).toISOString().slice(0, 10);
    if (daysBetween(lastContactDay, day) <= 14) riskScore -= 15;
  }
  riskScore = Math.max(0, Math.min(100, riskScore));

  const categoryRo = row.name_ro ?? "Fără categorie";
  const categoryEn = row.name_en ?? "Uncategorised";
  const moneyRo = formatMoney(total, baseCurrency, "ro");
  const moneyEn = formatMoney(total, baseCurrency, "en");

  const reasonRo = `Nu a mai donat de ${daysSinceLast} zile (ultima donație: ${row.last_donation}); ${donations} donații în total, ${moneyRo}, categoria ${categoryRo}.`;
  const reasonEn = `Has not donated for ${daysSinceLast} days (last donation: ${row.last_donation}); ${donations} donations in total, ${moneyEn}, category ${categoryEn}.`;

  let nextActionRo: string;
  let nextActionEn: string;
  const isOrg = row.type === "company" || row.type === "foundation" || row.type === "partner";
  if (daysSinceLast > 365) {
    nextActionRo = isOrg
      ? "Sună azi organizația pentru a reînnoi legătura și a mulțumi pentru sprijinul din trecut."
      : "Sună azi susținătorul pentru a reînnoi legătura și a-i mulțumi pentru sprijinul din trecut.";
    nextActionEn = isOrg
      ? "Call the organisation today to reconnect and thank them for past support."
      : "Call the supporter today to reconnect and thank them for past support.";
  } else if (daysSinceLast > 180) {
    nextActionRo = isOrg
      ? "Programează azi o discuție scurtă cu organizația și întreabă de proiectele viitoare."
      : "Sună azi susținătorul să întrebi cum se simte și propune o discuție scurtă.";
    nextActionEn = isOrg
      ? "Schedule a short call with the organisation today and ask about upcoming projects."
      : "Call the supporter today to check in and suggest a short chat.";
  } else {
    nextActionRo = "Trimite azi un mesaj de mulțumire și întreabă dacă mai dorește să sprijine proiectele curente.";
    nextActionEn = "Send a thank-you message today and ask whether they would like to support current projects.";
  }

  return {
    supporterId: row.id,
    displayName: row.display_name,
    categoryRo,
    categoryEn,
    donations,
    total,
    lastDonation: row.last_donation,
    daysSinceLast,
    riskScore,
    reasonRo,
    reasonEn,
    nextActionRo,
    nextActionEn,
  };
}

async function querySupporterStats(supporterId?: string) {
  const res = await db.execute(sql`
    SELECT s.id, s.display_name, s.type::text AS type, s.locale, s.last_contact_at,
           c.name_ro, c.name_en,
           count(d.id)::int AS donations,
           coalesce(sum(d.amount_base), 0)::text AS total,
           max(d.received_on)::text AS last_donation,
           min(d.received_on)::text AS first_donation
    FROM supporter s
    LEFT JOIN donation d ON d.supporter_id = s.id
    LEFT JOIN category c ON c.id = s.category_id
    WHERE s.anonymized_at IS NULL
      ${supporterId ? sql`AND s.id = ${supporterId}` : sql``}
    GROUP BY s.id, s.display_name, s.type, s.locale, s.last_contact_at, c.name_ro, c.name_en
    HAVING count(d.id) > 0
  `);
  return res.rows as unknown as DailyInsightSourceRow[];
}

interface AiInsightItem {
  id?: string;
  reasonRo?: string;
  reasonEn?: string;
  nextActionRo?: string;
  nextActionEn?: string;
}

function validField(source: string, value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v || v.length > max) return null;
  return checkNoNewFacts(source, v).ok ? v : null;
}

/**
 * Jobul zilnic AI: risc de pierdere + next best action („pe cine să sun azi”).
 * AI-ul primește doar date agregate (fără email / telefon); dacă nu răspunde sau
 * inventează cifre, rămân explicațiile deterministe calculate aici.
 */
export async function generateDailyInsights(day = todayDay()) {
  const [rows, baseCurrency] = await Promise.all([querySupporterStats(), getBaseCurrency()]);
  const candidates = rows
    .filter((r) => r.last_donation)
    .map((r) => scoreSupporter(r, day, baseCurrency))
    .sort((a, b) => b.riskScore - a.riskScore || b.total - a.total);

  let top = candidates.filter((c) => c.riskScore >= 30).slice(0, 8);
  if (top.length === 0) top = candidates.slice(0, 5);
  if (top.length === 0) {
    await audit({
      userId: null,
      action: "ai.daily_insights",
      entity: "ai_daily_insight",
      entityId: null,
      changes: { day, count: 0 },
    });
    return { day, count: 0 };
  }

  try {
    const byId = new Map(top.map((c, i) => [`i${i + 1}`, c]));
    const input = top.map((c, i) => ({
      id: `i${i + 1}`,
      name: c.displayName,
      category: c.categoryRo,
      donations: c.donations,
      total: c.total,
      currency: baseCurrency,
      lastDonation: c.lastDonation,
      daysSinceLast: c.daysSinceLast,
      factsRo: c.reasonRo,
      factsEn: c.reasonEn,
    }));
    const text = await askAi({
      purpose: "ai.daily_insights",
      system:
        "Ești asistent CRM pentru un hospice. Pentru fiecare susținător din lista JSON, scrie un motiv scurt al riscului de pierdere și o acțiune concretă pentru azi, în română și în engleză. Folosește DOAR cifrele și numele din datele primite; nu inventa sume, date sau nume. Răspunde DOAR cu JSON valid: [{\"id\":\"i1\",\"reasonRo\":\"...\",\"reasonEn\":\"...\",\"nextActionRo\":\"...\",\"nextActionEn\":\"...\"}].",
      prompt: JSON.stringify(input),
    });
    const parsed = parseJsonLoose<AiInsightItem[]>(text);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item || typeof item !== "object" || !item.id) continue;
        const c = byId.get(item.id);
        if (!c) continue;
        const source = `${c.reasonRo}\n${c.reasonEn}\n${c.nextActionRo}\n${c.nextActionEn}\n${c.displayName}\n${c.lastDonation}\n${day}`;
        const reasonRo = validField(source, item.reasonRo, 400);
        const reasonEn = validField(source, item.reasonEn, 400);
        const nextActionRo = validField(source, item.nextActionRo, 300);
        const nextActionEn = validField(source, item.nextActionEn, 300);
        if (reasonRo) c.reasonRo = reasonRo;
        if (reasonEn) c.reasonEn = reasonEn;
        if (nextActionRo) c.nextActionRo = nextActionRo;
        if (nextActionEn) c.nextActionEn = nextActionEn;
      }
    }
  } catch (err) {
    console.warn("[ai] daily insights fallback:", err instanceof Error ? err.message : err);
  }

  for (const c of top) {
    await db
      .insert(aiDailyInsight)
      .values({
        day,
        supporterId: c.supporterId,
        riskScore: c.riskScore,
        reasonRo: c.reasonRo,
        reasonEn: c.reasonEn,
        nextActionRo: c.nextActionRo,
        nextActionEn: c.nextActionEn,
      })
      .onConflictDoUpdate({
        target: [aiDailyInsight.day, aiDailyInsight.supporterId],
        set: {
          riskScore: c.riskScore,
          reasonRo: c.reasonRo,
          reasonEn: c.reasonEn,
          nextActionRo: c.nextActionRo,
          nextActionEn: c.nextActionEn,
        },
      });
  }

  await audit({
    userId: null,
    action: "ai.daily_insights",
    entity: "ai_daily_insight",
    entityId: null,
    changes: { day, count: top.length },
  });
  return { day, count: top.length };
}

export async function getDailyInsights(day = todayDay()) {
  return db
    .select({
      id: aiDailyInsight.id,
      supporterId: aiDailyInsight.supporterId,
      displayName: supporter.displayName,
      riskScore: aiDailyInsight.riskScore,
      reasonRo: aiDailyInsight.reasonRo,
      reasonEn: aiDailyInsight.reasonEn,
      nextActionRo: aiDailyInsight.nextActionRo,
      nextActionEn: aiDailyInsight.nextActionEn,
    })
    .from(aiDailyInsight)
    .innerJoin(supporter, eq(supporter.id, aiDailyInsight.supporterId))
    .where(eq(aiDailyInsight.day, day))
    .orderBy(desc(aiDailyInsight.riskScore))
    .limit(8);
}

export async function countDailyInsights(day = todayDay()) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiDailyInsight)
    .where(eq(aiDailyInsight.day, day));
  return Number(row?.count ?? 0);
}

/** La pornirea worker-ului: generează pentru azi doar dacă nu există deja. */
export async function ensureTodayInsights(day = todayDay()) {
  const existing = await countDailyInsights(day);
  if (existing > 0) return { day, count: existing, generated: false };
  const result = await generateDailyInsights(day);
  return { ...result, generated: true };
}

/**
 * Riscul de pierdere pentru un singur susținător (fișa lui): explicația AI de azi dacă
 * există, altfel scorul și motivul deterministe. null dacă nu are donații.
 */
export async function getSupporterRisk(supporterId: string, day = todayDay()) {
  const [saved] = await db
    .select()
    .from(aiDailyInsight)
    .where(sql`${aiDailyInsight.supporterId} = ${supporterId} AND ${aiDailyInsight.day} = ${day}`)
    .limit(1);
  if (saved) {
    return {
      riskScore: saved.riskScore,
      reasonRo: saved.reasonRo,
      reasonEn: saved.reasonEn,
      nextActionRo: saved.nextActionRo,
      nextActionEn: saved.nextActionEn,
      fromAi: true,
    };
  }
  const [rows, baseCurrency] = await Promise.all([
    querySupporterStats(supporterId),
    getBaseCurrency(),
  ]);
  if (!rows[0]) return null;
  const c = scoreSupporter(rows[0], day, baseCurrency);
  return {
    riskScore: c.riskScore,
    reasonRo: c.reasonRo,
    reasonEn: c.reasonEn,
    nextActionRo: c.nextActionRo,
    nextActionEn: c.nextActionEn,
    fromAi: false,
  };
}
