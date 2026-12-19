/**
 * Regula de aur: AI-ul nu are voie să schimbe sume, date sau nume.
 * Verificăm textul generat față de original și, dacă faptele nu se păstrează,
 * apelantul cade pe textul original.
 */

function normalize(text: string): string {
  return text.normalize("NFC");
}

/** Extrage tokenii numerici (sume, date, procente, numere de telefon etc.). */
export function extractNumbers(text: string): string[] {
  const normalized = normalize(text);
  const matches = normalized.match(/\d+(?:[.,:/-]\d+)*/g) ?? [];
  return matches.map((n) => n.replace(/[.,:/-]+$/g, ""));
}

const STOP_STARTERS = new Set(
  [
    "bună",
    "buna",
    "dragă",
    "draga",
    "salut",
    "mulțumim",
    "multumim",
    "vă",
    "va",
    "stimate",
    "stimată",
    "stimata",
    "dacă",
    "daca",
    "hello",
    "dear",
    "hi",
    "thank",
    "thanks",
    "we",
    "you",
    "your",
    "dragi",
    "iubiti",
    "iubiți",
  ].map((s) => s.toLowerCase()),
);

/**
 * Extrage numele proprii / numele de brand dintr-un text:
 * cuvinte cu literă mare care nu sunt la început de propoziție, cuvinte scrise
 * complet cu majuscule și primul cuvânt urmat de virgulă (vocativ: „Ion, ...”).
 */
export function extractProperNames(text: string): string[] {
  const normalized = normalize(text);
  const names = new Set<string>();
  const wordRe = /[\p{Lu}][\p{L}\p{M}'’-]*/gu;

  for (const sentence of normalized.split(/[.!?\n]+/)) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    let match: RegExpExecArray | null;
    wordRe.lastIndex = 0;
    while ((match = wordRe.exec(trimmed))) {
      const word = match[0];
      const before = trimmed.slice(0, match.index);
      const after = trimmed.slice(match.index + word.length);
      const isSentenceStart = before.trim().length === 0;
      const isVocative = isSentenceStart && /^\s*,/.test(after);
      if (isSentenceStart && !isVocative) continue;
      if (isSentenceStart && STOP_STARTERS.has(word.toLowerCase())) continue;
      names.add(word);
    }
    // Acronime / nume complet majuscule (ex. "SRL", "OMV", "HOSPICE")
    for (const token of trimmed.match(/\b[\p{Lu}]{2,}\b/gu) ?? []) {
      names.add(token);
    }
  }
  return [...names];
}

function containsWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "iu").test(text);
}

export interface FactCheckResult {
  ok: boolean;
  reason?: "numbers_changed" | "names_changed";
}

/**
 * Variantă pentru rezumate / paragrafe: textul generat nu are voie să inventeze
 * sume, date sau nume care nu apar în sursă (poate omite detalii secundare).
 */
export function checkNoNewFacts(source: string, generated: string): FactCheckResult {
  const src = normalize(source);
  const gen = normalize(generated);
  const srcNumbers = new Set(extractNumbers(src));
  for (const n of extractNumbers(gen)) {
    if (!srcNumbers.has(n)) return { ok: false, reason: "numbers_changed" };
  }
  for (const name of extractProperNames(gen)) {
    if (!containsWord(src, name)) {
      return { ok: false, reason: "names_changed" };
    }
  }
  return { ok: true };
}

export function checkFacts(original: string, generated: string): FactCheckResult {
  const gen = normalize(generated);
  const orig = normalize(original);

  const origNumbers = new Set(extractNumbers(orig));
  const genNumbers = new Set(extractNumbers(gen));
  for (const n of genNumbers) {
    if (!origNumbers.has(n)) return { ok: false, reason: "numbers_changed" };
  }
  for (const n of origNumbers) {
    if (!genNumbers.has(n)) return { ok: false, reason: "numbers_changed" };
  }

  const origNames = extractProperNames(orig);
  const genNames = extractProperNames(gen);
  for (const name of origNames) {
    if (!containsWord(gen, name)) return { ok: false, reason: "names_changed" };
  }
  for (const name of genNames) {
    if (!containsWord(orig, name)) return { ok: false, reason: "names_changed" };
  }
  return { ok: true };
}
