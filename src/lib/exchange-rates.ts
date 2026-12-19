import { and, desc, eq, lte, max } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRate } from "@/db/schema";
import { fetchBnrRates } from "./bnr";
import {
  convert,
  crossRate,
  DEFAULT_BASE_CURRENCY,
  DEFAULT_ENABLED_CURRENCIES,
} from "./currency";
import { getSetting, SETTING_KEYS } from "./settings";

const CURRENCY_CODE = /^[A-Z]{3}$/;

export async function getBaseCurrency(): Promise<string> {
  const value = await getSetting<string>(SETTING_KEYS.baseCurrency, DEFAULT_BASE_CURRENCY);
  return typeof value === "string" && CURRENCY_CODE.test(value) ? value : DEFAULT_BASE_CURRENCY;
}

/** Monedele pe care utilizatorii le pot alege la o donație. Moneda de bază e mereu inclusă. */
export async function getEnabledCurrencies(): Promise<string[]> {
  const raw = await getSetting<unknown>(SETTING_KEYS.enabledCurrencies, DEFAULT_ENABLED_CURRENCIES);
  const base = await getBaseCurrency();
  const source = Array.isArray(raw) ? raw : DEFAULT_ENABLED_CURRENCIES;
  const list = source
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().toUpperCase())
    .filter((v) => CURRENCY_CODE.test(v));
  return Array.from(new Set([...list, base]));
}

/** Ultima zi pentru care avem cursuri în baza de date (null dacă nu există niciun curs). */
export async function getLastRateDay(): Promise<string | null> {
  const [row] = await db.select({ day: max(exchangeRate.day) }).from(exchangeRate);
  return row?.day ?? null;
}

/** Cursul în RON al unei valute la o zi (ultimul curs publicat până la acea zi). */
export async function getRonRate(currency: string, day: string): Promise<number> {
  if (currency === "RON") return 1;
  const [row] = await db
    .select({ rate: exchangeRate.rate })
    .from(exchangeRate)
    .where(and(eq(exchangeRate.currency, currency), lte(exchangeRate.day, day)))
    .orderBy(desc(exchangeRate.day))
    .limit(1);
  if (!row) throw new Error(`Nu există curs ${currency} până la ${day}. Rulați sincronizarea BNR.`);
  return Number(row.rate);
}

/**
 * Convertește o sumă în moneda de bază la cursul din ziua donației.
 * Folosiți rezultatul pentru coloanele donation.amount_base / exchange_rate.
 */
export async function toBaseCurrency(amount: number, currency: string, day: string) {
  const base = await getBaseCurrency();
  const rates = {
    [currency]: await getRonRate(currency, day),
    [base]: await getRonRate(base, day),
  };
  const amountBase = convert(amount, currency, base, rates);
  return { amountBase, baseCurrency: base, rate: crossRate(currency, base, rates) };
}

/** Descarcă cursul BNR al zilei și îl salvează. Apelat zilnic de worker. */
export async function syncBnrRates() {
  const { day, rates } = await fetchBnrRates();
  const rows = Object.entries(rates).map(([currency, rate]) => ({
    day,
    currency,
    rate: String(rate),
    source: "BNR",
  }));
  if (rows.length) await db.insert(exchangeRate).values(rows).onConflictDoNothing();
  return { day, count: rows.length };
}
