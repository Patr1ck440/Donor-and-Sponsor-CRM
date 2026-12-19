/**
 * Monede și conversii. Cursurile sunt "1 unitate valută = X RON" (ca la BNR).
 * Moneda de bază e configurabilă (setarea "currency.base", implicit RON).
 */
export const COMMON_CURRENCIES = ["RON", "EUR", "USD", "GBP", "CHF", "HUF", "MDL"] as const;
export const DEFAULT_BASE_CURRENCY = "RON";
export const DEFAULT_ENABLED_CURRENCIES = ["RON", "EUR", "USD"] as const;

/** Rates: cod valută → câți RON valorează o unitate. RON = 1. */
export type RonRates = Record<string, number>;

export function convert(amount: number, from: string, to: string, ronRates: RonRates): number {
  if (from === to) return amount;
  const fromRate = from === "RON" ? 1 : ronRates[from];
  const toRate = to === "RON" ? 1 : ronRates[to];
  if (!fromRate || !toRate) throw new Error(`Lipsește cursul pentru ${!fromRate ? from : to}`);
  return round2((amount * fromRate) / toRate);
}

/** Cursul `from` → `to` (câte unități `to` pentru 1 `from`). */
export function crossRate(from: string, to: string, ronRates: RonRates): number {
  if (from === to) return 1;
  const fromRate = from === "RON" ? 1 : ronRates[from];
  const toRate = to === "RON" ? 1 : ronRates[to];
  if (!fromRate || !toRate) throw new Error(`Lipsește cursul pentru ${!fromRate ? from : to}`);
  return fromRate / toRate;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number | string, currency: string, locale: "ro" | "en" = "ro") {
  return new Intl.NumberFormat(locale === "ro" ? "ro-RO" : "en-GB", {
    style: "currency",
    currency,
  }).format(Number(amount));
}
