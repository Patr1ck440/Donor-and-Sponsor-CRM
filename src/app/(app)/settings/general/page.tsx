import { count } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { donation } from "@/db/schema";
import { COMMON_CURRENCIES } from "@/lib/currency";
import {
  getBaseCurrency,
  getEnabledCurrencies,
  getLastRateDay,
} from "@/lib/exchange-rates";
import { getDefaultLocale } from "@/lib/settings";
import { requirePermission } from "@/lib/session";
import { BnrSyncButton } from "./bnr-sync-button";
import { GeneralSettingsForm } from "./general-settings-form";

/** Monedă de bază, curs BNR, limbă implicită. Proprietar: partea 1 (issue #1). */
export default async function Page() {
  await requirePermission("settings.manage");
  const t = await getTranslations("settings");

  const [baseCurrency, enabledCurrencies, defaultLocale, lastRateDay, donationCount] =
    await Promise.all([
      getBaseCurrency(),
      getEnabledCurrencies(),
      getDefaultLocale(),
      getLastRateDay(),
      db.select({ count: count() }).from(donation),
    ]);

  const currencies = Array.from(
    new Set<string>([...COMMON_CURRENCIES, baseCurrency, ...enabledCurrencies]),
  );
  const hasDonations = Number(donationCount[0]?.count ?? 0) > 0;

  return (
    <>
      <PageHeader title={t("general.title")} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("general.currencyAndLocale")}</CardTitle>
        </CardHeader>
        <CardContent>
          <GeneralSettingsForm
            baseCurrency={baseCurrency}
            enabledCurrencies={enabledCurrencies}
            defaultLocale={defaultLocale}
            currencies={currencies}
            hasDonations={hasDonations}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("general.bnrTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BnrSyncButton lastRateDay={lastRateDay} />
        </CardContent>
      </Card>
    </>
  );
}
