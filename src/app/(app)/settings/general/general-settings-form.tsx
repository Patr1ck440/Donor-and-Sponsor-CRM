"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import type { ActionResult } from "@/lib/action-result";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { saveGeneralSettingsAction } from "./actions";

const ERROR_KEYS = {
  baseCurrencyLocked: "general.errors.baseCurrencyLocked",
  invalidCurrency: "general.errors.invalidCurrency",
  invalidLocale: "general.errors.invalidLocale",
  generic: "general.errors.generic",
} as const;

function errorKey(code: string): (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.generic;
}

export function GeneralSettingsForm({
  baseCurrency,
  enabledCurrencies,
  defaultLocale,
  currencies,
  hasDonations,
}: {
  baseCurrency: string;
  enabledCurrencies: string[];
  defaultLocale: string;
  currencies: string[];
  hasDonations: boolean;
}) {
  const t = useTranslations("settings");
  const [state, action, pending] = useActionState(saveGeneralSettingsAction, null as ActionResult | null);

  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="baseCurrency">{t("general.baseCurrency")}</Label>
        <select
          id="baseCurrency"
          name="baseCurrency"
          defaultValue={baseCurrency}
          disabled={hasDonations}
          className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60"
        >
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency}
            </option>
          ))}
        </select>
        {hasDonations && <input type="hidden" name="baseCurrency" value={baseCurrency} />}
        <p className="text-xs text-muted-foreground">
          {hasDonations ? t("general.errors.baseCurrencyLocked") : t("general.baseCurrencyHint")}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium leading-none">{t("general.enabledCurrencies")}</legend>
        <p className="text-xs text-muted-foreground">{t("general.enabledCurrenciesHint")}</p>
        <div className="mt-1 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {currencies.map((currency) => {
            const isBase = currency === baseCurrency;
            return (
              <label key={currency} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="currencies"
                  value={currency}
                  defaultChecked={isBase || enabledCurrencies.includes(currency)}
                  className="size-4 accent-[var(--primary)]"
                />
                {currency}
                {isBase && (
                  <span className="text-xs text-muted-foreground">({t("general.baseCurrency")})</span>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="defaultLocale">{t("general.defaultLocale")}</Label>
        <select
          id="defaultLocale"
          name="defaultLocale"
          defaultValue={defaultLocale}
          className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="ro">{t("general.localeRo")}</option>
          <option value="en">{t("general.localeEn")}</option>
        </select>
        <p className="text-xs text-muted-foreground">{t("general.defaultLocaleHint")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t("general.save")}
        </Button>
        {state?.ok && <p className="text-sm text-muted-foreground">{t("general.saved")}</p>}
        {state && !state.ok && (
          <p role="alert" className="text-sm text-destructive">
            {t(errorKey(state.error))}
          </p>
        )}
      </div>
    </form>
  );
}
