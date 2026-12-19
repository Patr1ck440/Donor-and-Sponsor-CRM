"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CalendarCheck,
  Settings,
  Target,
  User,
  Users,
  Workflow,
  BarChart3,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type NavKey =
  | "today"
  | "supporters"
  | "objectives"
  | "flows"
  | "reports"
  | "settings"
  | "account";

const ITEMS: Record<NavKey, { href: string; icon: LucideIcon }> = {
  today: { href: "/", icon: CalendarCheck },
  supporters: { href: "/supporters", icon: Users },
  objectives: { href: "/objectives", icon: Target },
  flows: { href: "/flows", icon: Workflow },
  reports: { href: "/reports", icon: BarChart3 },
  settings: { href: "/settings", icon: Settings },
  account: { href: "/account", icon: User },
};

/** Meniul lateral. Elementele vizibile sunt decise pe server, după drepturile utilizatorului. */
export function AppSidebar({ items }: { items: NavKey[] }) {
  const t = useTranslations("common.nav");
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((key) => {
        const { href, icon: Icon } = ITEMS[key];
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={key}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
              active
                ? "bg-accent font-medium text-accent-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
