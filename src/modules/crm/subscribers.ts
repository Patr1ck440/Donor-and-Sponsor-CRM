import type { Subscriber } from "@/lib/events/subscriber";

/**
 * Abonații modulului CRM (partea 2). Exemple de adăugat:
 * - "donation.created" → actualizează supporter.last_contact_at, creează reminder de mulțumire la 48h
 * - "message.sent" → scrie o activitate în timeline (dacă nu o scrie deja partea 4)
 */
export const crmSubscribers: Subscriber[] = [];
