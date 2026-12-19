/**
 * Cursul oficial BNR (XML public, actualizat zilnic în jurul orei 13:00).
 * Jobul zilnic din worker îl salvează în `exchange_rate`.
 */
export const BNR_URL = "https://curs.bnr.ro/nbrfxrates.xml";

export function parseBnrXml(xml: string): { day: string; rates: Record<string, number> } {
  const day = /<Cube date="([\d-]+)"/.exec(xml)?.[1];
  if (!day) throw new Error("XML BNR fără dată");
  const rates: Record<string, number> = {};
  const re = /<Rate currency="([A-Z]{3})"(?: multiplier="(\d+)")?>([\d.]+)<\/Rate>/g;
  for (const m of xml.matchAll(re)) {
    rates[m[1]] = Number(m[3]) / (m[2] ? Number(m[2]) : 1);
  }
  return { day, rates };
}

export async function fetchBnrRates() {
  const res = await fetch(BNR_URL, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`BNR a răspuns ${res.status}`);
  return parseBnrXml(await res.text());
}
