import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { donation, objective, supporter } from "@/db/schema";
import { subscriber, type Subscriber } from "@/lib/events/subscriber";
import { recomputeObjective } from "./recompute";

/**
 * Abonații modulului Obiective (partea 3):
 * - „donation.created” → recalculează progresul obiectivului categoriei și emite
 *   „objective.half_reached” / „objective.reached” când se trece pragul (o singură dată).
 */
export const objectivesSubscribers: Subscriber[] = [
  subscriber({
    queue: "objectives.recompute-on-donation",
    event: "donation.created",
    handle: async (payload) => {
      const [row] = await db
        .select({
          receivedOn: donation.receivedOn,
          categoryId: supporter.categoryId,
        })
        .from(donation)
        .innerJoin(supporter, eq(donation.supporterId, supporter.id))
        .where(eq(donation.id, payload.donationId))
        .limit(1);
      if (!row || !row.categoryId) return;

      const year = Number(row.receivedOn.slice(0, 4));
      const [obj] = await db
        .select({ id: objective.id })
        .from(objective)
        .where(and(eq(objective.categoryId, row.categoryId), eq(objective.year, year)))
        .limit(1);
      if (!obj) return;

      await recomputeObjective(obj.id);
    },
  }),
];
