import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Monedă de bază, curs BNR, limbă implicită. Proprietar: partea 1 (issue #1). */
export default async function Page() {
  await requirePermission("settings.manage");
  const t = await getTranslations("settings");
  return (
    <>
      <PageHeader title={t("sections.general")} />
      <ComingSoon issue={1} />
    </>
  );
}
