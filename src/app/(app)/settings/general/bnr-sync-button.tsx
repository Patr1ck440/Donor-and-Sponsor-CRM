"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ActionResult } from "@/lib/action-result";
import { Button } from "@/components/ui/button";
import { syncBnrRatesAction } from "./actions";

const ERROR_KEYS = {
  bnrSyncFailed: "general.errors.bnrSyncFailed",
  generic: "general.errors.generic",
} as const;

function errorKey(code: string): (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.generic;
}

function formatDay(day: string | null, locale: string) {
  if (!day) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ro-RO", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
}

export function BnrSyncButton({ lastRateDay }: { lastRateDay: string | null }) {
  const t = useTranslations("settings");
  const locale = useLocale();
  const [state, action, pending] = useActionState(syncBnrRatesAction, null as ActionResult | null);
  const formattedDay = formatDay(lastRateDay, locale);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {t("general.lastRate")}:{" "}
        <span className="font-medium">{formattedDay ?? t("general.never")}</span>
      </p>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? t("general.syncing") : t("general.syncBnr")}
        </Button>
        {state?.ok && <p className="text-sm text-muted-foreground">{t("general.bnrSynced")}</p>}
        {state && !state.ok && (
          <p role="alert" className="text-sm text-destructive">
            {t(errorKey(state.error))}
          </p>
        )}
      </form>
    </div>
  );
}
