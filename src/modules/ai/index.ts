import { askAi } from "@/lib/ai";

/**
 * API-ul AI folosit de celelalte module (în special de fluxuri, partea 4).
 * Proprietar: partea 3. Semnăturile sunt contractul; implementările se pot îmbunătăți.
 */

export interface PersonalizeInput {
  template: string; // textul șablonului deja completat cu variabile
  supporterSummary: string; // istoric scurt: donații, interacțiuni
  locale: "ro" | "en";
}

/** Rescrie un mesaj ca să sune personal, fără să schimbe faptele (sume, date). */
export async function personalizeMessage(input: PersonalizeInput, userId?: string) {
  return askAi({
    purpose: "flows.personalize",
    userId,
    system:
      input.locale === "ro"
        ? "Ești redactor pentru un hospice. Rescrie mesajul cald și scurt, în română. Nu schimba sumele, datele sau numele."
        : "You write for a hospice. Rewrite the message warmly and briefly, in English. Do not change amounts, dates or names.",
    prompt: `Istoric susținător:\n${input.supporterSummary}\n\nMesaj:\n${input.template}`,
  });
}

/** Propune variante de subiect pentru un email. */
export async function subjectVariants(
  body: string,
  locale: "ro" | "en",
  count = 3,
  userId?: string,
) {
  const text = await askAi({
    purpose: "flows.subject-variants",
    userId,
    prompt: `Propune ${count} subiecte scurte de email (${locale}), câte unul pe linie, fără numerotare, pentru:\n${body}`,
  });
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, count);
}

/** Scrie un update de impact din notițele echipei. */
export async function impactUpdate(notes: string, locale: "ro" | "en", userId?: string) {
  return askAi({
    purpose: "flows.impact-update",
    userId,
    prompt: `Scrie un update de impact scurt (${locale}) pentru donatori, pe baza notițelor:\n${notes}`,
  });
}
