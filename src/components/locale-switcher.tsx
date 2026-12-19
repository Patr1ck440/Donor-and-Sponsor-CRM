"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocaleAction } from "@/app/actions";
import { LOCALES } from "@/i18n/config";
import { cn } from "@/lib/utils";

export function LocaleSwitcher() {
  const t = useTranslations("common");
  const current = useLocale();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1 text-xs" aria-label={t("language")}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          onClick={() => start(() => setLocaleAction(l))}
          className={cn(
            "rounded px-2 py-1 uppercase",
            l === current ? "bg-primary text-primary-foreground" : "hover:bg-accent",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
