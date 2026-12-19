/**
 * Date inițiale: primul administrator, categorii, monedă de bază, curs BNR.
 * Rulare: `npm run db:seed` (se poate rula de mai multe ori).
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { category, setting, user } from "@/db/schema";
import { DEFAULT_ENABLED_CURRENCIES } from "@/lib/currency";
import { syncBnrRates } from "@/lib/exchange-rates";
import { SETTING_KEYS } from "@/lib/settings";
import { createUserWithPassword } from "@/lib/users";

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@hospice.local").toLowerCase();
  const existing = await db.query.user.findFirst({ where: eq(user.email, email) });
  if (!existing) {
    await createUserWithPassword({
      name: process.env.SEED_ADMIN_NAME ?? "Administrator",
      email,
      password: process.env.SEED_ADMIN_PASSWORD ?? "schimba-ma-acum",
      role: "admin",
    });
    console.log(`Administrator creat: ${email}`);
  }

  await db
    .insert(category)
    .values([
      { key: "individual_donors", nameRo: "Donatori persoane fizice", nameEn: "Individual donors" },
      { key: "corporate_sponsors", nameRo: "Sponsori companii", nameEn: "Corporate sponsors" },
      { key: "foundations", nameRo: "Fundații și granturi", nameEn: "Foundations and grants" },
      { key: "partners", nameRo: "Parteneri", nameEn: "Partners" },
    ])
    .onConflictDoNothing();

  await db
    .insert(setting)
    .values([
      { key: SETTING_KEYS.baseCurrency, value: "RON" },
      { key: SETTING_KEYS.enabledCurrencies, value: [...DEFAULT_ENABLED_CURRENCIES] },
      { key: SETTING_KEYS.defaultLocale, value: "ro" },
    ])
    .onConflictDoNothing();

  try {
    const r = await syncBnrRates();
    console.log(`Curs BNR ${r.day}: ${r.count} valute`);
  } catch (e) {
    console.warn("Nu am putut descărca cursul BNR (fără internet?):", (e as Error).message);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
