import { subscriber, type Subscriber } from "@/lib/events/subscriber";
import { getBoss } from "@/lib/queue";
import { db } from "@/db";
import { supporter } from "@/db/schema";
import { eq } from "drizzle-orm";
import { startFlow } from "./engine";

/**
 * Abonații modulului Fluxuri (partea 4). Exemplul de mai jos arată forma;
 * înlocuiți-l cu pornirea fluxului de mulțumire.
 */
export const flowsSubscribers: Subscriber[] = [
  subscriber({
    queue: "flows.thank-you-on-donation",
    event: "donation.created",
    handle: async (payload) => {
      await startFlow(
        {
          kind: "thank-you",
          supporterId: payload.supporterId,
          donationId: payload.donationId,
        },
        "donation.created",
      );

      const boss = await getBoss();
      await boss.send(
        "flows.impact-30-days",
        { kind: "impact", supporterId: payload.supporterId, donationId: payload.donationId },
        { startAfter: new Date(Date.now() + 30 * 86400000) },
      );
      await boss.send(
        "flows.reactivation-180-days",
        { kind: "reactivation", supporterId: payload.supporterId, donationId: payload.donationId },
        { startAfter: new Date(Date.now() + 180 * 86400000) },
      );
    },
  }),
  subscriber({
    queue: "flows.objective-reached",
    event: "objective.reached",
    handle: async (payload) => {
      const supporters = await db
        .select({ id: supporter.id })
        .from(supporter)
        .where(eq(supporter.categoryId, payload.categoryId));
      for (const person of supporters) {
        await startFlow(
          { kind: "impact", supporterId: person.id },
          "objective.reached",
        );
      }
    },
  }),
];
