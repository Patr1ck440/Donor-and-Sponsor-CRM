/**
 * Catalogul evenimentelor de domeniu. Cine emite un eveniment nou îl adaugă aici,
 * cu tipul payload-ului, ca abonații să primească date tipizate.
 */
export interface DomainEvents {
  // partea 2
  "supporter.created": { supporterId: string };
  "supporter.updated": { supporterId: string };
  "supporter.tag_added": { supporterId: string; tag: string };
  "donation.created": {
    donationId: string;
    supporterId: string;
    amount: string;
    currency: string;
    amountBase: string;
  };
  "activity.logged": { activityId: string; supporterId: string; type: string };
  "import.completed": { importId: string; supporterIds: string[] };
  // partea 3
  "objective.half_reached": { objectiveId: string; categoryId: string; year: number };
  "objective.reached": { objectiveId: string; categoryId: string; year: number };
  // partea 4
  "message.sent": { messageId: string; supporterId: string; channel: "email" | "whatsapp" };
  "email.received": { supporterId: string | null; from: string; subject: string };
  "whatsapp.received": { supporterId: string | null; from: string; text: string };
}

export type DomainEventName = keyof DomainEvents;
