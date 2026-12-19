/** Aplică migrările din ./drizzle. Rulat de Docker la pornire și de `npm run db:migrate`. */
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();
  console.log("Migrări aplicate.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
