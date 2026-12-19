import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/session";

/** Setări AI (Ollama / cheie API). Proprietar: partea 3 (issue #3). */
export default async function Page() {
  await requirePermission("ai.settings");
  const t = await getTranslations("ai");
  return (
    <>
      <PageHeader title={t("settings.title")} />
      <ComingSoon issue={3} />
    </>
  );
}
