"use client";
import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useBackgroundJob } from "@/hooks/use-background-job";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { refreshDailyInsightsAction } from "./daily-actions";

export interface DailyInsightView {
  id: string;
  supporterId: string;
  displayName: string;
  riskScore: number;
  reasonRo: string;
  reasonEn: string;
  nextActionRo: string;
  nextActionEn: string;
}

/** Analiza AI zilnică afișată pe „Azi”: risc de pierdere + ce faci azi. */
export function DailyInsights({
  items,
  locale,
}: {
  items: DailyInsightView[];
  locale: "ro" | "en";
}) {
  const t = useTranslations("ai.daily");
  const router = useRouter();
  const [starting, start] = useTransition();
  // Recalcularea rulează în fundal pe server; la final reîncărcăm doar datele paginii.
  const job = useBackgroundJob<{ count: number }>("ai.daily-insights", {
    onDone: () => router.refresh(),
  });
  const pending = starting || job.running;

  return (
    <Card className="mb-6" data-tour="insights">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{t("title")}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const { jobId } = await refreshDailyInsightsAction();
                job.track(jobId);
              })
            }
          >
            {pending ? t("refreshing") : t("refresh")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {job.running && (
          <p className="mb-3 text-xs text-muted-foreground" role="status">
            {t("runningInBackground")}
          </p>
        )}
        {job.status === "done" && (
          <p className="mb-3 text-xs text-primary" role="status">
            {t("updated")}
          </p>
        )}
        {job.status === "failed" && (
          <p className="mb-3 text-xs text-destructive" role="alert">
            {t("failed")}
          </p>
        )}
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/supporters/${item.supporterId}`}
                    className="font-medium hover:text-primary hover:underline"
                    data-tour="risk-link"
                  >
                    {item.displayName}
                  </Link>
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                    {t("risk", { score: item.riskScore })}
                  </span>
                </div>
                <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t("reason")}
                    </dt>
                    <dd>{locale === "ro" ? item.reasonRo : item.reasonEn}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t("nextAction")}
                    </dt>
                    <dd>{locale === "ro" ? item.nextActionRo : item.nextActionEn}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
