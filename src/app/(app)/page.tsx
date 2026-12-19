import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { can } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { getDailyInsights, todayDay } from "@/modules/ai/daily-insights";
import { DailyInsights } from "./daily-insights";

/** Ecranul „Azi”: remindere și acțiunile zilei. Proprietar: partea 2 (issue #2). */
export default async function TodayPage() {
  const user = await requireUser();
  const t = await getTranslations("crm");
  const canUseAi = can(user, "ai.use");
  const insights = canUseAi ? await getDailyInsights(todayDay()) : [];

  return (
    <>
      <PageHeader title={t("today.title")} />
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
          locale={user.locale}
        />
      )}
      <ComingSoon issue={2} />
    </>
  );
}
