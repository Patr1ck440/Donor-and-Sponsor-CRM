import type { Subscriber } from "@/lib/events/subscriber";

/**
 * Abonații modulului Obiective (partea 3). Exemplu de adăugat:
 * - "donation.created" → recalculează progresul obiectivului categoriei și emite
 *   "objective.half_reached" / "objective.reached" când se trece pragul.
 */
export const objectivesSubscribers: Subscriber[] = [];
