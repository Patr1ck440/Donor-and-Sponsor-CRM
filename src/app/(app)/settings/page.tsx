import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { demoResetEnabled } from "./demo-actions";
import { DemoReset } from "./demo-reset";

export default async function SettingsPage() {
  const user = await requireUser();
  const t = await getTranslations("settings");
  const sections = [
    { href: "/settings/users", label: t("sections.users"), show: user.role === "admin" },
    { href: "/settings/general", label: t("sections.general"), show: can(user, "settings.manage") },
    {
      href: "/settings/audit",
      label: t("sections.audit"),
      show: user.role === "admin",
    },
    { href: "/settings/ai", label: t("sections.ai"), show: can(user, "ai.settings") },
    {
      href: "/settings/integrations",
      label: t("sections.integrations"),
      show: can(user, "settings.manage"),
    },
  ].filter((s) => s.show);

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <Link key={s.href} href={s.href}>
            <Card className="transition-colors hover:bg-accent">
              <CardHeader>
                <CardTitle>{s.label}</CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
      {user.role === "admin" && (await demoResetEnabled()) && (
        <div className="mt-8">
          <DemoReset />
        </div>
      )}
    </>
  );
}
