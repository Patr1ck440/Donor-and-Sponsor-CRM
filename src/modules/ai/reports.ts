import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { boardReport } from "@/db/schema";
import { askAi, askAiWithTools, checkNoNewFacts } from "@/lib/ai";
import { getCachedAnswer, saveCachedAnswer } from "./answer-cache";
import { audit } from "@/lib/audit";
import { formatMoney } from "@/lib/currency";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { getCategoryTotalsBetween, getObjectivesDashboard } from "@/modules/objectives/queries";
import {
  createReportTools,
  detectIntent,
  runReportTool,
  runReportToolByName,
  type ChartSpec,
  type Locale,
  type ReportToolName,
  type ToolPayload,
} from "./tools";

export interface AskReportResult {
  ok: boolean;
  question: string;
  tool: ReportToolName;
  chart: ChartSpec;
  explanation: string;
  facts: string[];
  data: unknown;
  usedAi: boolean;
  /** Cod scurt dacă AI-ul nu a putut fi folosit (ex. strict_local, missing_api_key). */
  notice?: string;
}

const AI_NOTICE_CODES = new Set(["strict_local", "missing_api_key", "provider_error", "invalid_provider"]);

function errorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" && AI_NOTICE_CODES.has(code)) return code;
  }
  return "provider_error";
}

function isToolPayload(value: unknown): value is ToolPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "chart" in value &&
    "facts" in value &&
    "tool" in value
  );
}

/**
 * Întrebare în limbaj natural: AI-ul alege un tool read-only, tool-ul întoarce date
 * structurate, iar răspunsul final e verificat (fără cifre/nume inventate).
 * Dacă modelul local nu suportă tool calling sau nu răspunde, se folosește un fallback
 * determinist pe cuvinte-cheie, ca raportul să funcționeze mereu.
 */
export async function answerQuestion(opts: {
  question: string;
  locale: Locale;
  userId?: string | null;
  /** true = ignoră cache-ul și recalculează (folosit de pre-încălzirea pentru demo). */
  fresh?: boolean;
}): Promise<AskReportResult> {
  if (!opts.fresh) {
    const cached = await getCachedAnswer(opts.question, opts.locale);
    if (cached) return cached;
  }
  const result = await computeAnswer(opts);
  await saveCachedAnswer(opts.question, opts.locale, result).catch(() => {});
  return result;
}

async function computeAnswer(opts: {
  question: string;
  locale: Locale;
  userId?: string | null;
}): Promise<AskReportResult> {
  const question = opts.question.trim();
  const defaultYear = new Date().getFullYear();
  const locale = opts.locale;
  const yearLabel = defaultYear;

  let fallbackNotice: string | undefined;
  try {
    const tools = createReportTools(locale);
    const system =
      locale === "ro"
        ? `Ești analistul de date al unui hospice. Răspunde în română. Ai voie să folosești DOAR tool-urile read-only puse la dispoziție; nu inventa cifre. Alege tool-ul potrivit întrebării, cu anul potrivit (anul curent este ${yearLabel}; dacă întrebarea nu specifică anul, folosește anul curent). După ce primești rezultatul tool-ului, scrie o explicație scurtă de maximum 3 propoziții, care folosește doar cifrele și numele din rezultat.`
        : `You are the data analyst of a hospice. Answer in English. You may ONLY use the read-only tools provided; never invent numbers. Pick the right tool for the question and the right year (the current year is ${yearLabel}; if the question does not mention a year, use the current year). After the tool result arrives, write a short explanation of at most 3 sentences using only numbers and names from the result.`;
    const result = await askAiWithTools({
      purpose: "reports.question",
      prompt: question,
      system,
      tools,
      maxSteps: 4,
      userId: opts.userId,
    });
    const toolResult = [...result.toolResults].reverse().find((r) => isToolPayload(r.output));
    if (toolResult && isToolPayload(toolResult.output)) {
      const payload = toolResult.output;
      const factsText = payload.facts.join("\n");
      const aiText = result.text.trim();
      const explanation =
        aiText && checkNoNewFacts(factsText, aiText).ok ? aiText : payload.facts.join(" ");
      return {
        ok: true,
        question,
        tool: payload.tool,
        chart: payload.chart,
        explanation,
        facts: payload.facts,
        data: payload.data,
        usedAi: true,
      };
    }
  } catch (err) {
    fallbackNotice = errorCode(err);
    console.warn("[ai] reports.question fallback:", err instanceof Error ? err.message : err);
  }

  const intent = detectIntent(question, defaultYear);
  const payload = await runReportToolByName(intent, locale);
  return {
    ok: true,
    question,
    tool: payload.tool,
    chart: payload.chart,
    explanation: payload.facts.join(" "),
    facts: payload.facts,
    data: payload.data,
    usedAi: false,
    notice: fallbackNotice,
  };
}

// ---------- Raport pentru board ----------

export type ReportPeriodKind = "monthly" | "quarterly";

export interface BoardReportCategory {
  id: string;
  name: string;
  total: number;
  donations: number;
  supporters: number;
  sharePct: number;
}

export interface BoardReportObjective {
  categoryId: string;
  name: string;
  targetAmount: number;
  targetSupporters: number;
  raisedAmount: number;
  supporterCount: number;
  amountPct: number;
  supportersPct: number;
  overallPct: number;
  reached: boolean;
  reachesTarget: boolean;
  forecastAmount: number;
}

export interface BoardReportData {
  kind: ReportPeriodKind;
  year: number;
  period: number;
  periodStart: string;
  periodEnd: string;
  locale: Locale;
  baseCurrency: string;
  generatedAt: string;
  totals: { total: number; donations: number; supporters: number };
  byCategory: BoardReportCategory[];
  objectives: BoardReportObjective[];
  donors: { newCount: number; lostCount: number };
  monthly: { month: number; total: number; donations: number }[];
  narrativeSource: "ai" | "template";
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function periodBounds(year: number, kind: ReportPeriodKind, period: number) {
  let startMonth: number;
  let endMonth: number;
  if (kind === "monthly") {
    startMonth = period;
    endMonth = period;
  } else {
    startMonth = (period - 1) * 3 + 1;
    endMonth = period * 3;
  }
  const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  return {
    periodStart: `${year}-${pad2(startMonth)}-01`,
    periodEnd: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
  };
}

const MONTHS: Record<Locale, string[]> = {
  ro: ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

export function reportTitle(kind: ReportPeriodKind, year: number, period: number, locale: Locale) {
  if (locale === "ro") {
    return kind === "monthly"
      ? `Raport lunar – ${MONTHS.ro[period - 1]} ${year}`
      : `Raport trimestrial – T${period} ${year}`;
  }
  return kind === "monthly"
    ? `Monthly report – ${MONTHS.en[period - 1]} ${year}`
    : `Quarterly report – Q${period} ${year}`;
}

export function buildNarrativeTemplate(data: Omit<BoardReportData, "narrativeSource">) {
  const { locale, baseCurrency, periodStart, periodEnd, totals, byCategory, objectives, donors, year } = data;
  const money = (n: number) => formatMoney(n, baseCurrency, locale);
  if (locale === "ro") {
    const donationWord = (n: number) => (n === 1 ? "o donație" : `${n} donații`);
    const cats = byCategory
      .filter((c) => c.total > 0)
      .map((c) => `${c.name} (${money(c.total)}, ${donationWord(c.donations)})`)
      .join(", ");
    const objs = objectives
      .map(
        (o) =>
          `${o.name}: ${money(o.raisedAmount)} din ${money(o.targetAmount)} (${o.amountPct.toFixed(1)}%), ${o.supporterCount} din ${o.targetSupporters} susținători${o.reached ? " – țintă atinsă" : ""}`,
      )
      .join("; ");
    const donationsPhrase =
      totals.donations === 1
        ? "a fost înregistrată o donație"
        : `au fost înregistrate ${totals.donations} donații`;
    const supportersPhrase =
      totals.supporters === 1 ? "de la un susținător" : `de la ${totals.supporters} susținători`;
    const newPhrase =
      donors.newCount === 1 ? "A apărut un donator nou" : `Au apărut ${donors.newCount} donatori noi`;
    const lostPhrase =
      donors.lostCount === 1
        ? `iar un donator care dăduse în ${year - 1} nu a mai donat în ${year}`
        : `iar ${donors.lostCount} donatori care dăduseră în ${year - 1} nu au mai donat în ${year}`;
    return `În perioada ${periodStart} – ${periodEnd} (${year}) ${donationsPhrase}, în valoare totală de ${money(totals.total)}, ${supportersPhrase}.${cats ? ` Pe categorii: ${cats}.` : ""}${objs ? ` Stadiul obiectivelor pe ${year}: ${objs}.` : ""} ${newPhrase}, ${lostPhrase}.`;
  }
  const cats = byCategory
    .filter((c) => c.total > 0)
    .map(
      (c) =>
        `${c.name} (${money(c.total)}, ${c.donations === 1 ? "1 donation" : `${c.donations} donations`})`,
    )
    .join(", ");
  const objs = objectives
    .map(
      (o) =>
        `${o.name}: ${money(o.raisedAmount)} of ${money(o.targetAmount)} (${o.amountPct.toFixed(1)}%), ${o.supporterCount} of ${o.targetSupporters} supporters${o.reached ? " – target reached" : ""}`,
    )
    .join("; ");
  const donationsPhrase =
    totals.donations === 1
      ? "there was 1 donation"
      : `there were ${totals.donations} donations`;
  const supportersPhrase =
    totals.supporters === 1 ? "from 1 supporter" : `from ${totals.supporters} supporters`;
  const newPhrase =
    donors.newCount === 1 ? "There was 1 new donor" : `There were ${donors.newCount} new donors`;
  const lostPhrase =
    donors.lostCount === 1
      ? `while 1 donor who gave in ${year - 1} did not give in ${year}`
      : `while ${donors.lostCount} donors who gave in ${year - 1} did not give in ${year}`;
  return `Between ${periodStart} and ${periodEnd} (${year}) ${donationsPhrase} totalling ${money(totals.total)}, ${supportersPhrase}.${cats ? ` By category: ${cats}.` : ""}${objs ? ` Objective status for ${year}: ${objs}.` : ""} ${newPhrase}, ${lostPhrase}.`;
}

/** Construiește datele raportului și paragraful (AI dacă e disponibil și sigur, altfel șablon). */
export async function buildBoardReportData(opts: {
  kind: ReportPeriodKind;
  year: number;
  period: number;
  locale: Locale;
  allowAi: boolean;
  userId?: string | null;
}): Promise<Omit<BoardReportData, "narrativeSource"> & { narrative: string; narrativeSource: "ai" | "template" }> {
  const { kind, year, period, locale } = opts;
  const { periodStart, periodEnd } = periodBounds(year, kind, period);
  const baseCurrency = await getBaseCurrency();

  const [categoryRows, objectivesRaw, monthlyPayload, donorsPayload] = await Promise.all([
    getCategoryTotalsBetween(periodStart, periodEnd),
    getObjectivesDashboard(year),
    runReportTool("monthly_totals", { year }, locale),
    runReportTool("new_and_lost_donors", { year }, locale),
  ]);

  const byCategoryRaw: BoardReportCategory[] = categoryRows.map((r) => ({
    id: r.categoryId,
    name: locale === "ro" ? r.nameRo : r.nameEn,
    total: Number(r.total),
    donations: Number(r.donations),
    supporters: Number(r.supporters),
    sharePct: 0,
  }));
  const total = byCategoryRaw.reduce((s, c) => s + c.total, 0);
  const byCategory = byCategoryRaw.map((c) => ({
    ...c,
    sharePct: total > 0 ? Math.round((c.total / total) * 1000) / 10 : 0,
  }));
  const totals = {
    total,
    donations: byCategory.reduce((s, c) => s + c.donations, 0),
    supporters: byCategory.reduce((s, c) => s + c.supporters, 0),
  };

  const objectives: BoardReportObjective[] = objectivesRaw
    .filter((o) => o.objective && o.progress)
    .map((o) => ({
      categoryId: o.category.id,
      name: locale === "ro" ? o.category.nameRo : o.category.nameEn,
      targetAmount: Number(o.objective!.targetAmount),
      targetSupporters: o.objective!.targetSupporters,
      raisedAmount: o.raisedAmount,
      supporterCount: o.supporterCount,
      amountPct: o.progress!.amountPct,
      supportersPct: o.progress!.supportersPct,
      overallPct: o.progress!.overallPct,
      reached: o.progress!.reached,
      reachesTarget: o.progress!.reachesTarget,
      forecastAmount: o.progress!.forecastAmount,
    }));

  const monthly = ((monthlyPayload.data as { months: { month: number; total: number; donations: number }[] })
    .months ?? []).map((m) => ({ month: m.month, total: m.total, donations: m.donations }));
  const donorsData = donorsPayload.data as { newCount: number; lostCount: number };
  const donors = { newCount: donorsData.newCount ?? 0, lostCount: donorsData.lostCount ?? 0 };

  const baseData = {
    kind,
    year,
    period,
    periodStart,
    periodEnd,
    locale,
    baseCurrency,
    generatedAt: new Date().toISOString(),
    totals,
    byCategory,
    objectives,
    donors,
    monthly,
  };

  const template = buildNarrativeTemplate(baseData);
  let narrative = template;
  let narrativeSource: "ai" | "template" = "template";

  if (opts.allowAi) {
    try {
      const factsText = template;
      const system =
        locale === "ro"
          ? "Ești analistul unui hospice. Scrie un singur paragraf clar pentru consiliul de administrație, în română, pe baza datelor primite. Nu inventa cifre, date sau nume; folosește doar cifrele din textul primit."
          : "You are a hospice analyst. Write one clear paragraph for the board of directors, in English, based on the data provided. Do not invent numbers, dates or names; use only the figures from the text provided.";
      const aiText = await askAi({
        purpose: "reports.board",
        prompt: factsText,
        system,
        userId: opts.userId,
      });
      const trimmed = aiText.trim();
      if (trimmed && checkNoNewFacts(factsText, trimmed).ok) {
        narrative = trimmed;
        narrativeSource = "ai";
      }
    } catch (err) {
      console.warn("[ai] reports.board fallback:", err instanceof Error ? err.message : err);
    }
  }

  return { ...baseData, narrative, narrativeSource };
}

export async function createBoardReport(opts: {
  kind: ReportPeriodKind;
  year: number;
  period: number;
  locale: Locale;
  allowAi: boolean;
  userId: string | null;
}): Promise<string> {
  const built = await buildBoardReportData(opts);
  const data: BoardReportData = {
    kind: built.kind,
    year: built.year,
    period: built.period,
    periodStart: built.periodStart,
    periodEnd: built.periodEnd,
    locale: built.locale,
    baseCurrency: built.baseCurrency,
    generatedAt: built.generatedAt,
    totals: built.totals,
    byCategory: built.byCategory,
    objectives: built.objectives,
    donors: built.donors,
    monthly: built.monthly,
    narrativeSource: built.narrativeSource,
  };
  const [row] = await db
    .insert(boardReport)
    .values({
      kind: opts.kind,
      year: opts.year,
      period: opts.period,
      periodStart: built.periodStart,
      periodEnd: built.periodEnd,
      locale: opts.locale,
      data,
      narrative: built.narrative,
      createdBy: opts.userId,
    })
    .returning({ id: boardReport.id });
  await audit({
    userId: opts.userId,
    action: "report.generate",
    entity: "board_report",
    entityId: row.id,
    changes: { kind: opts.kind, year: opts.year, period: opts.period, narrativeSource: built.narrativeSource },
  });
  return row.id;
}

export async function getBoardReport(id: string) {
  const [row] = await db.select().from(boardReport).where(eq(boardReport.id, id)).limit(1);
  return row ?? null;
}

export async function listBoardReports(limit = 20) {
  return db
    .select({
      id: boardReport.id,
      kind: boardReport.kind,
      year: boardReport.year,
      period: boardReport.period,
      locale: boardReport.locale,
      createdAt: boardReport.createdAt,
    })
    .from(boardReport)
    .orderBy(desc(boardReport.createdAt))
    .limit(limit);
}

// ---------- Export PDF (HTML → PDF cu Playwright) ----------

export function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildReportHtml(report: {
  kind: string;
  year: number;
  period: number;
  periodStart: string;
  periodEnd: string;
  locale: string;
  narrative: string;
  data: unknown;
}) {
  const data = report.data as BoardReportData;
  const locale: Locale = report.locale === "en" ? "en" : "ro";
  const money = (n: number) => formatMoney(n, data.baseCurrency ?? "RON", locale);
  const title = reportTitle(data.kind ?? (report.kind as ReportPeriodKind), report.year, report.period, locale);
  const labels =
    locale === "ro"
      ? {
          period: "Perioada",
          summary: "Sumar",
          category: "Categorie",
          amount: "Sumă",
          donations: "Donații",
          supporters: "Susținători",
          share: "Pondere",
          objectives: "Obiective",
          target: "Țintă",
          progress: "Progres",
          monthly: "Evoluția lunară",
          donors: "Donatori noi și pierduți",
          newDonors: "Donatori noi",
          lostDonors: "Donatori pierduți",
          total: "Total",
          month: "Luna",
          generatedBy: "Generat cu Donor CRM",
        }
      : {
          period: "Period",
          summary: "Summary",
          category: "Category",
          amount: "Amount",
          donations: "Donations",
          supporters: "Supporters",
          share: "Share",
          objectives: "Objectives",
          target: "Target",
          progress: "Progress",
          monthly: "Monthly evolution",
          donors: "New and lost donors",
          newDonors: "New donors",
          lostDonors: "Lost donors",
          total: "Total",
          month: "Month",
          generatedBy: "Generated with Donor CRM",
        };
  const months = MONTHS[locale];
  const maxMonthly = Math.max(1, ...data.monthly.map((m) => m.total));
  const monthlyBars = data.monthly
    .map(
      (m) => `<tr>
        <td>${months[m.month - 1]}</td>
        <td style="width:55%"><div class="bar"><span style="width:${((m.total / maxMonthly) * 100).toFixed(1)}%"></span></div></td>
        <td class="num">${escapeHtml(money(m.total))}</td>
        <td class="num">${m.donations}</td>
      </tr>`,
    )
    .join("");

  const categoryRows = data.byCategory
    .map(
      (c) => `<tr>
        <td>${escapeHtml(c.name)}</td>
        <td class="num">${escapeHtml(money(c.total))}</td>
        <td class="num">${c.donations}</td>
        <td class="num">${c.supporters}</td>
        <td class="num">${c.sharePct.toFixed(1)}%</td>
      </tr>`,
    )
    .join("");

  const objectiveRows = data.objectives
    .map(
      (o) => `<tr>
        <td>${escapeHtml(o.name)}</td>
        <td class="num">${escapeHtml(money(o.raisedAmount))} / ${escapeHtml(money(o.targetAmount))}</td>
        <td><div class="bar"><span style="width:${Math.min(100, o.amountPct).toFixed(1)}%"></span></div></td>
        <td class="num">${o.amountPct.toFixed(1)}%</td>
        <td class="num">${o.supporterCount} / ${o.targetSupporters}</td>
        <td>${o.reached ? "✓" : o.reachesTarget ? "↗" : "✗"}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1c1917; margin: 0; padding: 32px 36px; font-size: 12px; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #115e59; }
  h2 { font-size: 14px; margin: 22px 0 8px; color: #115e59; border-bottom: 1px solid #d6d3d1; padding-bottom: 4px; }
  .muted { color: #57534e; }
  .summary { background: #f5f5f4; border-left: 4px solid #0f766e; padding: 12px 14px; margin: 14px 0; line-height: 1.55; }
  .kpis { display: flex; gap: 12px; margin: 14px 0; }
  .kpi { flex: 1; border: 1px solid #d6d3d1; border-radius: 6px; padding: 10px 12px; }
  .kpi .value { font-size: 16px; font-weight: 600; color: #115e59; }
  .kpi .label { font-size: 10px; color: #57534e; text-transform: uppercase; letter-spacing: .04em; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #e7e5e4; vertical-align: middle; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #57534e; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .bar { background: #e7e5e4; border-radius: 4px; height: 9px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: #0f766e; border-radius: 4px; }
  footer { margin-top: 26px; font-size: 10px; color: #78716c; border-top: 1px solid #d6d3d1; padding-top: 8px; }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="muted">${labels.period}: ${escapeHtml(report.periodStart)} – ${escapeHtml(report.periodEnd)}</div>

  <div class="kpis">
    <div class="kpi"><div class="label">${labels.total}</div><div class="value">${escapeHtml(money(data.totals.total))}</div></div>
    <div class="kpi"><div class="label">${labels.donations}</div><div class="value">${data.totals.donations}</div></div>
    <div class="kpi"><div class="label">${labels.supporters}</div><div class="value">${data.totals.supporters}</div></div>
    <div class="kpi"><div class="label">${labels.newDonors}</div><div class="value">${data.donors.newCount}</div></div>
    <div class="kpi"><div class="label">${labels.lostDonors}</div><div class="value">${data.donors.lostCount}</div></div>
  </div>

  <h2>${labels.summary}</h2>
  <div class="summary">${escapeHtml(report.narrative)}</div>

  <h2>${labels.category}</h2>
  <table>
    <thead><tr><th>${labels.category}</th><th class="num">${labels.amount}</th><th class="num">${labels.donations}</th><th class="num">${labels.supporters}</th><th class="num">${labels.share}</th></tr></thead>
    <tbody>${categoryRows || `<tr><td colspan="5" class="muted">—</td></tr>`}</tbody>
  </table>

  <h2>${labels.objectives} ${report.year}</h2>
  <table>
    <thead><tr><th>${labels.category}</th><th class="num">${labels.progress}</th><th></th><th class="num">%</th><th class="num">${labels.supporters}</th><th></th></tr></thead>
    <tbody>${objectiveRows || `<tr><td colspan="6" class="muted">—</td></tr>`}</tbody>
  </table>

  <h2>${labels.monthly} ${report.year}</h2>
  <table>
    <thead><tr><th>${labels.month}</th><th></th><th class="num">${labels.amount}</th><th class="num">${labels.donations}</th></tr></thead>
    <tbody>${monthlyBars}</tbody>
  </table>

  <footer>${labels.generatedBy} · ${new Date(data.generatedAt ?? Date.now()).toLocaleDateString(locale === "ro" ? "ro-RO" : "en-GB")}</footer>
</body>
</html>`;
}
