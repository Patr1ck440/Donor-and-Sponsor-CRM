import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/currency";
import { requirePermission } from "@/lib/session";
import { getBoardReport, reportTitle, type BoardReportData } from "@/modules/ai/reports";
import { AiChart } from "../ai-chart";

export default async function ReportViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("reports.view");
  const { id } = await params;
  const report = await getBoardReport(id);
  if (!report) notFound();

  const t = await getTranslations("objectives");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const data = report.data as BoardReportData;
  const reportLocale = report.locale === "en" ? "en" : "ro";
  const title = reportTitle(data.kind, report.year, report.period, reportLocale);
  const currency = data.baseCurrency ?? "RON";
  const money = (n: number) => formatMoney(n, currency, locale);
  const monthLabel = (m: number) => t(`reports.months.m${m}` as "reports.months.m1");

  const categorySpec = {
    type: "bar" as const,
    title: t("reports.view.chartAmount", { currency }),
    labels: data.byCategory.map((c) => c.name),
    series: [
      {
        name: t("reports.view.amount"),
        data: data.byCategory.map((c) => c.total),
      },
    ],
    unit: "currency" as const,
  };
  const monthlySpec = {
    type: "line" as const,
    title: t("reports.view.chartMonthly", { currency }),
    labels: data.monthly.map((m) => monthLabel(m.month)),
    series: [
      {
        name: t("reports.view.amount"),
        data: data.monthly.map((m) => m.total),
      },
    ],
    unit: "currency" as const,
  };

  const kpis = [
    { label: t("reports.view.kpiTotal"), value: money(data.totals.total) },
    { label: t("reports.view.kpiDonations"), value: String(data.totals.donations) },
    { label: t("reports.view.kpiSupporters"), value: String(data.totals.supporters) },
    { label: t("reports.view.kpiNew"), value: String(data.donors.newCount) },
    { label: t("reports.view.kpiLost"), value: String(data.donors.lostCount) },
  ];

  return (
    <>
      <PageHeader title={title}>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reports" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("reports.view.back")}
          </Link>
          <a
            href={`/api/reports/${report.id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ size: "sm" })}
          >
            {t("reports.board.pdf")}
          </a>
        </div>
      </PageHeader>
      <p className="mb-6 text-sm text-muted-foreground">
        {report.periodStart} – {report.periodEnd}
      </p>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="pt-5">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{k.label}</div>
              <div className="mt-1 text-xl font-semibold text-primary">{k.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{t("reports.view.summary")}</CardTitle>
            <Badge>
              {data.narrativeSource === "ai"
                ? t("reports.view.narrativeAi")
                : t("reports.view.narrativeTemplate")}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed">{report.narrative}</p>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("reports.view.byCategory")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AiChart spec={categorySpec} baseCurrency={currency} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">{t("reports.view.category")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.amount")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.donations")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.supporters")}</th>
                    <th className="py-2 text-right">{t("reports.view.share")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byCategory.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{c.name}</td>
                      <td className="py-2 pr-3 text-right">{money(c.total)}</td>
                      <td className="py-2 pr-3 text-right">{c.donations}</td>
                      <td className="py-2 pr-3 text-right">{c.supporters}</td>
                      <td className="py-2 text-right">{c.sharePct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.view.monthly", { year: report.year })}</CardTitle>
          </CardHeader>
          <CardContent>
            <AiChart spec={monthlySpec} baseCurrency={currency} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("reports.view.objectives", { year: report.year })}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.objectives.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noObjective", { year: report.year })}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">{t("reports.view.category")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.progress")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.amountProgress")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.supportersProgress")}</th>
                    <th className="py-2 pr-3 text-right">{t("reports.view.forecast")}</th>
                    <th className="py-2 text-right">{t("progress.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.objectives.map((o) => (
                    <tr key={o.categoryId} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{o.name}</td>
                      <td className="py-2 pr-3 text-right">
                        {money(o.raisedAmount)} / {money(o.targetAmount)}
                      </td>
                      <td className="py-2 pr-3 text-right">{o.amountPct.toFixed(1)}%</td>
                      <td className="py-2 pr-3 text-right">
                        {o.supporterCount} / {o.targetSupporters} ({o.supportersPct.toFixed(1)}%)
                      </td>
                      <td className="py-2 pr-3 text-right">{money(o.forecastAmount)}</td>
                      <td className="py-2 text-right">
                        <Badge className={o.reached ? "text-primary" : "text-destructive"}>
                          {o.reached ? t("reports.view.reached") : t("reports.view.notReached")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
