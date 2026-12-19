import { getTranslations } from "next-intl/server";
import { AppSidebar, type NavKey } from "@/components/app-sidebar";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { logoutAction } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const t = await getTranslations("common");

  const nav: NavKey[] = ["today"];
  if (can(user, "supporters.view")) nav.push("supporters");
  if (can(user, "objectives.view")) nav.push("objectives");
  if (can(user, "flows.view")) nav.push("flows");
  if (can(user, "reports.view")) nav.push("reports");
  if (user.role === "admin" || can(user, "settings.manage") || can(user, "ai.settings"))
    nav.push("settings");
  nav.push("account");

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col gap-6 border-r bg-muted/40 p-4">
        <div className="px-3 text-lg font-semibold">{t("appName")}</div>
        <AppSidebar items={nav} />
        <div className="mt-auto flex flex-col gap-3 px-3">
          <LocaleSwitcher />
          <div className="text-xs text-muted-foreground">
            {user.name}
            <br />
            {user.email}
          </div>
          <form action={logoutAction}>
            <Button variant="outline" size="sm" type="submit" className="w-full">
              {t("actions.logout")}
            </Button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
