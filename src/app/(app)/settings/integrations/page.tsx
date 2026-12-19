import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Gmail și WhatsApp. Proprietar: partea 4 (issue #4). */
export default async function Page() {
  await requirePermission("settings.manage");
  const t = await getTranslations("settings");
  return (
    <>
      <PageHeader title={t("sections.integrations")} />
      <ComingSoon issue={4} />
    </>
  );
}
