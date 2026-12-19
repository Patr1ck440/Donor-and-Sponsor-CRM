/** Tool-urile read-only disponibile pentru întrebările în limbaj natural. */
export type ReportToolName =
  | "monthly_totals"
  | "donations_by_category_month"
  | "recurring_donors_lost"
  | "new_and_lost_donors"
  | "top_donors"
  | "objective_progress";

export interface DetectedIntent {
  tool: ReportToolName;
  args: { year: number; limit?: number };
}

/**
 * Rezervă deterministă: alege tool-ul și anul din întrebare pe baza unor cuvinte-cheie
 * (ro / en). Folosită dacă modelul local nu suportă tool calling sau nu răspunde.
 */
export function detectIntent(question: string, defaultYear: number): DetectedIntent {
  const q = question.toLowerCase();
  const yearMatch = q.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : defaultYear;

  if (
    /(recuren|recurring)/.test(q) ||
    (/pierdut|pierdu|lost|churn|lapsed/.test(q) && /donator|donor/.test(q))
  ) {
    if (/noi|nou|new/.test(q) && /pierdut|pierdu|lost/.test(q)) {
      return { tool: "new_and_lost_donors", args: { year } };
    }
    return { tool: "recurring_donors_lost", args: { year } };
  }
  if (/(top|cei mai mari|cel mai mare|largest|biggest|principalii|majori)/.test(q)) {
    const limitMatch =
      q.match(/\b(?:top|primii)\s+(\d{1,2})\b/) ?? q.match(/\b(\d{1,2})\s+(?:donatori|donors)\b/);
    const limit = limitMatch ? Number(limitMatch[1]) : 5;
    return { tool: "top_donors", args: { year, limit } };
  }
  if (/(obiectiv|objective|target|țint|tint|progres)/.test(q)) {
    return { tool: "objective_progress", args: { year } };
  }
  if (/(categorie|categorii|category|categories)/.test(q)) {
    return { tool: "donations_by_category_month", args: { year } };
  }
  return { tool: "monthly_totals", args: { year } };
}
