"use server";
import { revalidatePath } from "next/cache";
import { count } from "drizzle-orm";
import { db } from "@/db";
import { donation } from "@/db/schema";
import { isLocale } from "@/i18n/config";
import type { ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import {
  getBaseCurrency,
  getEnabledCurrencies,
  syncBnrRates,
} from "@/lib/exchange-rates";
import { getDefaultLocale, setSetting, SETTING_KEYS } from "@/lib/settings";
import { requirePermission } from "@/lib/session";

const PATH = "/settings/general";
const CURRENCY_CODE = /^[A-Z]{3}$/;

export async function saveGeneralSettingsAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const admin = await requirePermission("settings.manage");

  const baseCurrency = String(form.get("baseCurrency") ?? "")
    .trim()
    .toUpperCase();
  const defaultLocale = String(form.get("defaultLocale") ?? "").trim();
  if (!CURRENCY_CODE.test(baseCurrency)) return { ok: false, error: "invalidCurrency" };
  if (!isLocale(defaultLocale)) return { ok: false, error: "invalidLocale" };

  const [currentBase, currentEnabled, currentLocale] = await Promise.all([
    getBaseCurrency(),
    getEnabledCurrencies(),
    getDefaultLocale(),
  ]);

  // Schimbarea monedei de bază ar lăsa donațiile vechi cu amount_base în moneda veche.
  // Alegem să blocăm schimbarea după prima donație (vezi și README / descrierea PR-ului).
  if (baseCurrency !== currentBase) {
    const [row] = await db.select({ count: count() }).from(donation);
    if (Number(row?.count ?? 0) > 0) return { ok: false, error: "baseCurrencyLocked" };
  }

  const submitted = form
    .getAll("currencies")
    .map((value) => String(value).trim().toUpperCase())
    .filter((value) => CURRENCY_CODE.test(value));
  // Moneda de bază trebuie să fie mereu disponibilă pentru donații.
  const enabled = Array.from(new Set([...submitted, baseCurrency]));

  if (baseCurrency !== currentBase) {
    await setSetting(SETTING_KEYS.baseCurrency, baseCurrency, admin.id);
  }
  if (JSON.stringify(enabled) !== JSON.stringify(currentEnabled)) {
    await setSetting(SETTING_KEYS.enabledCurrencies, enabled, admin.id);
  }
  if (defaultLocale !== currentLocale) {
    await setSetting(SETTING_KEYS.defaultLocale, defaultLocale, admin.id);
  }

  revalidatePath(PATH);
  return { ok: true };
}

export async function syncBnrRatesAction(): Promise<ActionResult> {
  const admin = await requirePermission("settings.manage");
  try {
    const result = await syncBnrRates();
    await audit({
      userId: admin.id,
      action: "exchange_rate.sync",
      entity: "exchange_rate",
      changes: result,
    });
    revalidatePath(PATH);
    return { ok: true };
  } catch (error) {
    console.error("[bnr] sincronizarea manuală a eșuat:", error);
    return { ok: false, error: "bnrSyncFailed" };
  }
}
