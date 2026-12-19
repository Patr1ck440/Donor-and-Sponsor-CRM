import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/currency";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { requirePermission } from "@/lib/session";
import { computeObjectiveProgress } from "@/modules/objectives/calc";
import {
  getCategoryById,
  getCategoryContributors,
  getCategoryLapsed,
  getCategoryMonthly,
  getObjectiveFor,
} from "@/modules/objectives/queries";
import { getRaisedForCategoryYear } from "@/modules/objectives/recompute";
import { MonthlyDonationsChart } from "../charts";

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ categoryId: string }>;
  searchParams: Promise<{ year?: string }>;
}) {
  await requirePermission("objectives.view");
  const { categoryId } = await params;
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  const parsedYear = Number(sp.year);
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
      ? parsedYear
      : currentYear;

  const category = await getCategoryById(categoryId);
  if (!category) notFound();

  const t = await getTranslations("objectives");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const [objective, raised, contributors, lapsed, monthly, baseCurrency] = await Promise.all([
    getObjectiveFor(categoryId, year),
    getRaisedForCategoryYear(categoryId, year),
    getCategoryContributors(categoryId, year),
    getCategoryLapsed(categoryId, year),
    getCategoryMonthly(categoryId, year),
    getBaseCurrency(),
  ]);

  const progress = objective
    ? computeObjectiveProgress({
        year,
        targetAmount: Number(objective.targetAmount),
        targetSupporters: objective.targetSupporters,
        raisedAmount: raised.raisedAmount,
        supporterCount: raised.supporterCount,
      })
    : null;
  const name = locale === "ro" ? category.nameRo : category.nameEn;
  const money = (n: number) => formatMoney(n, baseCurrency, locale);

  return (
    <>
      <PageHeader title={`${t("detail.title")} · ${name} (${year})`}>
        <Link href={`/objectives?year=${year}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("detail.back")}
        </Link>
      </PageHeader>

      {objective && progress ? (
        <Card className="mb-6">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>{t("progress.overall")}</CardTitle>
              <Badge>
                {progress.reached
                  ? t("progress.reached")
                  : progress.halfReached
                    ? t("progress.half")
                    : t("progress.inProgress")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>{t("progress.amount")}</span>
                <span>
                  {t("progress.raised", {
                    amount: money(raised.raisedAmount),
                    target: money(Number(objective.targetAmount)),
                  })}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="bar-grow h-full rounded-full bg-gradient-to-r from-primary to-[oklch(0.65_0.1_165)]" style={{ width: `${progress.amountPct}%` }} />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>{t("progress.supporters")}</span>
                <span>
                  {t("progress.supportersCount", {
                    count: raised.supporterCount,
                    target: objective.targetSupporters,
                  })}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="bar-grow h-full rounded-full bg-warm" style={{ width: `${progress.supportersPct}%` }} />
              </div>
            </div>
            <div className="grid gap-1 text-sm sm:grid-cols-2">
              <span>{t("progress.remaining", { amount: money(progress.remainingAmount) })}</span>
              <span>{t("progress.monthsLeft", { count: progress.monthsLeft })}</span>
              <span>{t("progress.requiredPerMonth", { amount: money(progress.requiredAmountPerMonth) })}</span>
              <span>{t("progress.currentPerMonth", { amount: money(progress.currentAmountPerMonth) })}</span>
              <span>{t("progress.forecast", { amount: money(progress.forecastAmount) })}</span>
              <span>
                {t("progress.forecastSupporters", {
                  count: progress.forecastSupporters.toLocaleString(locale === "ro" ? "ro-RO" : "en-GB"),
                })}
              </span>
            </div>
            {!progress.isPastYear && !progress.isFutureYear && (
              <Badge className={progress.reachesTarget ? "text-primary" : "text-destructive"}>
                {progress.reachesTarget ? t("progress.willReach") : t("progress.willNotReach")}
              </Badge>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6">
          <CardContent className="pt-5 text-sm text-muted-foreground">
            {t("noObjective", { year })}
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("chart.monthlyTitle", { category: name, year })}</CardTitle>
        </CardHeader>
        <CardContent>
          <MonthlyDonationsChart data={monthly} currency={baseCurrency} />
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("detail.contributors", { year })}</CardTitle>
          </CardHeader>
          <CardContent>
            {contributors.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("detail.noContributors", { year })}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">{t("detail.donor")}</th>
                      <th className="py-2 pr-3">{t("detail.type")}</th>
                      <th className="py-2 pr-3 text-right">{t("detail.total")}</th>
                      <th className="py-2 pr-3 text-right">{t("detail.donations")}</th>
                      <th className="py-2 text-right">{t("detail.lastDonation")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contributors.map((c) => (
                      <tr key={c.supporterId} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">{c.displayName}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {t(`types.${c.type as "individual"}`)}
                        </td>
                        <td className="py-2 pr-3 text-right">{money(Number(c.total))}</td>
                        <td className="py-2 pr-3 text-right">{c.donations}</td>
                        <td className="py-2 text-right">{c.lastDonation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("detail.lapsed", { prevYear: year - 1, year })}</CardTitle>
          </CardHeader>
          <CardContent>
            {lapsed.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("detail.noLapsed")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">{t("detail.donor")}</th>
                      <th className="py-2 pr-3">{t("detail.type")}</th>
                      <th className="py-2 pr-3 text-right">{t("detail.previousTotal", { prevYear: year - 1 })}</th>
                      <th className="py-2 text-right">{t("detail.lastDonation")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lapsed.map((c) => (
                      <tr key={c.supporterId} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">{c.displayName}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {t(`types.${c.type as "individual"}`)}
                        </td>
                        <td className="py-2 pr-3 text-right">{money(Number(c.previousTotal))}</td>
                        <td className="py-2 text-right">{c.lastDonation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
