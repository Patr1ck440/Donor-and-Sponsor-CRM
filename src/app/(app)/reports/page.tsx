import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Rapoarte și întrebări în limbaj natural. Proprietar: partea 3 (issue #3). */
export default async function Page() {
  await requirePermission("reports.view");
  const t = await getTranslations("objectives");
  return (
    <>
      <PageHeader title={t("reports.title")} />
      <ComingSoon issue={3} />
    </>
  );
}
