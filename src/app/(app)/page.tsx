import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/session";

/** Ecranul „Azi”: remindere și acțiunile zilei. Proprietar: partea 2 (issue #2). */
export default async function TodayPage() {
  await requireUser();
  const t = await getTranslations("crm");
  return (
    <>
      <PageHeader title={t("today.title")} />
      <ComingSoon issue={2} />
    </>
  );
}
