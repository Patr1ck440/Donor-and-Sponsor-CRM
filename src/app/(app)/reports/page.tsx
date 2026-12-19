import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { listBoardReports, reportTitle } from "@/modules/ai/reports";
import { listPendingTagSuggestions } from "@/modules/ai/tagging";
import { getAvailableYears } from "@/modules/objectives/queries";
import { AskAi } from "./ask-ai";
import { ReportBuilder } from "./report-builder";
import { TagSuggestions } from "./tag-suggestions";

/** Rapoarte și întrebări în limbaj natural. Proprietar: partea 3 (issue #3). */
export default async function Page() {
  const user = await requirePermission("reports.view");
  const t = await getTranslations("objectives");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const canUseAi = can(user, "ai.use");

  const [years, reports, suggestions] = await Promise.all([
    getAvailableYears(),
    listBoardReports(20),
    canUseAi ? listPendingTagSuggestions(60) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader title={t("reports.title")} />
      <p className="mb-6 text-sm text-muted-foreground">{t("reports.subtitle")}</p>

      <div className="flex flex-col gap-6">
        <AskAi canUseAi={canUseAi} />
        <ReportBuilder years={years} />

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.board.saved")}</CardTitle>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("reports.board.empty")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {reports.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium">
                        {reportTitle(
                          r.kind as "monthly" | "quarterly",
                          r.year,
                          r.period,
                          locale,
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("reports.board.generated", {
                          date: new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-GB", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Europe/Bucharest",
                          }).format(r.createdAt),
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/reports/${r.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        {t("reports.board.open")}
                      </Link>
                      <a
                        href={`/api/reports/${r.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                      >
                        {t("reports.board.pdf")}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {canUseAi && (
          <TagSuggestions
            items={suggestions.map((s) => ({
              id: s.id,
              supporterName: s.supporterName,
              kind: s.kind,
              value: s.value,
            }))}
          />
        )}
      </div>
    </>
  );
}
