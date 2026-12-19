"use server";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { startJob } from "@/lib/jobs";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { acceptTagSuggestion, dismissTagSuggestion } from "@/modules/ai/tagging";
import {
  answerQuestion,
  createBoardReport,
  type AskReportResult,
  type ReportPeriodKind,
} from "@/modules/ai/reports";

export interface AskState {
  /** Id-ul operației din fundal; rezultatul (AskReportResult) vine prin useBackgroundJob. */
  jobId?: string;
  error?: "empty" | "failed";
}
export type { AskReportResult };

export async function askReportQuestionAction(
  _prev: AskState,
  formData: FormData,
): Promise<AskState> {
  const user = await requirePermission("ai.use");
  await requirePermission("reports.view");
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return { error: "empty" };
  if (question.length > 500) return { error: "failed" };
  try {
    const locale = (await getLocale()) === "en" ? "en" : "ro";
    const jobId = await startJob("reports.ask", user.id, () =>
      answerQuestion({ question, locale, userId: user.id }),
    );
    return { jobId };
  } catch (err) {
    console.error("[reports] ask:", err);
    return { error: "failed" };
  }
}

export interface BoardReportState {
  /** Id-ul operației din fundal; la final rezultatul e `{ reportId }`. */
  jobId?: string;
  error?: "invalid" | "failed";
}

const reportSchema = z
  .object({
    kind: z.enum(["monthly", "quarterly"]),
    year: z.coerce.number().int().min(2000).max(2100),
    period: z.coerce.number().int().min(1).max(12),
  })
  .refine((v) => v.kind === "monthly" || v.period <= 4, { message: "Invalid quarter" });

export async function generateBoardReportAction(
  _prev: BoardReportState,
  formData: FormData,
): Promise<BoardReportState> {
  const user = await requirePermission("reports.view");
  const parsed = reportSchema.safeParse({
    kind: formData.get("kind"),
    year: formData.get("year"),
    period: formData.get("period"),
  });
  if (!parsed.success) return { error: "invalid" };
  try {
    const locale = (await getLocale()) === "en" ? "en" : "ro";
    const jobId = await startJob("reports.board", user.id, async () => {
      const reportId = await createBoardReport({
      kind: parsed.data.kind as ReportPeriodKind,
      year: parsed.data.year,
      period: parsed.data.period,
      locale,
      allowAi: can(user, "ai.use"),
      userId: user.id,
      });
      return { reportId };
    });
    return { jobId };
  } catch (err) {
    console.error("[reports] generate:", err);
    return { error: "failed" };
  }
}

export async function acceptTagAction(id: string) {
  const user = await requirePermission("ai.use");
  await acceptTagSuggestion(id, user.id);
  revalidatePath("/reports");
}

export async function dismissTagAction(id: string) {
  const user = await requirePermission("ai.use");
  await dismissTagSuggestion(id, user.id);
  revalidatePath("/reports");
}
