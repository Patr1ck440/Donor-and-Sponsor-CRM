/**
 * Reguli automate de remindere (partea 2).
 * - mulțumire la 48h după donație → abonat la `donation.created`
 * - fără contact de 90 de zile → job zilnic în worker
 */
import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { donation, reminder, supporter } from "@/db/schema";
import { audit } from "@/lib/audit";
import { addDaysIso, todayIso } from "./dates";
import type { ReminderRule } from "./types";

export const REMINDER_RULES: Record<ReminderRule, { days?: number; reasonKey: string }> = {
  thank_you_48h: { days: 2, reasonKey: "rules.thank_you_48h" },
  no_contact_90d: { days: 0, reasonKey: "rules.no_contact_90d" },
};

/**
 * Creează reminderul de mulțumire la 48h după o donație (idempotent:
 * nu dublează un reminder deschis cu aceeași regulă pentru același susținător).
 */
export async function createThankYouReminder(
  donationId: string,
  supporterId: string,
): Promise<string | null> {
  const today = todayIso();
  const existing = await db
    .select({ id: reminder.id })
    .from(reminder)
    .where(
      and(
        eq(reminder.supporterId, supporterId),
        eq(reminder.rule, "thank_you_48h"),
        ne(reminder.status, "done"),
      ),
    )
    .limit(1);
  if (existing.length) return null;

  const [owner] = await db
    .select({ ownerId: supporter.ownerId, anonymizedAt: supporter.anonymizedAt })
    .from(supporter)
    .where(eq(supporter.id, supporterId))
    .limit(1);
  if (!owner || owner.anonymizedAt) return null;

  const [don] = await db
    .select({ receivedOn: donation.receivedOn })
    .from(donation)
    .where(eq(donation.id, donationId))
    .limit(1);
  const dueDate = addDaysIso(don?.receivedOn ?? today, REMINDER_RULES.thank_you_48h.days ?? 2);

  const [created] = await db
    .insert(reminder)
    .values({
      supporterId,
      dueDate,
      reason: REMINDER_RULES.thank_you_48h.reasonKey,
      rule: "thank_you_48h",
      assigneeId: owner.ownerId,
    })
    .returning({ id: reminder.id });

  await audit({
    userId: null,
    action: "reminder.auto_create",
    entity: "reminder",
    entityId: created.id,
    changes: { rule: "thank_you_48h", supporterId, donationId },
  });
  return created.id;
}

/**
 * Regula „fără contact de 90 de zile”: creează câte un reminder pentru fiecare
 * susținător neanonimizat fără interacțiune în ultimele 90 de zile.
 * Returnează numărul de remindere create.
 */
export async function runDailyReminderRules(asOf: string = todayIso()): Promise<number> {
  const stale = await db
    .select({ id: supporter.id, ownerId: supporter.ownerId })
    .from(supporter)
    .where(
      and(
        isNull(supporter.anonymizedAt),
        or(
          isNull(supporter.lastContactAt),
          sql`${supporter.lastContactAt} < now() - interval '90 days'`,
        ),
        sql`not exists (
          select 1 from "reminder" r
          where r.supporter_id = ${supporter.id}
            and r.rule = 'no_contact_90d'
            and r.status <> 'done'
        )`,
      ),
    );
  if (!stale.length) return 0;

  const created = await db
    .insert(reminder)
    .values(
      stale.map((s) => ({
        supporterId: s.id,
        dueDate: asOf,
        reason: REMINDER_RULES.no_contact_90d.reasonKey,
        rule: "no_contact_90d",
        assigneeId: s.ownerId,
      })),
    )
    .returning({ id: reminder.id, supporterId: reminder.supporterId });

  for (const r of created) {
    await audit({
      userId: null,
      action: "reminder.auto_create",
      entity: "reminder",
      entityId: r.id,
      changes: { rule: "no_contact_90d", supporterId: r.supporterId },
    });
  }
  return created.length;
}
