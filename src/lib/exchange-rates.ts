import { and, desc, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRate, setting } from "@/db/schema";
import { fetchBnrRates } from "./bnr";
import { convert, crossRate, DEFAULT_BASE_CURRENCY } from "./currency";

export async function getBaseCurrency(): Promise<string> {
  const row = await db.query.setting.findFirst({ where: eq(setting.key, "currency.base") });
  return typeof row?.value === "string" ? row.value : DEFAULT_BASE_CURRENCY;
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
