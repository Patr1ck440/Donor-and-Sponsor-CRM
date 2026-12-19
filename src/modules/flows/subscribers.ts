import { subscriber, type Subscriber } from "@/lib/events/subscriber";

/**
 * Abonații modulului Fluxuri (partea 4). Exemplul de mai jos arată forma;
 * înlocuiți-l cu pornirea fluxului de mulțumire.
 */
export const flowsSubscribers: Subscriber[] = [
  subscriber({
    queue: "flows.thank-you-on-donation",
    event: "donation.created",
    handle: async (payload) => {
      // TODO (partea 4): pornește fluxul de mulțumire pentru payload.supporterId
      console.log("[flows] donație nouă, de pornit fluxul de mulțumire:", payload.donationId);
    },
  }),
];
