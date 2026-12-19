"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { generateBoardReportAction, type BoardReportState } from "./actions";

export function ReportBuilder({ years }: { years: number[] }) {
  const t = useTranslations("objectives.reports.board");
  const monthsT = useTranslations("objectives.reports.months");
  const quartersT = useTranslations("objectives.reports.quarters");
  const now = new Date();
  const [kind, setKind] = useState<"monthly" | "quarterly">("monthly");
  const [year, setYear] = useState(now.getFullYear());
  const [period, setPeriod] = useState(now.getMonth() + 1);
  const [state, formAction, pending] = useActionState<BoardReportState, FormData>(
    generateBoardReportAction,
    {},
  );

  const switchKind = (next: "monthly" | "quarterly") => {
    setKind(next);
    setPeriod(next === "monthly" ? now.getMonth() + 1 : Math.floor(now.getMonth() / 3) + 1);
  };

  const yearOptions = [...new Set([...years, now.getFullYear(), now.getFullYear() + 1])].sort(
    (a, b) => a - b,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-kind">{t("kind")}</Label>
            <select
              id="report-kind"
              name="kind"
              value={kind}
              onChange={(e) => switchKind(e.target.value as "monthly" | "quarterly")}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="monthly">{t("monthly")}</option>
              <option value="quarterly">{t("quarterly")}</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-year">{t("year")}</Label>
            <Input
              id="report-year"
              name="year"
              type="number"
              min={2000}
              max={2100}
              list="report-years"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              required
            />
            <datalist id="report-years">
              {yearOptions.map((y) => (
                <option key={y} value={y} />
              ))}
            </datalist>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="report-period">{kind === "monthly" ? t("month") : t("quarter")}</Label>
            <select
              id="report-period"
              name="period"
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              {kind === "monthly"
                ? Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {monthsT(`m${m}` as "m1")}
                    </option>
                  ))
                : [1, 2, 3, 4].map((q) => (
                    <option key={q} value={q}>
                      {quartersT(`q${q}` as "q1")}
                    </option>
                  ))}
            </select>
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? t("generating") : t("generate")}
          </Button>
          {state.error && (
            <p className="text-sm text-destructive sm:col-span-2 lg:col-span-4" role="alert">
              {state.error === "invalid" ? t("error") : t("error")}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
