import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Lista de susținători. Proprietar: partea 2 (issue #2). */
export default async function Page() {
  await requirePermission("supporters.view");
  const t = await getTranslations("crm");
  return (
    <>
      <PageHeader title={t("supporters.title")} />
      <ComingSoon issue={2} />
    </>
  );
}
