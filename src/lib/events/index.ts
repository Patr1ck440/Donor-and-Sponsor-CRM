import { db } from "@/db";
import { domainEvent } from "@/db/schema";
import { getBoss } from "@/lib/queue";
import type { DomainEventName, DomainEvents } from "./catalog";

export type { DomainEventName, DomainEvents } from "./catalog";

/**
 * Emite un eveniment de domeniu: îl salvează în `domain_event` și îl publică în pg-boss.
 * Abonații (din src/modules/* /subscribers.ts) rulează în worker, în fundal.
 *
 *   await emit("donation.created", { donationId, supporterId, ... }, user.id);
 */
export async function emit<E extends DomainEventName>(
  name: E,
  payload: DomainEvents[E],
  actorId: string | null = null,
) {
  await db.insert(domainEvent).values({ name, payload, actorId });
  const boss = await getBoss();
  await boss.publish(name, { ...payload, _actorId: actorId });
}
