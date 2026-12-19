import { db } from "@/db";
import { auditLog } from "@/db/schema";

/** Notează o modificare în jurnalul de audit. Apelați-l din server actions după fiecare scriere. */
export async function audit(entry: {
  userId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  changes?: unknown;
}) {
  await db.insert(auditLog).values({
    userId: entry.userId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    changes: entry.changes ?? null,
  });
}
