import type { DomainEventName, DomainEvents } from "./catalog";

/**
 * Un abonat la un eveniment. Fiecare abonat are coada lui în pg-boss (`queue`),
 * deci un abonat care crapă nu îi blochează pe ceilalți și se reîncearcă singur.
 */
export interface Subscriber<E extends DomainEventName = DomainEventName> {
  /** Nume unic, ex. "flows.thank-you-on-donation" */
  queue: string;
  event: E;
  handle: (payload: DomainEvents[E] & { _actorId: string | null }) => Promise<void>;
}

export function subscriber<E extends DomainEventName>(s: Subscriber<E>): Subscriber {
  return s as unknown as Subscriber;
}
