import { askAi, checkFacts, checkNoNewFacts } from "@/lib/ai";

/**
 * API-ul AI folosit de celelalte module (în special de fluxuri, partea 4).
 * Proprietar: partea 3. Semnăturile sunt contractul; implementările se pot îmbunătăți.
 *
 * Regula de aur: AI-ul nu are voie să schimbe sume, date sau nume. După generare
 * verificăm faptele față de textul original și cădem pe original dacă nu se potrivesc
 * (sau dacă modelul nu este disponibil).
 */

export interface PersonalizeInput {
  template: string; // textul șablonului deja completat cu variabile
  supporterSummary: string; // istoric scurt: donații, interacțiuni
  locale: "ro" | "en";
}

function cleanGenerated(text: string) {
  return text
    .trim()
    .replace(/^["„”']+|["„”']+$/g, "")
    .trim();
}

/** Rescrie un mesaj ca să sune personal, fără să schimbe faptele (sume, date, nume). */
export async function personalizeMessage(input: PersonalizeInput, userId?: string) {
  if (!input.template.trim()) return input.template;
  try {
    const generated = await askAi({
      purpose: "flows.personalize",
      userId,
      system:
        input.locale === "ro"
          ? "Ești redactor pentru un hospice. Rescrie mesajul cald și scurt, în română. Păstrează EXACT toate sumele, datele și numele din mesajul original; nu adăuga cifre sau nume noi. Răspunde doar cu mesajul rescris."
          : "You write for a hospice. Rewrite the message warmly and briefly, in English. Keep EXACTLY every amount, date and name from the original message; do not add new numbers or names. Reply with the rewritten message only.",
      prompt: `Istoric susținător:\n${input.supporterSummary}\n\nMesaj:\n${input.template}`,
    });
    const text = cleanGenerated(generated);
    if (!text || !checkFacts(input.template, text).ok) return input.template;
    return text;
  } catch (err) {
    console.warn("[ai] personalizeMessage fallback:", err instanceof Error ? err.message : err);
    return input.template;
  }
}

const FALLBACK_SUBJECTS: Record<"ro" | "en", string[]> = {
  ro: [
    "Mulțumim pentru sprijinul tău",
    "Darul tău face diferența",
    "O veste bună de la hospice",
    "Împreună pentru cei dragi",
    "Recunoștința noastră, astăzi",
  ],
  en: [
    "Thank you for your support",
    "Your gift makes a difference",
    "Good news from the hospice",
    "Together for those we care for",
    "Our gratitude, today",
  ],
};

/** Propune variante de subiect pentru un email. */
export async function subjectVariants(
  body: string,
  locale: "ro" | "en",
  count = 3,
  userId?: string,
) {
  const wanted = Math.max(1, Math.trunc(count) || 3);
  const fallback = () => FALLBACK_SUBJECTS[locale].slice(0, wanted);
  const cleaned: string[] = [];
  try {
    const text = await askAi({
      purpose: "flows.subject-variants",
      userId,
      system:
        locale === "ro"
          ? "Propui subiecte scurte de email în română. Fără numerotare, câte unul pe linie. Nu inventa cifre sau nume care nu apar în mesaj."
          : "You suggest short email subject lines in English. No numbering, one per line. Do not invent numbers or names that do not appear in the message.",
      prompt: `Propune ${wanted} subiecte scurte de email (${locale}), câte unul pe linie, fără numerotare, pentru:\n${body}`,
    });
    for (const raw of text.split(/\r?\n/)) {
      const line = cleanGenerated(raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""));
      if (line.length < 3 || line.length > 120) continue;
      if (!checkNoNewFacts(body, line).ok) continue;
      if (!cleaned.some((c) => c.toLowerCase() === line.toLowerCase())) cleaned.push(line);
      if (cleaned.length >= wanted) break;
    }
  } catch (err) {
    console.warn("[ai] subjectVariants fallback:", err instanceof Error ? err.message : err);
  }
  for (const fb of fallback()) {
    if (cleaned.length >= wanted) break;
    if (!cleaned.some((c) => c.toLowerCase() === fb.toLowerCase())) cleaned.push(fb);
  }
  return cleaned.slice(0, wanted);
}

/** Scrie un update de impact din notițele echipei. */
export async function impactUpdate(notes: string, locale: "ro" | "en", userId?: string) {
  if (!notes.trim()) return notes;
  try {
    const generated = await askAi({
      purpose: "flows.impact-update",
      userId,
      system:
        locale === "ro"
          ? "Scrii un update de impact scurt și cald pentru donatori, în română. Păstrează EXACT toate sumele, datele și numele din notițe; nu inventa cifre sau nume. Răspunde doar cu textul."
          : "You write a short, warm impact update for donors, in English. Keep EXACTLY all amounts, dates and names from the notes; do not invent numbers or names. Reply with the text only.",
      prompt: `Scrie un update de impact scurt (${locale}) pentru donatori, pe baza notițelor:\n${notes}`,
    });
    const text = cleanGenerated(generated);
    if (!text || !checkFacts(notes, text).ok) return notes;
    return text;
  } catch (err) {
    console.warn("[ai] impactUpdate fallback:", err instanceof Error ? err.message : err);
    return notes;
  }
}
