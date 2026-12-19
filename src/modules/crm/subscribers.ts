import { subscriber, type Subscriber } from "@/lib/events/subscriber";
import { createThankYouReminder } from "./reminders";

/**
 * Abonații modulului CRM (partea 2):
 * - `donation.created` → reminder de mulțumire la 48h (dacă nu există deja unul deschis).
 * Mesajele trimise automat de partea 4 sunt scrise direct în `activity` de către fluxuri.
 */
export const crmSubscribers: Subscriber[] = [
  subscriber({
    queue: "crm.thank-you-reminder-48h",
    event: "donation.created",
    handle: async (payload) => {
      await createThankYouReminder(payload.donationId, payload.supporterId);
    },
  }),
];
