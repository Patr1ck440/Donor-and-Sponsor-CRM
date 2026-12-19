import { sql } from "drizzle-orm";
import { tool } from "ai";
import { z } from "zod";
import { db } from "@/db";
import { formatMoney } from "@/lib/currency";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { getObjectivesDashboard, getCategories } from "@/modules/objectives/queries";

/**
 * Tool-uri read-only pentru AI pe date. AI-ul nu vede niciodată SQL liber:
 * alege un tool, iar tool-ul întoarce date structurate (tip de grafic, serii, etichete)
 * fără email / telefon. Aplicația desenează graficul cu Recharts.
 */
export type Locale = "ro" | "en";

export interface ChartSpec {
  type: "bar" | "line" | "pie";
  title: string;
  labels: string[];
  series: { name: string; data: number[] }[];
  unit: "currency" | "count" | "percent";
}

export interface ToolPayload {
  tool: ReportToolName;
  chart: ChartSpec;
  /** Propoziții factuale, în limba cerută — folosite ca explicație de rezervă și pentru verificarea AI. */
  facts: string[];
  data: unknown;
}

import { detectIntent, type DetectedIntent, type ReportToolName } from "./intent";
export { detectIntent, type DetectedIntent, type ReportToolName };

const MONTHS: Record<Locale, string[]> = {
  ro: ["Ian", "Feb", "Mar", "Apr", "Mai", "Iun", "Iul", "Aug", "Sep", "Oct", "Noi", "Dec"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

function categoryName(cat: { nameRo: string; nameEn: string }, locale: Locale) {
  return locale === "ro" ? cat.nameRo : cat.nameEn;
}

// ---------- Interogări read-only (agregate, fără email / telefon) ----------

async function queryMonthlyTotals(year: number) {
  const res = await db.execute(sql`
    SELECT extract(month FROM d.received_on)::int AS month,
           coalesce(sum(d.amount_base), 0)::text AS total,
           count(*)::int AS donations
    FROM donation d
    WHERE d.received_on >= ${`${year}-01-01`} AND d.received_on <= ${`${year}-12-31`}
    GROUP BY extract(month FROM d.received_on)
    ORDER BY month
  `);
  const byMonth = new Map<number, { total: number; donations: number }>();
  for (const row of res.rows as unknown as { month: number; total: string; donations: number }[]) {
    byMonth.set(Number(row.month), { total: Number(row.total), donations: Number(row.donations) });
  }
  return Array.from({ length: 12 }, (_, i) => {
    const r = byMonth.get(i + 1);
    return { month: i + 1, total: r?.total ?? 0, donations: r?.donations ?? 0 };
  });
}

async function queryCategoryMonthly(year: number) {
  const res = await db.execute(sql`
    SELECT c.id AS category_id, c.name_ro, c.name_en,
           extract(month FROM d.received_on)::int AS month,
           coalesce(sum(d.amount_base), 0)::text AS total
    FROM donation d
    JOIN supporter s ON s.id = d.supporter_id
    JOIN category c ON c.id = s.category_id
    WHERE d.received_on >= ${`${year}-01-01`} AND d.received_on <= ${`${year}-12-31`}
    GROUP BY c.id, c.name_ro, c.name_en, extract(month FROM d.received_on)
    ORDER BY c.name_ro, month
  `);
  const rows = res.rows as unknown as {
    category_id: string;
    name_ro: string;
    name_en: string;
    month: number;
    total: string;
  }[];
  return rows.map((r) => ({ ...r, month: Number(r.month), total: Number(r.total) }));
}

interface LostRecurringRow {
  supporter_id: string;
  display_name: string;
  type: string;
  category_id: string | null;
  name_ro: string | null;
  name_en: string | null;
  prev_total: string;
  prev_count: number;
  last_donation: string;
}

/**
 * Donatori recurenți pierduți într-un an:
 * au fost recurenți înainte de an (cel puțin 2 donații sau donație de tip „recurring”),
 * au donat în anul precedent și nu au mai donat în anul cerut.
 */
async function queryRecurringDonorsLost(year: number): Promise<LostRecurringRow[]> {
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const prevStart = `${year - 1}-01-01`;
  const prevEnd = `${year - 1}-12-31`;
  const res = await db.execute(sql`
    WITH prev AS (
      SELECT d.supporter_id, s.display_name, s.type::text AS type,
             c.id AS category_id, c.name_ro, c.name_en,
             sum(d.amount_base)::text AS prev_total,
             count(*)::int AS prev_count,
             max(d.received_on)::text AS last_donation
      FROM donation d
      JOIN supporter s ON s.id = d.supporter_id
      LEFT JOIN category c ON c.id = s.category_id
      WHERE d.received_on >= ${prevStart} AND d.received_on <= ${prevEnd}
      GROUP BY d.supporter_id, s.display_name, s.type, c.id, c.name_ro, c.name_en
    ),
    hist AS (
      SELECT d.supporter_id,
             count(*)::int AS total_before,
             bool_or(d.kind = 'recurring') AS was_recurring
      FROM donation d
      WHERE d.received_on < ${start}
      GROUP BY d.supporter_id
    )
    SELECT p.*
    FROM prev p
    JOIN hist h ON h.supporter_id = p.supporter_id
    WHERE (h.total_before >= 2 OR h.was_recurring = true)
      AND NOT EXISTS (
        SELECT 1 FROM donation d2
        WHERE d2.supporter_id = p.supporter_id
          AND d2.received_on >= ${start} AND d2.received_on <= ${end}
      )
    ORDER BY p.prev_total DESC
  `);
  return res.rows as unknown as LostRecurringRow[];
}

async function queryNewAndLost(year: number) {
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const prevStart = `${year - 1}-01-01`;
  const prevEnd = `${year - 1}-12-31`;

  const newRes = await db.execute(sql`
    WITH first_donation AS (
      SELECT d.supporter_id, min(d.received_on)::text AS first_day
      FROM donation d
      GROUP BY d.supporter_id
    )
    SELECT f.supporter_id, s.display_name, f.first_day,
           extract(month FROM f.first_day::date)::int AS month
    FROM first_donation f
    JOIN supporter s ON s.id = f.supporter_id
    WHERE f.first_day >= ${start} AND f.first_day <= ${end}
    ORDER BY f.first_day DESC
  `);
  const newDonors = (
    newRes.rows as unknown as {
      supporter_id: string;
      display_name: string;
      first_day: string;
      month: number;
    }[]
  ).map((r) => ({ ...r, month: Number(r.month) }));

  const lostRes = await db.execute(sql`
    SELECT d.supporter_id, s.display_name,
           sum(d.amount_base)::text AS prev_total,
           max(d.received_on)::text AS last_donation
    FROM donation d
    JOIN supporter s ON s.id = d.supporter_id
    WHERE d.received_on >= ${prevStart} AND d.received_on <= ${prevEnd}
      AND NOT EXISTS (
        SELECT 1 FROM donation d2
        WHERE d2.supporter_id = d.supporter_id
          AND d2.received_on >= ${start} AND d2.received_on <= ${end}
      )
    GROUP BY d.supporter_id, s.display_name
    ORDER BY sum(d.amount_base) DESC
  `);
  const lostDonors = (
    lostRes.rows as unknown as {
      supporter_id: string;
      display_name: string;
      prev_total: string;
      last_donation: string;
    }[]
  ).map((r) => ({ ...r, prevTotal: Number(r.prev_total) }));

  return { newDonors, lostDonors };
}

async function queryTopDonors(year: number, limit: number) {
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const res = await db.execute(sql`
    SELECT s.id AS supporter_id, s.display_name, s.type::text AS type,
           sum(d.amount_base)::text AS total,
           count(*)::int AS donations
    FROM donation d
    JOIN supporter s ON s.id = d.supporter_id
    WHERE d.received_on >= ${start} AND d.received_on <= ${end}
    GROUP BY s.id, s.display_name, s.type
    ORDER BY sum(d.amount_base) DESC
    LIMIT ${limit}
  `);
  return (
    res.rows as unknown as {
      supporter_id: string;
      display_name: string;
      type: string;
      total: string;
      donations: number;
    }[]
  ).map((r) => ({
    supporterId: r.supporter_id,
    displayName: r.display_name,
    type: r.type,
    total: Number(r.total),
    donations: Number(r.donations),
  }));
}

// ---------- Payload-uri structurate pentru fiecare tool ----------

export async function runReportTool(
  name: ReportToolName,
  args: { year?: number; limit?: number },
  locale: Locale,
): Promise<ToolPayload> {
  const year = Math.trunc(Number(args.year) || new Date().getFullYear());
  const baseCurrency = await getBaseCurrency();
  const months = MONTHS[locale];
  const money = (n: number) => formatMoney(n, baseCurrency, locale);

  switch (name) {
    case "monthly_totals": {
      const rows = await queryMonthlyTotals(year);
      const total = rows.reduce((s, r) => s + r.total, 0);
      const count = rows.reduce((s, r) => s + r.donations, 0);
      return {
        tool: name,
        chart: {
          type: "line",
          title: locale === "ro" ? `Donații lunare în ${year}` : `Monthly donations in ${year}`,
          labels: months,
          series: [{ name: locale === "ro" ? "Total" : "Total", data: rows.map((r) => r.total) }],
          unit: "currency",
        },
        facts: [
          locale === "ro"
            ? `În ${year} au fost ${count} donații, în valoare totală de ${money(total)}.`
            : `In ${year} there were ${count} donations totalling ${money(total)}.`,
        ],
        data: { year, baseCurrency, months: rows },
      };
    }

    case "donations_by_category_month": {
      const rows = await queryCategoryMonthly(year);
      const categories = new Map<string, { nameRo: string; nameEn: string }>();
      for (const r of rows) {
        if (!categories.has(r.category_id)) {
          categories.set(r.category_id, { nameRo: r.name_ro, nameEn: r.name_en });
        }
      }
      const series = [...categories.entries()].map(([id, cat]) => {
        const data = Array.from({ length: 12 }, (_, i) => {
          const row = rows.find((r) => r.category_id === id && r.month === i + 1);
          return row?.total ?? 0;
        });
        return { name: categoryName(cat, locale), data };
      });
      const totalsByCat = [...categories.entries()].map(([id, cat]) => ({
        categoryId: id,
        name: categoryName(cat, locale),
        total: rows.filter((r) => r.category_id === id).reduce((s, r) => s + r.total, 0),
      }));
      const grandTotal = totalsByCat.reduce((s, c) => s + c.total, 0);
      const facts =
        totalsByCat.length === 0
          ? [
              locale === "ro"
                ? `Nu există donații în ${year}.`
                : `There are no donations in ${year}.`,
            ]
          : [
              locale === "ro"
                ? `În ${year}, donațiile pe categorii însumează ${money(grandTotal)}: ${totalsByCat
                    .map((c) => `${c.name} ${money(c.total)}`)
                    .join(", ")}.`
                : `In ${year}, donations by category total ${money(grandTotal)}: ${totalsByCat
                    .map((c) => `${c.name} ${money(c.total)}`)
                    .join(", ")}.`,
            ];
      return {
        tool: name,
        chart: {
          type: "bar",
          title:
            locale === "ro"
              ? `Donații pe categorie și lună în ${year}`
              : `Donations by category and month in ${year}`,
          labels: months,
          series,
          unit: "currency",
        },
        facts,
        data: { year, baseCurrency, categories: totalsByCat, rows },
      };
    }

    case "recurring_donors_lost": {
      const rows = await queryRecurringDonorsLost(year);
      const byCategory = new Map<string, { name: string; count: number; prevTotal: number }>();
      for (const r of rows) {
        const key = r.category_id ?? "none";
        const name =
          r.name_ro && r.name_en
            ? locale === "ro"
              ? r.name_ro
              : r.name_en
            : locale === "ro"
              ? "Fără categorie"
              : "Uncategorised";
        const current = byCategory.get(key) ?? { name, count: 0, prevTotal: 0 };
        current.count += 1;
        current.prevTotal += Number(r.prev_total);
        byCategory.set(key, current);
      }
      const totalPrev = rows.reduce((s, r) => s + Number(r.prev_total), 0);
      const donors = rows.map((r) => ({
        supporterId: r.supporter_id,
        displayName: r.display_name,
        type: r.type,
        category:
          r.name_ro && r.name_en ? (locale === "ro" ? r.name_ro : r.name_en) : null,
        previousTotal: Number(r.prev_total),
        previousDonations: Number(r.prev_count),
        lastDonation: r.last_donation,
      }));
      const facts =
        rows.length === 0
          ? [
              locale === "ro"
                ? `Nu am găsit donatori recurenți pierduți în ${year}: toți cei care au donat în ${year - 1} au donat și în ${year}.`
                : `No recurring donors were lost in ${year}: everyone who gave in ${year - 1} also gave in ${year}.`,
            ]
          : [
              locale === "ro"
                ? `În ${year} am pierdut ${rows.length} donatori recurenți (au donat în ${year - 1}, dar nu și în ${year}), care dăduseră în ${year - 1} ${money(totalPrev)}.`
                : `In ${year} we lost ${rows.length} recurring donors (they gave in ${year - 1} but not in ${year}); they had given ${money(totalPrev)} in ${year - 1}.`,
              locale === "ro"
                ? `Pe categorii: ${[...byCategory.values()].map((c) => `${c.name}: ${c.count}`).join(", ")}.`
                : `By category: ${[...byCategory.values()].map((c) => `${c.name}: ${c.count}`).join(", ")}.`,
            ];
      return {
        tool: name,
        chart: {
          type: "bar",
          title:
            locale === "ro"
              ? `Donatori recurenți pierduți în ${year}`
              : `Recurring donors lost in ${year}`,
          labels: [...byCategory.values()].map((c) => c.name),
          series: [
            {
              name: locale === "ro" ? "Donatori pierduți" : "Lost donors",
              data: [...byCategory.values()].map((c) => c.count),
            },
          ],
          unit: "count",
        },
        facts,
        data: { year, count: rows.length, totalPreviousAmount: totalPrev, donors },
      };
    }

    case "new_and_lost_donors": {
      const { newDonors, lostDonors } = await queryNewAndLost(year);
      const facts = [
        locale === "ro"
          ? `În ${year} au apărut ${newDonors.length} donatori noi și am pierdut ${lostDonors.length} donatori care dăduseră în ${year - 1}.`
          : `In ${year} there were ${newDonors.length} new donors and we lost ${lostDonors.length} donors who had given in ${year - 1}.`,
      ];
      return {
        tool: name,
        chart: {
          type: "bar",
          title: locale === "ro" ? `Donatori noi și pierduți în ${year}` : `New and lost donors in ${year}`,
          labels: [locale === "ro" ? "Donatori noi" : "New donors", locale === "ro" ? "Donatori pierduți" : "Lost donors"],
          series: [
            {
              name: locale === "ro" ? "Număr" : "Count",
              data: [newDonors.length, lostDonors.length],
            },
          ],
          unit: "count",
        },
        facts,
        data: { year, newCount: newDonors.length, lostCount: lostDonors.length, newDonors, lostDonors },
      };
    }

    case "top_donors": {
      const limit = Math.min(20, Math.max(1, Math.trunc(Number(args.limit) || 5)));
      const rows = await queryTopDonors(year, limit);
      const facts =
        rows.length === 0
          ? [locale === "ro" ? `Nu există donații în ${year}.` : `There are no donations in ${year}.`]
          : [
              locale === "ro"
                ? `Cei mai mari ${rows.length} donatori din ${year}: ${rows
                    .map((r) => `${r.displayName} (${money(r.total)})`)
                    .join(", ")}.`
                : `Top ${rows.length} donors in ${year}: ${rows
                    .map((r) => `${r.displayName} (${money(r.total)})`)
                    .join(", ")}.`,
            ];
      return {
        tool: name,
        chart: {
          type: "bar",
          title: locale === "ro" ? `Cei mai mari donatori în ${year}` : `Top donors in ${year}`,
          labels: rows.map((r) => r.displayName),
          series: [
            {
              name: locale === "ro" ? "Total donat" : "Total donated",
              data: rows.map((r) => r.total),
            },
          ],
          unit: "currency",
        },
        facts,
        data: { year, baseCurrency, donors: rows },
      };
    }

    case "objective_progress":
    default: {
      const dashboard = await getObjectivesDashboard(year);
      const withObjective = dashboard.filter((d) => d.objective && d.progress);
      const labels = withObjective.map((d) => categoryName(d.category, locale));
      const facts =
        withObjective.length === 0
          ? [locale === "ro" ? `Nu există obiective setate pentru ${year}.` : `No objectives set for ${year}.`]
          : withObjective.map((d) => {
              const p = d.progress!;
              return locale === "ro"
                ? `${categoryName(d.category, locale)}: ${money(d.raisedAmount)} din ${money(Number(d.objective!.targetAmount))} (${p.amountPct.toFixed(1)}%), ${d.supporterCount} din ${d.objective!.targetSupporters} susținători.`
                : `${categoryName(d.category, locale)}: ${money(d.raisedAmount)} of ${money(Number(d.objective!.targetAmount))} (${p.amountPct.toFixed(1)}%), ${d.supporterCount} of ${d.objective!.targetSupporters} supporters.`;
            });
      return {
        tool: "objective_progress",
        chart: {
          type: "bar",
          title: locale === "ro" ? `Progres obiective ${year} (%)` : `Objective progress ${year} (%)`,
          labels,
          series: [
            {
              name: locale === "ro" ? "Progres bani" : "Amount progress",
              data: withObjective.map((d) => Number((d.progress?.amountPct ?? 0).toFixed(1))),
            },
            {
              name: locale === "ro" ? "Progres susținători" : "Supporter progress",
              data: withObjective.map((d) => Number((d.progress?.supportersPct ?? 0).toFixed(1))),
            },
          ],
          unit: "percent",
        },
        facts,
        data: {
          year,
          objectives: withObjective.map((d) => ({
            categoryId: d.category.id,
            category: categoryName(d.category, locale),
            targetAmount: Number(d.objective!.targetAmount),
            targetSupporters: d.objective!.targetSupporters,
            raisedAmount: d.raisedAmount,
            supporterCount: d.supporterCount,
            amountPct: d.progress!.amountPct,
            supportersPct: d.progress!.supportersPct,
            reached: d.progress!.reached,
          })),
        },
      };
    }
  }
}

// ---------- Definiții tool calling pentru Vercel AI SDK ----------

export function createReportTools(locale: Locale) {
  const yearSchema = z
    .number()
    .int()
    .min(2000)
    .max(2100)
    .optional()
    .describe("Anul calendaristic (ex. 2026). Dacă lipsește, se folosește anul curent.");

  return {
    monthly_totals: tool({
      description:
        "Totalul donațiilor pe fiecare lună a unui an (sumă în moneda de bază și număr de donații). Folosește pentru evoluția lunară a donațiilor.",
      inputSchema: z.object({ year: yearSchema }),
      execute: async ({ year }) => runReportTool("monthly_totals", { year }, locale),
    }),
    donations_by_category_month: tool({
      description:
        "Donații pe categorie de susținători și lună într-un an. Folosește pentru comparații între categorii sau pentru donațiile unei categorii pe luni.",
      inputSchema: z.object({ year: yearSchema }),
      execute: async ({ year }) => runReportTool("donations_by_category_month", { year }, locale),
    }),
    recurring_donors_lost: tool({
      description:
        "Numărul și lista donatorilor recurenți pierduți într-un an: au donat în anul precedent, erau recurenți și nu au mai donat în anul cerut. Folosește pentru întrebări de tipul «Câți donatori recurenți am pierdut în 2026?».",
      inputSchema: z.object({ year: yearSchema }),
      execute: async ({ year }) => runReportTool("recurring_donors_lost", { year }, locale),
    }),
    new_and_lost_donors: tool({
      description:
        "Numărul donatorilor noi (prima donație vreodată în anul cerut) și al donatorilor pierduți (au donat în anul precedent, dar nu și în anul cerut).",
      inputSchema: z.object({ year: yearSchema }),
      execute: async ({ year }) => runReportTool("new_and_lost_donors", { year }, locale),
    }),
    top_donors: tool({
      description: "Cei mai mari donatori ai unui an, după suma totală donată.",
      inputSchema: z.object({
        year: yearSchema,
        limit: z.number().int().min(1).max(20).optional().describe("Câți donatori să întoarcă (implicit 5)."),
      }),
      execute: async ({ year, limit }) => runReportTool("top_donors", { year, limit }, locale),
    }),
    objective_progress: tool({
      description:
        "Progresul obiectivelor anuale pe categorii: ținta în bani, ținta în susținători, realizat și procente.",
      inputSchema: z.object({ year: yearSchema }),
      execute: async ({ year }) => runReportTool("objective_progress", { year }, locale),
    }),
  };
}

// ---------- Rezervă deterministă (dacă modelul nu suportă tool calling sau nu răspunde) ----------

export async function runReportToolByName(intent: DetectedIntent, locale: Locale) {
  return runReportTool(intent.tool, intent.args, locale);
}

// Re-export util pentru rapoarte
export const categoryLabel = categoryName;
export async function listCategoryNames(locale: Locale) {
  const cats = await getCategories();
  return cats.map((c) => ({ id: c.id, name: categoryName(c, locale) }));
}
