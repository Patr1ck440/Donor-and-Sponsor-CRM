/**
 * Test de calitate în română pentru AI (3 exemple).
 *
 * Compară modelele locale disponibile în Ollama cu furnizorii API configurați prin .env
 * (ANTHROPIC_API_KEY / OPENAI_API_KEY), dacă există. Rulează:
 *
 *   npm run ai:quality
 *
 * Opțional: AI_QUALITY_MODELS="llama3.1:8b,qwen2.5:7b,llama3.2:3b" (implicit sunt luate
 * toate modelele locale găsite în Ollama). Scopul e evaluarea, nu blocarea CI-ului:
 * dacă niciun model nu e disponibil, scriptul se termină cu succes și explică ce lipsește.
 */
import "dotenv/config";
import { generateText, type LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOllama } from "ollama-ai-provider-v2";
import { checkFacts, checkNoNewFacts } from "../src/lib/ai/guard";
import { parseJsonLoose } from "../src/modules/ai/parse";

interface QualityExample {
  id: string;
  name: string;
  system: string;
  prompt: string;
  /** Verifică răspunsul; întoarce motivul eșecului sau null dacă e bun. */
  validate: (text: string) => string | null;
  /** Sursa faptelor pentru verificarea numerelor / numelor (opțional). */
  source?: string;
  /** Dacă e true, răspunsul trebuie să fie JSON valid. */
  json?: boolean;
}

const SRC_DONOR =
  "Dragă Maria Popescu, donația ta de 500 RON din 12.03.2025 sprijină 3 copii din programul Copiii Acasă.";
const SRC_NOTE_LONG =
  "Am discutat telefonic cu Maria Popescu despre programul de îngrijire paliativă. A spus că vrea să continue donația lunară de 300 RON și în 2027. A întrebat dacă poate vizita centrul în ianuarie și dacă are nevoie de voluntari la evenimentul din martie.";
const SRC_BOARD =
  "În perioada 2026-01-01 – 2026-03-31 (2026) au fost înregistrate 14 donații, în valoare totală de 52.000,00 RON, de la 9 susținători. Pe categorii: Sponsori companii (40.000,00 RON, 4 donații), Donatori persoane fizice (7.000,00 RON, 7 donații), Parteneri (5.000,00 RON, 3 donații).";

function keepFacts(source: string, requireAll = true) {
  return (text: string): string | null => {
    const trimmed = text.trim();
    if (trimmed.length < 5) return "răspuns gol";
    const r = requireAll ? checkFacts(source, trimmed) : checkNoNewFacts(source, trimmed);
    return r.ok ? null : `fapte modificate (${r.reason})`;
  };
}

function requireJson(shape: (value: unknown) => string | null) {
  return (text: string): string | null => {
    const parsed = parseJsonLoose<unknown>(text);
    if (parsed === null) return "JSON invalid";
    return shape(parsed);
  };
}

function hasRomanian(text: string) {
  return /[ăâîșțĂÂÎȘȚ]/.test(text);
}

const EXAMPLES: QualityExample[] = [
  {
    id: "01",
    name: "Mesaj de mulțumire personalizat (păstrează sumele, data, numele)",
    system:
      "Ești redactor pentru un hospice. Rescrie mesajul cald și scurt, în română. Păstrează EXACT toate sumele, datele și numele din mesajul original; nu adăuga cifre sau nume noi. Răspunde doar cu mesajul rescris.",
    prompt: `Mesaj:\n${SRC_DONOR}`,
    source: SRC_DONOR,
    validate: keepFacts(SRC_DONOR),
  },
  {
    id: "02",
    name: "Rezumat + pas următor din notiță lungă (JSON)",
    system:
      "Ești asistent pentru un hospice. Rezumă notița în maximum 2 propoziții și propune un singur pas următor concret. Păstrează exact sumele, datele și numele; nu inventa cifre sau nume. Răspunde DOAR cu JSON valid: {\"summary\":\"...\",\"nextStep\":\"...\"}.",
    prompt: SRC_NOTE_LONG,
    source: SRC_NOTE_LONG,
    json: true,
    validate: requireJson((v) => {
      const o = v as { summary?: unknown; nextStep?: unknown };
      if (typeof o?.summary !== "string" || typeof o?.nextStep !== "string") return "lipsesc cheile summary/nextStep";
      if (o.summary.length > 600 || o.nextStep.length > 300) return "prea lung";
      const r = checkNoNewFacts(SRC_NOTE_LONG, o.summary + "\n" + o.nextStep);
      return r.ok ? null : `fapte inventate (${r.reason})`;
    }),
  },
  {
    id: "03",
    name: "Paragraf pentru board din date (fără cifre noi)",
    system:
      "Ești analistul unui hospice. Scrie un singur paragraf clar pentru consiliul de administrație, în română, pe baza datelor primite. Nu inventa cifre, date sau nume; folosește doar cifrele din textul primit.",
    prompt: SRC_BOARD,
    source: SRC_BOARD,
    validate: (text) => keepFacts(SRC_BOARD, false)(text),
  },
];

interface ModelTarget {
  label: string;
  model: LanguageModel;
}

async function localOllamaModels(): Promise<string[]> {
  const base = (process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/api").replace(/\/$/, "");
  const fromEnv = (process.env.AI_QUALITY_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  if (fromEnv.length > 0) return fromEnv;
  try {
    const res = await fetch(`${base}/tags`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: { name?: string }[] };
    return (data.models ?? []).map((m) => m.name).filter((n): n is string => Boolean(n));
  } catch {
    return [];
  }
}

async function collectTargets(): Promise<ModelTarget[]> {
  const targets: ModelTarget[] = [];
  const base = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/api";
  const ollama = createOllama({ baseURL: base });
  for (const name of await localOllamaModels()) {
    targets.push({ label: `ollama/${name}`, model: ollama(name) });
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
    targets.push({ label: `anthropic/${model}`, model: createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(model) });
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    const model = process.env.OPENAI_MODEL ?? "gpt-5-mini";
    targets.push({ label: `openai/${model}`, model: createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(model) });
  }
  return targets;
}

interface ExampleResult {
  id: string;
  name: string;
  ok: boolean;
  failure: string | null;
  ms: number;
  response: string;
}

async function runExample(target: ModelTarget, ex: QualityExample): Promise<ExampleResult> {
  const started = Date.now();
  try {
    const result = await generateText({
      model: target.model,
      system: ex.system,
      prompt: ex.prompt,
      abortSignal: AbortSignal.timeout(120_000),
    });
    const text = result.text ?? "";
    const failure = ex.validate(text);
    return { id: ex.id, name: ex.name, ok: failure === null, failure, ms: Date.now() - started, response: text };
  } catch (err) {
    return {
      id: ex.id,
      name: ex.name,
      ok: false,
      failure: `eroare model: ${err instanceof Error ? err.message : String(err)}`,
      ms: Date.now() - started,
      response: "",
    };
  }
}

async function main() {
  const targets = await collectTargets();
  if (targets.length === 0) {
    console.log("Niciun model AI disponibil pentru testul de calitate.");
    console.log("Local: pornește Ollama și descarcă un model (ex. „ollama pull llama3.1:8b”).");
    console.log("API: setează ANTHROPIC_API_KEY sau OPENAI_API_KEY în .env.");
    process.exit(0);
  }

  const jsonCount = EXAMPLES.filter((e) => e.json).length;
  console.log(`Test de calitate în română: ${EXAMPLES.length} exemple × ${targets.length} modele\n`);
  const summary: { label: string; passed: number; jsonOk: number; diacritics: number; avgMs: number }[] = [];

  for (const target of targets) {
    console.log(`## ${target.label}`);
    let passed = 0;
    let jsonOk = 0;
    let diacritics = 0;
    let totalMs = 0;
    for (const ex of EXAMPLES) {
      const r = await runExample(target, ex);
      totalMs += r.ms;
      if (r.ok) passed += 1;
      if (ex.json && r.ok) jsonOk += 1;
      if (hasRomanian(r.response)) diacritics += 1;
      console.log(
        `${r.ok ? "PASS" : "FAIL"}  ${r.id} ${r.name} (${(r.ms / 1000).toFixed(1)}s)${r.failure ? ` — ${r.failure}` : ""}`,
      );
      if (!r.ok) {
        const snippet = r.response.replace(/\s+/g, " ").slice(0, 220);
        if (snippet) console.log(`      răspuns: ${snippet}`);
      }
    }
    const avgMs = Math.round(totalMs / EXAMPLES.length);
    summary.push({ label: target.label, passed, jsonOk, diacritics, avgMs });
    console.log("");
  }

  console.log("## Sumar");
  console.log("| Model | Trecute | JSON valid | Diacritice românești | Timp mediu |");
  console.log("|---|---|---|---|---|");
  for (const s of summary) {
    console.log(
      `| ${s.label} | ${s.passed}/${EXAMPLES.length} | ${s.jsonOk}/${jsonCount} | ${s.diacritics}/${EXAMPLES.length} | ${(s.avgMs / 1000).toFixed(1)}s |`,
    );
  }
  if (targets.every((t) => t.label.startsWith("ollama/"))) {
    console.log(
      "\nNotă: nu există cheie API în .env, deci comparația cu un model prin API nu a putut fi rulată.",
    );
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
