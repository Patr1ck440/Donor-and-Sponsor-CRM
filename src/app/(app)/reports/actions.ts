"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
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
  result?: AskReportResult;
  error?: "empty" | "failed";
}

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
    const result = await answerQuestion({ question, locale, userId: user.id });
    return { result };
  } catch (err) {
    console.error("[reports] ask:", err);
    return { error: "failed" };
  }
}

export interface BoardReportState {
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
  let id: string;
  try {
    const locale = (await getLocale()) === "en" ? "en" : "ro";
    id = await createBoardReport({
      kind: parsed.data.kind as ReportPeriodKind,
      year: parsed.data.year,
      period: parsed.data.period,
      locale,
      allowAi: can(user, "ai.use"),
      userId: user.id,
    });
  } catch (err) {
    console.error("[reports] generate:", err);
    return { error: "failed" };
  }
  revalidatePath("/reports");
  redirect(`/reports/${id}`);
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
