import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Editor și dashboard de fluxuri. Proprietar: partea 4 (issue #4). */
export default async function Page() {
  await requirePermission("flows.view");
  const t = await getTranslations("flows");
  return (
    <>
      <PageHeader title={t("title")} />
      <ComingSoon issue={4} />
    </>
  );
}
