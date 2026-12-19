import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { requirePermission } from "@/lib/session";
import {
  getAvailableYears,
  getObjectivesDashboard,
  hasYearData,
} from "@/modules/objectives/queries";
import { ObjectivesChart, type ObjectiveChartRow } from "./charts";
import { ObjectiveForm } from "./objective-form";

/** Obiective pe categorie și progres live. Proprietar: partea 3 (issue #3). */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const user = await requirePermission("objectives.view");
  const t = await getTranslations("objectives");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  const parsedYear = Number(sp.year);
  // Implicit: anul curent dacă există obiective sau donații; altfel anul următor.
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
      ? parsedYear
      : (await hasYearData(currentYear))
        ? currentYear
        : currentYear + 1;

  const [dashboard, years, baseCurrency] = await Promise.all([
    getObjectivesDashboard(year),
    getAvailableYears(),
    getBaseCurrency(),
  ]);
  const yearOptions = [...new Set([...years, currentYear, currentYear + 1, year])].sort(
    (a, b) => a - b,
  );
  const canEdit = can(user, "objectives.edit");
  const money = (n: number) => formatMoney(n, baseCurrency, locale);

  const chartRows: ObjectiveChartRow[] = dashboard
    .filter((row) => row.objective && row.progress)
    .map((row) => ({
      name: locale === "ro" ? row.category.nameRo : row.category.nameEn,
      amountPct: row.progress!.amountPct,
      supportersPct: row.progress!.supportersPct,
    }));

  return (
    <>
      <PageHeader title={t("title")}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-muted-foreground">{t("yearLabel")}:</span>
          {yearOptions.map((y) => (
            <Link
              key={y}
              href={`/objectives?year=${y}`}
              className={buttonVariants({ variant: y === year ? "default" : "outline", size: "sm" })}
            >
              {y}
            </Link>
          ))}
        </div>
      </PageHeader>
      <p className="mb-6 text-sm text-muted-foreground">{t("subtitle")}</p>

      {chartRows.length > 0 && (
        <Card className="mb-6" data-tour="objectives">
          <CardHeader>
            <CardTitle>{t("chart.progressTitle", { year })}</CardTitle>
          </CardHeader>
          <CardContent>
            <ObjectivesChart data={chartRows} year={year} />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {dashboard.map((row) => {
          const name = locale === "ro" ? row.category.nameRo : row.category.nameEn;
          const obj = row.objective;
          const p = row.progress;
          const statusKey = !p
            ? null
            : p.isPastYear
              ? "pastYear"
              : p.isFutureYear
                ? "futureYear"
                : p.reached
                  ? "reached"
                  : p.halfReached
                    ? "half"
                    : "inProgress";
          return (
            <Card key={row.category.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{name}</CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    {statusKey && <Badge>{t(`progress.${statusKey}`)}</Badge>}
                    <Link
                      href={`/objectives/${row.category.id}?year=${year}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t("progress.details")}
                    </Link>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {obj && p ? (
                  <div className="flex flex-col gap-4">
                    <div>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium">{t("progress.amount")}</span>
                        <span>
                          {t("progress.raised", {
                            amount: money(row.raisedAmount),
                            target: money(Number(obj.targetAmount)),
                          })}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="bar-grow h-full rounded-full bg-gradient-to-r from-primary to-[oklch(0.65_0.1_165)]"
                          style={{ width: `${p.amountPct}%` }}
                        />
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {p.amountPct.toFixed(1)}% · {t("progress.overall")}: {p.overallPct.toFixed(1)}%
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-medium">{t("progress.supporters")}</span>
                        <span>
                          {t("progress.supportersCount", {
                            count: row.supporterCount,
                            target: obj.targetSupporters,
                          })}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="bar-grow h-full rounded-full bg-warm"
                          style={{ width: `${p.supportersPct}%` }}
                        />
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {p.supportersPct.toFixed(1)}%
                      </div>
                    </div>

                    <div className="grid gap-1 text-sm sm:grid-cols-2">
                      <span>{t("progress.remaining", { amount: money(p.remainingAmount) })}</span>
                      <span>{t("progress.monthsLeft", { count: p.monthsLeft })}</span>
                      <span>
                        {t("progress.requiredPerMonth", {
                          amount: money(p.requiredAmountPerMonth),
                        })}
                      </span>
                      <span>
                        {t("progress.currentPerMonth", { amount: money(p.currentAmountPerMonth) })}
                      </span>
                      <span>{t("progress.forecast", { amount: money(p.forecastAmount) })}</span>
                      <span>
                        {t("progress.forecastSupporters", {
                          count: p.forecastSupporters.toLocaleString(locale === "ro" ? "ro-RO" : "en-GB"),
                        })}
                      </span>
                    </div>

                    {!p.isPastYear && !p.isFutureYear && (
                      <Badge className={p.reachesTarget ? "text-primary" : "text-destructive"}>
                        {p.reachesTarget ? t("progress.willReach") : t("progress.willNotReach")}
                      </Badge>
                    )}
                    {obj.notes && <p className="text-sm text-muted-foreground">{obj.notes}</p>}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("noObjective", { year })}</p>
                )}

                {canEdit && (
                  <ObjectiveForm
                    key={`${row.category.id}-${year}-${obj?.targetAmount ?? "none"}-${obj?.targetSupporters ?? 0}`}
                    categoryId={row.category.id}
                    categoryName={name}
                    year={year}
                    currency={baseCurrency}
                    initialTargetAmount={obj ? String(Number(obj.targetAmount)) : ""}
                    initialTargetSupporters={obj?.targetSupporters ?? 0}
                    initialNotes={obj?.notes ?? ""}
                    hasObjective={Boolean(obj)}
                  />
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
