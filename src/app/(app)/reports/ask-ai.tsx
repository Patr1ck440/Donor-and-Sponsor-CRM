"use client";
import { useActionState, useState } from "react";
import { useBackgroundJob } from "@/hooks/use-background-job";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AiChart } from "./ai-chart";
import { askReportQuestionAction, type AskReportResult, type AskState } from "./actions";

export function AskAi({ canUseAi }: { canUseAi: boolean }) {
  const t = useTranslations("objectives.reports.ask");
  const [question, setQuestion] = useState("");
  // Întrebarea rulează în fundal: utilizatorul poate naviga, iar răspunsul îl așteaptă aici.
  const job = useBackgroundJob<AskReportResult>("reports.ask");
  const [state, formAction, starting] = useActionState<AskState, FormData>(
    async (prev, fd) => {
      const r = await askReportQuestionAction(prev, fd);
      job.track(r.jobId);
      return r;
    },
    {},
  );
  const pending = starting || job.running;

  if (!canUseAi) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{t("noPermission")}</p>
        </CardContent>
      </Card>
    );
  }

  const examples = [t("example1"), t("example2"), t("example3"), t("example4")];
  const result = job.result;

  return (
    <Card data-tour="ask-ai">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form action={formAction} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              name="question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t("placeholder")}
              maxLength={500}
              aria-label={t("title")}
              required
            />
            <Button type="submit" disabled={pending}>
              {pending ? t("submitting") : t("submit")}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("examples")}:</span>
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setQuestion(ex)}
                className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {ex}
              </button>
            ))}
          </div>
        </form>

        {job.running && (
          <p className="text-sm text-muted-foreground" role="status">
            {t("runningInBackground")}
          </p>
        )}
        {(state.error || job.status === "failed") && (
          <p className="text-sm text-destructive" role="alert">
            {state.error === "empty" ? t("empty") : t("error")}
          </p>
        )}

        {result && (
          <div className="flex flex-col gap-3 rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">{result.chart.title}</div>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {result.usedAi ? t("aiUsed") : t("fallback")}
              </span>
            </div>
            <AiChart spec={result.chart} baseCurrency={(result.data as { baseCurrency?: string })?.baseCurrency} />
            <p className="text-sm leading-relaxed">{result.explanation}</p>
            {result.notice && (
              <p className="text-xs text-muted-foreground">
                {t(`notice.${result.notice as "provider_error"}`)}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
