/**
 * Pregătire AI înainte de prezentare: încarcă modelul în memorie (primul răspuns al lui
 * Ollama e lent) și pre-calculează răspunsurile la cele 4 întrebări sugerate din Rapoarte,
 * ca la demo să apară instant. Răspunsurile rămân valabile cât timp nu se schimbă datele.
 *
 *   npm run demo:warmup          (întrebările în română)
 *   npm run demo:warmup -- --all (română + engleză)
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { askAi } from "../src/lib/ai";
import { answerQuestion } from "../src/modules/ai/reports";
import { generateDailyInsights } from "../src/modules/ai/daily-insights";

type Locale = "ro" | "en";

function examples(locale: Locale): string[] {
  const file = join(process.cwd(), "messages", locale, "objectives.json");
  const ask = JSON.parse(readFileSync(file, "utf8")).reports.ask;
  return [ask.example1, ask.example2, ask.example3, ask.example4];
}

async function timed<T>(label: string, fn: () => Promise<T>) {
  const start = Date.now();
  try {
    const value = await fn();
    console.log(`✓ ${label} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
    return value;
  } catch (err) {
    console.log(`✗ ${label}: ${err instanceof Error ? err.message : err}`);
    return null;
  }
}

async function main() {
  const locales: Locale[] = process.argv.includes("--all") ? ["ro", "en"] : ["ro"];

  const ping = await timed("Model AI încărcat", () =>
    askAi({ purpose: "demo.warmup", prompt: "Răspunde doar cu: OK" }),
  );
  if (ping === null) {
    console.log(
      "AI-ul nu răspunde. Verifică Ollama (docker compose up -d ollama) și modelul din Setări.\n" +
        "Aplicația merge și așa: rapoartele folosesc varianta fără AI.",
    );
  }

  for (const locale of locales) {
    for (const question of examples(locale)) {
      const r = await timed(`[${locale}] ${question}`, () =>
        answerQuestion({ question, locale, fresh: true }),
      );
      if (r && !r.usedAi) console.log("   (răspuns fără AI, nu e salvat în cache)");
    }
  }

  await timed("Analize zilnice (risc de pierdere, pe cine sun azi)", () => generateDailyInsights());
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
