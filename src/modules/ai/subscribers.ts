import type { Subscriber } from "@/lib/events/subscriber";

/**
 * Joburile AI din fundal (partea 3), declanșate de evenimente cât timp aplicația rulează.
 * Exemple: "import.completed" → auto-tagging; "activity.logged" (notă) → rezumat; risc de pierdere.
 */
export const aiSubscribers: Subscriber[] = [];
