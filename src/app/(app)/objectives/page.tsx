import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Obiective pe categorie și progres live. Proprietar: partea 3 (issue #3). */
export default async function Page() {
  await requirePermission("objectives.view");
  const t = await getTranslations("objectives");
  return (
    <>
      <PageHeader title={t("title")} />
      <ComingSoon issue={3} />
    </>
  );
}
