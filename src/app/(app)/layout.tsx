import { HeartHandshake } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AppSidebar, type NavKey } from "@/components/app-sidebar";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { PageTransition, ScrollReveal } from "@/components/motion";
import { ThemeToggle } from "@/components/theme-toggle";
import { GuidedTour } from "@/components/guided-tour";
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

  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen">
      <ScrollReveal />
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-6 border-r bg-sidebar p-4">
        <div className="flex items-center gap-3 px-2 pt-1">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[oklch(0.62_0.1_160)] text-primary-foreground shadow-sm">
            <HeartHandshake className="size-5" aria-hidden />
          </span>
          <div className="leading-tight">
            <div className="font-display text-lg font-semibold">{t("appName")}</div>
            <div className="text-xs text-muted-foreground">{t("tagline")}</div>
          </div>
        </div>
        <AppSidebar items={nav} />
        <div className="mt-auto flex flex-col gap-3 px-2">
          <GuidedTour />
          <div className="flex items-center justify-between" data-tour="prefs">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-3 rounded-xl border bg-card p-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warm/30 text-xs font-semibold text-warm-foreground">
              {initials}
            </span>
            <div className="min-w-0 text-xs">
              <div className="truncate font-medium">{user.name}</div>
              <div className="truncate text-muted-foreground">{user.email}</div>
            </div>
          </div>
          <form action={logoutAction}>
            <Button variant="outline" size="sm" type="submit" className="w-full">
              {t("actions.logout")}
            </Button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-6 py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <PageTransition>{children}</PageTransition>
        </div>
      </main>
    </div>
  );
}
