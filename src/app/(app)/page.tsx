import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import {
  completeReminderAction,
  snoozeReminderAction,
} from "@/modules/crm/actions-reminders";
import { addDaysIso, todayIso } from "@/modules/crm/dates";
import { formatCrmDate } from "@/modules/crm/format";
import { listTodayReminders } from "@/modules/crm/queries";
import { getDailyInsights, todayDay } from "@/modules/ai/daily-insights";
import { DailyInsights } from "./daily-insights";

export default async function TodayPage() {
  const me = await requireUser();
  const t = await getTranslations("crm");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const today = todayIso();
  const reminders = await listTodayReminders(today);
  const canEdit = can(me, "supporters.edit");
  const canUseAi = can(me, "ai.use");
  const insights = canUseAi ? await getDailyInsights(todayDay()) : [];

  return (
    <>
      <PageHeader title={t("today.title")}>
        {can(me, "supporters.view") && (
          <Link
            href="/supporters"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            {t("supporters.title")}
          </Link>
        )}
      </PageHeader>
      <p className="-mt-4 mb-6 text-sm text-muted-foreground">{t("today.subtitle")}</p>

      {canUseAi && (
        <DailyInsights
          items={insights.map((i) => ({
            id: i.id,
            supporterId: i.supporterId,
            displayName: i.displayName,
            riskScore: i.riskScore,
            reasonRo: i.reasonRo,
            reasonEn: i.reasonEn,
            nextActionRo: i.nextActionRo,
            nextActionEn: i.nextActionEn,
          }))}
          locale={me.locale}
        />
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("today.dueCount", { count: reminders.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reminders.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("today.empty")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {reminders.map((r) => {
                const reasonKey = r.reason.startsWith("rules.")
                  ? (`today.${r.reason}` as
                      | "today.rules.thank_you_48h"
                      | "today.rules.no_contact_90d")
                  : null;
                const overdue = r.dueDate < today;
                return (
                  <div
                    key={r.id}
                    className="flex flex-col gap-2 rounded-lg border p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/supporters/${r.supporterId}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {r.supporterName}
                      </Link>
                      {r.rule && (
                        <Badge className="font-normal">{t("today.auto")}</Badge>
                      )}
                      {!r.rule && (
                        <Badge className="font-normal">{t("today.manual")}</Badge>
                      )}
                      {r.status === "snoozed" && (
                        <Badge className="font-normal">
                          {t(`reminderStatus.${r.status}`)}
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm">
                      {r.reason.startsWith("rules.") && reasonKey
                        ? t(reasonKey)
                        : r.reason}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className={overdue ? "font-medium text-destructive" : ""}>
                        {overdue
                          ? t("today.overdue", { date: formatCrmDate(r.dueDate, locale) })
                          : t("today.dueToday")}
                      </span>
                      <span>
                        {r.assigneeName
                          ? t("today.assignee", { name: r.assigneeName })
                          : t("today.unassigned")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canEdit && (
                        <>
                          <form action={completeReminderAction}>
                            <input type="hidden" name="reminderId" value={r.id} />
                            <Button type="submit" size="sm">
                              {t("today.markDone")}
                            </Button>
                          </form>
                          {[1, 3, 7].map((days) => (
                            <form key={days} action={snoozeReminderAction}>
                              <input type="hidden" name="reminderId" value={r.id} />
                              <input
                                type="hidden"
                                name="dueDate"
                                value={addDaysIso(today, days)}
                              />
                              <Button type="submit" size="sm" variant="outline">
                                {days === 1
                                  ? t("today.snooze1")
                                  : days === 3
                                    ? t("today.snooze3")
                                    : t("today.snooze7")}
                              </Button>
                            </form>
                          ))}
                        </>
                      )}
                      <Link
                        href={`/supporters/${r.supporterId}`}
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "sm" }),
                        )}
                      >
                        {t("today.openSupporter")}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
