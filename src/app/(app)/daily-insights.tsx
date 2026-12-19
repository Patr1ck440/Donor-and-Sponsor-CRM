"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { refreshDailyInsightsAction, type RefreshInsightsState } from "./daily-actions";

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
  const [state, formAction, pending] = useActionState<RefreshInsightsState, FormData>(
    refreshDailyInsightsAction,
    {},
  );

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{t("title")}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          <form action={formAction}>
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              {pending ? t("refreshing") : t("refresh")}
            </Button>
          </form>
        </div>
      </CardHeader>
      <CardContent>
        {state.ok && (
          <p className="mb-3 text-xs text-primary" role="status">
            {t("updated")}
          </p>
        )}
        {state.error && (
          <p className="mb-3 text-xs text-destructive" role="alert">
            {state.error}
          </p>
        )}
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.displayName}</span>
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
