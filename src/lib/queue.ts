import { PgBoss } from "pg-boss";

const g = globalThis as unknown as { boss?: Promise<PgBoss> };

/** Instanța pg-boss (cozi de joburi în Postgres, fără Redis). */
export function getBoss(): Promise<PgBoss> {
  if (!g.boss) {
    g.boss = (async () => {
      const boss = new PgBoss(process.env.DATABASE_URL!);
      boss.on("error", (err) => console.error("[pg-boss]", err));
      await boss.start();
      return boss;
    })();
  }
  return g.boss;
}
